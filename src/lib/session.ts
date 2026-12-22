import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { members, messages, sessions } from "@/db/schema";
import { support } from "./catalog";

const cookieName = "lootix_session";
const maxAge = 60 * 60 * 24 * 90;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const welcome = "Привет! Я помощник Lootix. Подскажу цену, помогу с оплатой или проверю ваш заказ.\n\nСпросите, например: «Как продать товар в Roblox?» или «Где мой заказ?»";

export class MarketError extends Error {}

export async function sessionMember() {
  const value = (await cookies()).get(cookieName)?.value;
  if (!value) return null;
  const [session] = await db.select({ id: sessions.member }).from(sessions)
    .where(and(eq(sessions.tokenHash, digest(value)), gt(sessions.expires, new Date())));
  return session?.id ?? null;
}

export async function changeSession(id: string | null, request: Request) {
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  const token = randomBytes(32).toString("hex");
  await db.transaction(async (tx) => {
    if (previous) await tx.delete(sessions).where(eq(sessions.tokenHash, digest(previous)));
    if (id) await tx.insert(sessions).values({ tokenHash: digest(token), member: id, expires: new Date(Date.now() + maxAge * 1000) });
  });
  const origin = request.headers.get("origin") || "";
  const loopback = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
  const secure = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" || request.url.startsWith("https:") || origin.startsWith("https://") || loopback;
  jar.set(cookieName, id ? token : "", {
    maxAge: id ? maxAge : 0, path: "/", httpOnly: true, secure,
    sameSite: secure ? "none" : "lax", partitioned: secure,
  });
}

// Guests get their own wallet and history only on the first write, not on every page view.
export async function createGuest() {
  return db.transaction(async (tx) => {
    const [account] = await tx.insert(members).values({ name: `Игрок ${randomInt(10000, 100000)}`, balance: 0 })
      .returning({ id: members.id });
    await tx.insert(messages).values({ sender: support.id, recipient: account.id, body: welcome });
    return account.id;
  });
}
