import { timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { disputes, escrows, members, orders, settings, topups } from "@/db/schema";
import { alias } from "drizzle-orm/pg-core";
import { resolveDispute } from "@/lib/escrow";
import { MarketError, sessionMember } from "@/lib/session";
import { isJsonRequest } from "@/lib/request-format";
import { resolveStoreOrder } from "@/lib/telegram-orders";
import { fundingConfig, settleManually, validateSbpUrl } from "@/lib/funding";
import { creatorId, ownerLocked } from "@/lib/verification";
import { publicName } from "@/lib/creator";
import { transportNames } from "@/lib/delivery";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const ref = z.string().regex(/^LT-[0-9A-F]{10}$/);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("fund"), order: z.number().int().positive(), transaction: z.string().trim().min(5).max(128) }),
  z.object({ action: z.literal("resolveDispute"), order: z.number().int().positive(), dispute: z.number().int().positive(), decision: z.enum(["resume", "refund"]), response: z.string().trim().min(5).max(1000) }),
  z.object({ action: z.literal("cancelled"), order: z.number().int().positive() }),
  z.object({ action: z.literal("credit"), ref, transaction: z.string().trim().min(5).max(128) }),
  z.object({ action: z.literal("decline"), ref }),
  z.object({ action: z.literal("setSbp"), url: z.string().trim().max(1024) }),
  z.object({ action: z.literal("setOwner") }),
]);

export async function POST(request: Request) {
  if (!isJsonRequest(request)) return json({ error: "Требуется запрос в формате JSON." }, 415);
  const password = process.env.LOOTIX_MANAGER_PASSWORD;
  if (!password) return json({ error: "Кабинет отключён. Задайте пароль менеджера в настройках сервера." }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 14000) return json({ error: "Слишком длинный запрос." }, 413);
    const data = JSON.parse(raw);
    const provided = Buffer.from(typeof data?.password === "string" ? data.password : "");
    const expected = Buffer.from(password);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return json({ error: "Неверный пароль менеджера." }, 401);
    const parsed = command.safeParse(data);
    if (!parsed.success) return json({ error: "Проверьте правильность заполнения полей." }, 400);
    const input = parsed.data;
    const viewer = await sessionMember();
    const [profile] = viewer ? await db.select({ id: members.id, name: members.name, email: members.email, phone: members.phone }).from(members).where(and(eq(members.id, viewer), isNotNull(members.verifiedAt))) : [];
    const locked = ownerLocked();
    switch (input.action) {
      case "fund": case "cancelled": await resolveStoreOrder(input.order, input.action, input.action === "fund" ? input.transaction : undefined); break;
      case "resolveDispute": await resolveDispute(input.order, input.dispute, input.decision, input.response); break;
      case "credit": case "decline": await settleManually(input.ref, input.action === "credit" ? input.transaction : undefined); break;
      case "setSbp": {
        const value = validateSbpUrl(input.url);
        await db.insert(settings).values({ key: "sbp", value }).onConflictDoUpdate({ target: settings.key, set: { value } });
        break;
      }
      case "setOwner": {
        if (locked || !profile) throw new MarketError("Войдите в подтверждённый профиль. Если владелец задан на сервере, измените его в настройках сервера.");
        await db.insert(settings).values({ key: "owner-account", value: profile.id }).onConflictDoUpdate({ target: settings.key, set: { value: profile.id } });
        break;
      }
    }
    const buyer = alias(members, "buyer_account");
    const seller = alias(members, "seller_account");
    const [requests, funds, funding, owner, reserves] = await Promise.all([
      db.select({
        id: orders.id, product: orders.product, category: orders.category, title: orders.title, quantity: orders.quantity, mode: orders.mode, placeId: orders.placeId,
        art: orders.art, total: orders.total, createdAt: orders.createdAt, payment: orders.payment,
      }).from(orders).where(and(eq(orders.payment, "telegram"), eq(orders.status, "pending"))).orderBy(desc(orders.id)),
      db.select({ ref: topups.ref, createdAt: topups.createdAt, amount: topups.amount, status: topups.status, method: topups.method })
        .from(topups).where(and(inArray(topups.status, ["pending", "review"]), inArray(topups.method, ["telegram", "sbp"]))).orderBy(desc(topups.status), desc(topups.createdAt)),
      fundingConfig(), creatorId(),
      db.select({
        id: orders.id, product: orders.product, category: orders.category, title: orders.title, art: orders.art, total: escrows.amount,
        payment: orders.payment, mode: orders.mode, status: orders.status, fundedAt: escrows.fundedAt,
        buyerConfirmedAt: escrows.buyerConfirmedAt, sellerConfirmedAt: escrows.sellerConfirmedAt,
        buyer: { name: buyer.name, id: buyer.id }, seller: { name: seller.name, id: seller.id },
        disputeId: disputes.id, reason: disputes.reason, openedBy: disputes.openedBy, openedAt: disputes.openedAt,
      }).from(escrows).innerJoin(orders, eq(orders.id, escrows.orderId))
        .innerJoin(buyer, eq(buyer.id, orders.buyer)).innerJoin(seller, eq(sql`${seller.id}::text`, orders.seller))
        .leftJoin(disputes, and(eq(disputes.orderId, orders.id), isNull(disputes.resolvedAt)))
        .where(inArray(escrows.state, ["held", "disputed"])).orderBy(desc(escrows.fundedAt)),
    ]);
    return json({ requests: requests.map((item) => ({ ...item, createdAt: item.createdAt.getTime() })),
      reserves: reserves.map((row) => ({
        ...row, fundedAt: row.fundedAt.getTime(), openedAt: row.openedAt?.getTime() ?? null,
        buyerConfirmedAt: row.buyerConfirmedAt?.getTime() ?? null, sellerConfirmedAt: row.sellerConfirmedAt?.getTime() ?? null,
        buyer: publicName(row.buyer, owner), seller: publicName(row.seller, owner),
      })),
      funds: funds.map((item) => ({ ...item, createdAt: item.createdAt.getTime() })),
      funding, profile: profile ? { ...profile, name: publicName(profile, owner) } : undefined,
      locked, assigned: !!profile && owner === profile.id, auth: transportNames(),
    });
  } catch (error) {
    if (error instanceof MarketError) return json({ error: error.message }, 409);
    if (error instanceof SyntaxError) return json({ error: "Неверный формат запроса." }, 400);
    return json({ error: "Не удалось обновить заявки." }, 500);
  }
}
