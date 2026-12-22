import "server-only";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { awards, disputes, escrows, favorites, listings, members, messages, operations, orders } from "@/db/schema";
import { MarketError } from "./session";
import { support } from "./catalog";
import { bankReference } from "./transfer";
import { money, orderNumber } from "./types";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Order = typeof orders.$inferSelect;
type Party = "buyer" | "seller";

async function notify(tx: Tx, order: Order, to: Party, note: string) {
  await tx.insert(messages).values({
    sender: support.id, recipient: order[to],
    body: `Заказ ${orderNumber(order.id)} · ${order.title}\n${note}`,
    context: { orderId: order.id, action: "orders" },
  });
}

// Called inside the same transaction that debits the wallet or records receipt of a
// Telegram payment. The order and the one-off listing are locked by the caller.
export async function fundReserve(tx: Tx, order: Order, delivery: string, receipt?: string) {
  if (order.status !== "pending" || order.buyer === order.seller || order.total <= 0 || !delivery) {
    throw new MarketError("Невозможно создать резерв по этому заказу.");
  }
  const transactionRef = order.payment === "telegram" ? await bankReference(tx, receipt) : null;
  const [reserved] = await tx.update(orders).set({ status: "held", delivery })
    .where(and(eq(orders.id, order.id), eq(orders.status, "pending"))).returning({ id: orders.id });
  if (!reserved) throw new MarketError("Статус заказа уже изменился.");
  await tx.insert(escrows).values({ orderId: order.id, amount: order.total, transactionRef });
  if (order.payment === "wallet") {
    await tx.insert(operations).values({ orderId: order.id, member: order.buyer, amount: -order.total,
      type: "hold", label: `Резерв ${orderNumber(order.id)} · ${order.title}` });
  }
  await notify(tx, order, "buyer", `Оплата ${money(order.total)} в резерве. Проверьте товар в заказе и подтвердите получение только после проверки. Если есть проблема, откройте спор.`);
  await notify(tx, order, "seller", `${money(order.total)} в резерве. Данные из объявления открыты покупателю. Завершите передачу и подтвердите её в заказе. Выплата поступит после двух подтверждений.`);
}

// Always acquire the order lock first, then the hold lock. This serializes confirmations,
// disputes and refunds for the same deal even when both browsers submit simultaneously.
async function lockedDeal(tx: Tx, id: number, user?: string) {
  const [order] = await tx.select().from(orders).where(and(eq(orders.id, id),
    user ? or(eq(orders.buyer, user), eq(orders.seller, user)) : undefined)).for("update");
  if (!order || order.buyer === order.seller) throw new MarketError("Заказ не найден.");
  const [hold] = await tx.select().from(escrows).where(eq(escrows.orderId, id)).for("update");
  if (!hold || hold.amount !== order.total) throw new MarketError("Для этого заказа нет оплаченного резерва.");
  return { order, hold };
}

async function closeListing(tx: Tx, order: Order, refund: boolean) {
  // A revealed one-use code must never be placed back on sale automatically.
  const [item] = await tx.update(listings).set({ state: refund ? "returned" : "sold" })
    .where(and(eq(listings.id, order.product), eq(listings.seller, order.seller), eq(listings.state, "reserved")))
    .returning({ id: listings.id });
  if (!item) throw new MarketError("Не удалось проверить резерв товара. Обратитесь в поддержку.");
  await tx.delete(favorites).where(eq(favorites.key, order.product));
}

