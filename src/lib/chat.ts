import "server-only";
import { and, desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { escrows, members, messages, orders, listings, topups } from "@/db/schema";
import { support } from "./catalog";
import { isMemberId } from "./snapshot";
import { MarketError } from "./session";
import { answerSupport, askedOrderId } from "./support";

export async function sendMessage(user: string, recipient: string, body: string) {
  const isSupport = recipient === support.id;
  if (!isSupport && (recipient === user || !isMemberId(recipient) || !(await db.select({ id: members.id }).from(members).where(eq(members.id, recipient))).length)) {
    throw new MarketError("Получатель не найден.");
  }
  await db.transaction(async (tx) => {
    if (!isSupport) {
      await tx.insert(messages).values({ sender: user, recipient, body });
      return;
    }
    // Serialize each conversation and fetch only the current customer's metadata, never the delivery code.
    const [account] = await tx.select({ balance: members.balance, bonus: members.bonus })
      .from(members).where(eq(members.id, user)).for("update");
    const [last] = await tx.select({ context: messages.context }).from(messages)
      .where(and(eq(messages.recipient, user), eq(messages.sender, support.id)))
      .orderBy(desc(messages.id)).limit(1);
    const orderId = askedOrderId(body);
    const [order] = await tx.select({
      seller: orders.seller, id: orders.id, category: orders.category, title: orders.title, quantity: orders.quantity,
      total: orders.total, payment: orders.payment, status: orders.status,
      buyerConfirmedAt: escrows.buyerConfirmedAt, sellerConfirmedAt: escrows.sellerConfirmedAt,
    }).from(orders).leftJoin(escrows, eq(orders.id, escrows.orderId)).where(and(
      orderId !== undefined ? or(eq(orders.buyer, user), eq(orders.seller, user)) : /прода[жв]|выплат/i.test(body) ? eq(orders.seller, user) : eq(orders.buyer, user),
      orderId !== undefined ? eq(orders.id, orderId) : undefined,
    ))
      .orderBy(desc(orders.id)).limit(1);
    const products = await tx.select({ id: listings.id, title: listings.title, price: listings.price, category: listings.category, kind: listings.kind, mode: listings.mode, seller: listings.seller, currencyAmount: listings.currencyAmount, state: listings.state }).from(listings).where(eq(listings.state, "active"));
    const [topup] = await tx.select({ status: topups.status, amount: topups.amount, ref: topups.ref }).from(topups)
      .where(eq(topups.member, user)).orderBy(desc(topups.createdAt)).limit(1);
    const answer = answerSupport({ question: body, sale: order?.seller === user, previous: last?.context, account,
      order: order && { ...order, escrow: { buyerConfirmedAt: order.buyerConfirmedAt?.getTime() ?? null, sellerConfirmedAt: order.sellerConfirmedAt?.getTime() ?? null } }, topup,
      products,
    });
    await tx.update(messages).set({ seen: true }).where(and(eq(messages.recipient, user), eq(messages.sender, support.id), eq(messages.seen, false)));
    await tx.insert(messages).values([
      { sender: user, recipient: support.id, body, seen: true },
      { sender: support.id, recipient: user, body: answer.body, context: answer.context, seen: true },
    ]);
  });
}
