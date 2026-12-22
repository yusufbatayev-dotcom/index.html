import "server-only";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { listings, members, messages, orders } from "@/db/schema";
import { fundReserve } from "./escrow";
import { support } from "./catalog";
import { MarketError } from "./session";
import { isMemberId } from "./snapshot";
import { orderNumber } from "./types";

export async function startTelegramOrder(buyer: string, product: string, quantity: number, expectedTotal: number) {
  if (!isMemberId(product) || quantity !== 1) throw new MarketError("Выберите одно объявление из каталога.");
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(listings).where(eq(listings.id, product)).for("update");
    if (!item || item.seller === buyer) throw new MarketError("Товар недоступен для покупки.");
    if (item.price !== expectedTotal) throw new MarketError("Цена изменилась. Проверьте сумму ещё раз.");
    if (item.state === "reserved") {
      const [open] = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.buyer, buyer), eq(orders.product, product), eq(orders.status, "pending")));
      if (open) return open.id;
    }
    if (item.state !== "active") throw new MarketError("Товар уже продан или зарезервирован.");
    await tx.select({ id: members.id }).from(members).where(eq(members.id, buyer)).for("update");
    const [reservations] = await tx.select({ n: count() }).from(orders).where(and(eq(orders.buyer, buyer), eq(orders.status, "pending")));
    if (reservations.n >= 3) throw new MarketError("У вас уже три заявки. Оплатите или отмените их в разделе «Заказы».");
    await tx.update(listings).set({ state: "reserved" }).where(eq(listings.id, product));
    const [created] = await tx.insert(orders).values({
      buyer, seller: item.seller, product, title: item.title, art: item.art, category: item.category,
      quantity, currencyAmount: item.currencyAmount, total: item.price, payment: "telegram", status: "pending", mode: item.mode, placeId: item.placeId,
      cashback: 0, delivery: "",
    }).returning({ id: orders.id });
    return created.id;
  });
}
export async function cancelTelegramOrder(buyer: string, order: number) {
  return processRequest(order, "cancelled", buyer);
}
export async function resolveStoreOrder(id: number, result: "fund" | "cancelled", receipt?: string) {
  return processRequest(id, result, undefined, receipt);
}

// A manager checks the incoming transfer, not the completion of the transaction.
async function processRequest(id: number, result: "fund" | "cancelled", buyer?: string, receipt?: string) {
  return db.transaction(async tx => {
    const [order] = await tx.select().from(orders).where(and(eq(orders.id, id), eq(orders.status, "pending"), eq(orders.payment, "telegram"), buyer ? eq(orders.buyer, buyer) : undefined)).for("update");
    if (!order) throw new MarketError("Эта заявка уже обработана или недоступна.");
    const [item] = await tx.select().from(listings).where(and(eq(listings.id, order.product), eq(listings.state, "reserved"), eq(listings.seller, order.seller))).for("update");
    if (!item || item.price !== order.total) throw new MarketError("Не удалось проверить резерв товара.");
    if (result === "fund") {
      await fundReserve(tx, order, item.delivery, receipt);
      return;
    }
    await tx.update(listings).set({ state: "active" }).where(eq(listings.id, item.id));
    await tx.update(orders).set({ status: "cancelled" }).where(eq(orders.id, id));
    await tx.insert(messages).values([
      { sender: support.id, recipient: order.buyer, body: `Заявка ${orderNumber(id)} отменена. Если вы уже оплатили её, свяжитесь с менеджером.`, context: { orderId: id, action: "manager" } },
      { sender: support.id, recipient: order.seller, body: `Неоплаченная заявка ${orderNumber(id)} отменена. Товар «${item.title}» снова в продаже.`, context: { orderId: id, action: "orders" } },
    ]);
  });
}