export async function confirmDeal(user: string, id: number, party: Party, afterDispute?: number) {
  return db.transaction(async (tx) => {
    const { order, hold } = await lockedDeal(tx, id, user);
    if (user !== order[party]) throw new MarketError("Вы можете подтвердить только свою часть сделки.");
    if (hold.state === "released" && order.status === "complete") return;
    if (hold.state !== "held" || order.status !== "held") throw new MarketError("Сейчас подтвердить сделку нельзя. Проверьте её статус.");
    // A confirmation originating before a resumed dispute cannot count as fresh consent.
    const [lastCase] = await tx.select({ id: disputes.id }).from(disputes).where(eq(disputes.orderId, id)).orderBy(desc(disputes.id)).limit(1);
    if (afterDispute !== lastCase?.id) throw new MarketError("Сделка возобновлена. Обновите заказ и подтвердите его заново.");
    if (party === "buyer" ? hold.buyerConfirmedAt : hold.sellerConfirmedAt) return;

    const now = new Date();
    const buyerConfirmedAt = party === "buyer" ? now : hold.buyerConfirmedAt;
    const sellerConfirmedAt = party === "seller" ? now : hold.sellerConfirmedAt;
    const release = !!(buyerConfirmedAt && sellerConfirmedAt);
    const [updated] = await tx.update(escrows).set({
      buyerConfirmedAt, sellerConfirmedAt, state: release ? "released" : "held", closedAt: release ? now : null,
    }).where(and(eq(escrows.orderId, id), eq(escrows.state, "held"))).returning({ amount: escrows.amount });
    if (!updated) throw new MarketError("Статус резерва изменился. Обновите заказ.");
    if (!release) {
      await notify(tx, order, party === "buyer" ? "seller" : "buyer", party === "buyer"
        ? "Покупатель подтвердил получение. Если товар передан, подтвердите передачу для завершения сделки."
        : "Продавец подтвердил передачу. Проверьте товар и подтвердите получение. Если что-то не так, откройте спор.");
      return;
    }

    // Only this branch may pay the seller. A unique ledger entry and the closed hold
    // prevent retried requests from generating an extra wallet credit.
    await closeListing(tx, order, false);
    await tx.update(orders).set({ status: "complete" }).where(eq(orders.id, id));
    const [recipient] = await tx.update(members).set({ balance: sql`${members.balance} + ${updated.amount}` })
      .where(eq(members.id, order.seller)).returning({ id: members.id });
    if (!recipient) throw new MarketError("Не удалось зачислить выплату.");
    await tx.insert(operations).values({ member: order.seller, orderId: id, amount: updated.amount, type: "sale", label: `Продажа ${orderNumber(id)} · ${order.title}` });
    await tx.insert(awards).values([{ member: order.seller, badge: "sale" }, { member: order.buyer, badge: "buy" }]).onConflictDoNothing();
    await notify(tx, order, "buyer", "Обе стороны подтвердили сделку. Продавец получил выплату. Теперь можно оценить покупку.");
    await notify(tx, order, "seller", `Обе стороны подтвердили сделку. На ваш баланс зачислено ${money(updated.amount)}.`);
  });
}

export async function openDispute(user: string, id: number, reason: string) {
  await db.transaction(async (tx) => {
    const { order, hold } = await lockedDeal(tx, id, user);
    if (order.status !== "held" || hold.state !== "held") throw new MarketError("Спор можно открыть только по сделке с активным резервом.");
    const openedBy = order.buyer === user ? "buyer" : "seller";
    await tx.insert(disputes).values({ orderId: id, openedBy, reason });
    await tx.update(escrows).set({ state: "disputed" }).where(eq(escrows.orderId, id));
    await tx.update(orders).set({ status: "disputed" }).where(eq(orders.id, id));
    const note = `${openedBy === "buyer" ? "Покупатель открыл" : "Продавец открыл"} спор. Деньги остаются в резерве. Причина и связь с менеджером доступны в заказе.`;
    await notify(tx, order, "buyer", note);
    await notify(tx, order, "seller", note);
  });
}

// Manager-only: resolve the specific currently open dispute. Even a manager may not
// force a sale. A resumed deal requires a fresh confirmation by both participants.
export async function resolveDispute(id: number, disputeId: number, decision: "resume" | "refund", response: string) {
  await db.transaction(async (tx) => {
    const { order, hold } = await lockedDeal(tx, id);
    if (order.status !== "disputed" || hold.state !== "disputed") throw new MarketError("Спор уже закрыт.");
    const now = new Date();
    const [dispute] = await tx.update(disputes).set({ decision, response, resolvedAt: now })
      .where(and(eq(disputes.id, disputeId), eq(disputes.orderId, id), isNull(disputes.resolvedAt)))
      .returning({ id: disputes.id });
    if (!dispute) throw new MarketError("Этот спор больше не активен. Обновите список.");
    if (decision === "resume") {
      await tx.update(escrows).set({ state: "held", buyerConfirmedAt: null, sellerConfirmedAt: null }).where(eq(escrows.orderId, id));
      await tx.update(orders).set({ status: "held" }).where(eq(orders.id, id));
      const note = "Менеджер возобновил сделку. Деньги в резерве, обеим сторонам нужно подтвердить сделку заново. Решение доступно в заказе.";
      await notify(tx, order, "buyer", note);
      await notify(tx, order, "seller", note);
      return;
    }
    await closeListing(tx, order, true);
    await tx.update(escrows).set({ state: "refunded", closedAt: now }).where(eq(escrows.orderId, id));
    await tx.update(orders).set({ status: "refunded" }).where(eq(orders.id, id));
    await tx.update(members).set({ balance: sql`${members.balance} + ${hold.amount}` }).where(eq(members.id, order.buyer));
    await tx.insert(operations).values({ member: order.buyer, orderId: id, amount: hold.amount, type: "refund", label: `Возврат ${orderNumber(id)} · ${order.title}` });
    await notify(tx, order, "buyer", `Спор закрыт. ${money(hold.amount)} возвращено на ваш баланс Lootix.`);
    await notify(tx, order, "seller", "Спор закрыт. Средства возвращены покупателю. Товар не выставлен на продажу повторно.");
  });
}
