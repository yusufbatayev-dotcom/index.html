import "server-only";
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { isIP } from "node:net";
import { and, desc, eq, gt, isNotNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { awards, loginChallenges as codes, members, settings } from "@/db/schema";
import { MarketError } from "./session";
import { checkDelivery, deliverCode, type Channel } from "./delivery";
import { creatorAvatar } from "./creator";
import type { Action } from "./requests";

const derive = promisify(scrypt);
const minute = 60_000;
const invalid = "Код неверный или устарел. Запросите новый код.";
type Start = Extract<Action, { action: "requestCode" }>;

function normalize(channel: Channel, raw: string) {
  if (channel === "email") {
    const address = raw.trim().toLowerCase();
    if (!z.string().email().max(254).safeParse(address).success) throw new MarketError("Проверьте адрес электронной почты.");
    return address;
  }
  let phone = raw.trim().replace(/[\s()-]/g, "");
  if (/^8\d{10}$/.test(phone)) phone = "+7" + phone.slice(1);
  if (/^7\d{10}$/.test(phone)) phone = "+" + phone;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new MarketError("Укажите номер с кодом страны, например +7 900 123-45-67.");
  return phone;
}

const ipAddress = (request: Request) => {
  const address = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  return isIP(address) ? address : "";
};
const makeCode = () => randomInt(0, 1000000).toString().padStart(6, "0");
async function hashCode(code: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(code, salt, 32) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

const contactColumn = (channel: Channel) => channel === "email" ? members.email : members.phone;
export function ownerLocked() {
  return !!(process.env.LOOTIX_OWNER_EMAIL?.trim() || process.env.LOOTIX_OWNER_PHONE?.trim());
}
function ownerContact() {
  const email = process.env.LOOTIX_OWNER_EMAIL?.trim();
  const phone = process.env.LOOTIX_OWNER_PHONE?.trim();
  try {
    if (email) return { channel: "email" as const, destination: normalize("email", email) };
    if (phone) return { channel: "phone" as const, destination: normalize("phone", phone) };
  } catch { return null; }
  return null;
}

export async function creatorId(): Promise<string | null> {
  const contact = ownerContact();
  if (ownerLocked() && !contact) return null;
  const [owner] = contact ? await db.select({ id: members.id }).from(members).where(and(
    isNotNull(members.verifiedAt), eq(contactColumn(contact.channel), contact.destination),
  )) : await db.select({ id: members.id }).from(settings)
    .innerJoin(members, eq(settings.value, sql`${members.id}::text`))
    .where(and(eq(settings.key, "owner-account"), isNotNull(members.verifiedAt)));
  return owner?.id ?? null;
}

export async function issueChallenge(user: string, input: Start, request: Request) {
  const { channel } = input;
  const target = normalize(channel, input.contact);
  checkDelivery(channel);
  const ip = ipAddress(request);
  const client = createHash("sha256").update(ip || user).digest("hex");
  const id = randomUUID();
  const now = Date.now();
  const code = makeCode();
  const hash = await hashCode(code);
  const expiresAt = new Date(now + 5 * minute);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(11, hashtext(${client}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(12, hashtext(${target}))`);
    const [viewer] = await tx.select({ verified: members.verifiedAt }).from(members).where(eq(members.id, user));
    if (viewer?.verified) throw new MarketError("Сначала выйдите из текущего аккаунта.");
    await tx.delete(codes).where(lt(codes.createdAt, new Date(now - 60 * minute)));
    const recent = await tx.select({ target: codes.destination, at: codes.createdAt, consumed: codes.consumed })
      .from(codes).where(or(eq(codes.destination, target), eq(codes.client, client), eq(codes.member, user)))
      .orderBy(desc(codes.createdAt));
    const matching = recent.filter((r) => r.target === target);
    if (matching[0] && !matching[0].consumed && now - matching[0].at.getTime() < minute) throw new MarketError("Повторный запрос доступен через минуту.");
    if (matching.length >= 6 || recent.length >= 25) throw new MarketError("Слишком много запросов. Попробуйте позже.");
    // A first sign-in and a returning sign-in both require delivery and proof of
    // ownership. Do not disclose account existence to a caller without the code.
    const [exists] = await tx.select({ id: members.id }).from(members).where(eq(contactColumn(channel), target));
    await tx.update(codes).set({ consumed: true }).where(and(eq(codes.destination, target), eq(codes.consumed, false)));
    await tx.insert(codes).values({ id, destination: target, client, member: user, channel,
      intent: exists ? "login" : "register", codeHash: hash, expiresAt });
  });
  try {
    await deliverCode({ channel, destination: target, code, ip, requestId: id });
  } catch (error) {
    await db.update(codes).set({ consumed: true }).where(eq(codes.id, id));
    throw error;
  }
  return { id, channel, contact: target, expiresAt: expiresAt.getTime(), resendAt: now + minute, serverTime: Date.now() };
}

export async function acceptChallenge(user: string, id: string, code: string) {
  const result = await db.transaction(async (tx) => {
    const [entry] = await tx.select().from(codes).where(and(eq(codes.id, id), eq(codes.member, user), gt(codes.expiresAt, new Date()))).for("update");
    if (!entry || entry.consumed || entry.attempts >= 5 || !/^[0-9a-f]{32}:[0-9a-f]{64}$/.test(entry.codeHash)) return { error: invalid };
    const [salt, hash] = entry.codeHash.split(":");
    const provided = await derive(code, salt, 32) as Buffer;
    if (!timingSafeEqual(provided, Buffer.from(hash, "hex"))) {
      const attempts = entry.attempts + 1;
      await tx.update(codes).set({ attempts, consumed: attempts >= 5 }).where(eq(codes.id, id));
      return { error: attempts === 5 ? "Попытки закончились. Запросите новый код." : `Неверный код. Осталось попыток: ${5 - attempts}.` };
    }
    await tx.update(codes).set({ consumed: true }).where(eq(codes.id, id));
    const [current] = await tx.select({ verified: members.verifiedAt }).from(members).where(eq(members.id, user)).for("update");
    if (current?.verified) return { error: "Профиль уже подтверждён." };
    const [existing] = await tx.select({ id: members.id }).from(members).where(eq(contactColumn(entry.channel), entry.destination));
    if ((entry.intent === "login") !== !!existing) return { error: "Состояние аккаунта изменилось. Запросите новый код." };
    const accountId = existing?.id ?? user;
    const owner = ownerContact();
    const firstOwnerLogin = !existing && owner?.channel === entry.channel && owner.destination === entry.destination;
    await tx.update(members).set({ [entry.channel]: entry.destination, verifiedAt: new Date(), passwordHash: null,
      ...(firstOwnerLogin ? { avatar: creatorAvatar } : {}),
    }).where(eq(members.id, accountId));
    await tx.insert(awards).values({ member: accountId, badge: "profile" }).onConflictDoNothing();
    return { accountId, created: !existing };
  });
  if (!result.accountId) throw new MarketError(result.error || invalid);
  return { accountId: result.accountId, created: result.created };
}
