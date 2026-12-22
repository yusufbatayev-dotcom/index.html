import "server-only";
import { and, count, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { awards, favorites, listingImages, listings, members, messages, orders } from "@/db/schema";
import { changeTopup, requestTopup } from "./funding";
import { categoryMap } from "./catalog";
import { isCurrencyKind } from "./currencies";
import { GENERAL_MODE, normalizeMode } from "./modes";
import { lookupPlace } from "./roblox";
import { cancelTelegramOrder, startTelegramOrder } from "./telegram-orders";
import { sendMessage } from "./chat";
import { MarketError } from "./session";
import { isMemberId } from "./snapshot";
import { creatorId } from "./verification";
import { isReservedName } from "./creator";
import type { Action } from "./requests";
import type { MarketResult } from "./types";
import { confirmDeal, fundReserve, openDispute } from "./escrow";

async function optimizePhoto(data: string) {
  try {
    const { default: sharp } = await import("sharp");
    const input = Buffer.from(data, "base64");
    const image = sharp(input, { limitInputPixels: 8000000, failOn: "error" });
    const meta = await image.metadata();
    if (!["jpeg", "webp", "png"].includes(meta.format || "") || !meta.width || !meta.height || Math.min(meta.width,meta.height) < 80) throw new Error("invalid cover");
    return (await image.rotate().resize(840, 525, {fit: "cover", withoutEnlargement: true}).webp({quality: 87}).toBuffer()).toString("base64");
  } catch { throw new MarketError("Не удалось загрузить изображение. Используйте JPG, PNG или WebP размером не менее 80 × 80."); }
}

type PurchaseAction = Extract<Action, { action: "buy" }>;
async function purchase(buyer: string, input: PurchaseAction) {
  const { product, quantity } = input;
  if (!isMemberId(product)) throw new MarketError("Нет такого товара.");
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(listings).where(eq(listings.id, product)).for("update");
    if (!item || item.state !== "active") throw new MarketError("Товар уже продан, зарезервирован или снят с продажи.");
    if (item.seller === buyer) throw new MarketError("Нельзя купить собственный товар.");
    if (quantity !== 1) throw new MarketError("У каждого объявления только одна копия.");
    const total = item.price;
    if (total !== input.total) throw new MarketError("Цена изменилась. Обновите страницу и проверьте сумму ещё раз.");
    const [debit] = await tx.update(members).set({ balance: sql`${members.balance} - ${total}` })
      .where(and(eq(members.id, buyer), gte(members.balance, total))).returning({id: members.id});
    if (!debit) throw new MarketError("На балансе недостаточно средств. Пополните кошелёк.");
    await tx.update(listings).set({ state: "reserved" }).where(eq(listings.id, product));
    const [order] = await tx.insert(orders).values({
      product, title: item.title, category: item.category, art: item.art, quantity, currencyAmount: item.currencyAmount, mode: item.mode, placeId: item.placeId,
      buyer, seller: item.seller, total, delivery: "", cashback: 0, payment: "wallet", status: "pending",
    }).returning();
    await fundReserve(tx, order, item.delivery);
    return order.id;
  });
}

type Change = Exclude<Action, { action: "requestCode" | "verifyCode" | "logout" }>;
export async function applyChange(user: string, input: Change, origin: string): Promise<Omit<MarketResult, "data">> {
  switch (input.action) {
    case "buy": return { orderId: await purchase(user, input) };
    case "telegramOrder": return { orderId: await startTelegramOrder(user, input.product, input.quantity, input.total) };
    case "cancelOrder": await cancelTelegramOrder(user, input.order); break;
    case "confirmReceipt": case "confirmDelivery": {
      await confirmDeal(user, input.order, input.action === "confirmReceipt" ? "buyer" : "seller", input.afterDispute);
      return { orderId: input.order };
    }
    case "openDispute": {
      await openDispute(user, input.order, input.reason);
      return { orderId: input.order };
    }
    case "profile": {
      const owner = await creatorId();
      if (user !== owner && isReservedName(input.name)) throw new MarketError("Это имя закреплено за командой Lootix.");
      // Never store the reserved display alias on an ordinary, reassignable member record.
      await db.update(members).set({ ...(user === owner ? {} : { name: input.name }), avatar: input.avatar }).where(eq(members.id, user));
      break;
    }
    case "startTopup": return { topupRef: await requestTopup(user, input.amount, origin) };
    case "checkTopup": case "reportTopup": case "cancelTopup": {
      await changeTopup(user, input.ref, input.action);
      return { topupRef: input.ref };
    }
    case "favorite": {
      if (!input.save) {
        await db.delete(favorites).where(and(eq(favorites.member, user), eq(favorites.key, input.key)));
        break;
      }
      const key = input.key;
      const valid = (key.startsWith("cat:") && categoryMap.has(key.slice(4))) ||
        (isMemberId(key) && (await db.select({ id: listings.id }).from(listings).where(and(eq(listings.id, key), eq(listings.state, "active")))).length);
      if (!valid) throw new MarketError("Этот товар недоступен.");
      await db.transaction(async tx => {
        await tx.insert(favorites).values({ member: user, key }).onConflictDoNothing();
        const [result] = await tx.select({ n: count() }).from(favorites).where(eq(favorites.member, user));
        if (result.n >= 3) await tx.insert(awards).values({ member: user, badge: "saved" }).onConflictDoNothing();
      });
      break;
    }
    case "create": {
      if (!categoryMap.has(input.category)) throw new MarketError("Выберите игру или приложение из каталога.");
      const { title, category, kind, price, description, delivery, art } = input;
      const placeId = category === "roblox" ? input.placeId : undefined;
      const mode = category === "roblox" ? lookupPlace(placeId)?.name ?? input.mode : undefined;
      if (category === "roblox" && (!mode || !normalizeMode(mode) || /https?:\/\/|www\.|@/i.test(mode))) throw new MarketError("Выберите режим Roblox или укажите его название.");
      const custom = art === -1 && input.photo ? await optimizePhoto(input.photo) : null;
      if (!input.editId && (delivery.length < 3 || (art === -1 && !custom))) throw new MarketError("Добавьте данные для покупателя и обложку.");
      return db.transaction(async tx => {
        let id = input.editId;
        const fields = { title, category, kind, price, description, art, currencyAmount: isCurrencyKind(category, kind) ? input.currencyAmount ?? null : null, mode: mode || null, placeId: placeId || null };
        if (id) {
          const [item] = await tx.select({ state: listings.state, art: listings.art }).from(listings).where(and(eq(listings.id, id), eq(listings.seller, user))).for("update");
          if (!item || !["active", "hidden"].includes(item.state)) throw new MarketError("Сейчас изменить это объявление нельзя.");
          if (art === -1 && item.art !== -1 && !custom) throw new MarketError("Выберите обложку товара.");
          await tx.update(listings).set({ ...fields, ...(delivery ? { delivery } : {}) }).where(eq(listings.id, id));
          if (art !== -1) await tx.delete(listingImages).where(eq(listingImages.listing, id));
        } else {
          await tx.select({ id: members.id }).from(members).where(eq(members.id, user)).for("update");
          const [total] = await tx.select({ n: count() }).from(listings).where(eq(listings.seller, user));
          if (total.n >= 1000) throw new MarketError("Превышен лимит объявлений.");
          const [post] = await tx.insert(listings).values({ ...fields, seller: user, delivery }).returning({ id: listings.id });
          id = post.id;
          if (total.n >= 4) await tx.insert(awards).values({ member: user, badge: "shop" }).onConflictDoNothing();
        }
        if (custom) await tx.insert(listingImages).values({ listing: id, webp: custom }).onConflictDoUpdate({target: listingImages.listing, set: { webp: custom }});
        const badges = ["first"];
        if (mode && mode !== GENERAL_MODE.name) badges.push("roblox");
        await tx.insert(awards).values(badges.map(badge => ({ member: user, badge }))).onConflictDoNothing();
        return { listingId: id };
      });
    }
    case "deleteListing": case "publish": {
      await db.transaction(async tx => {
        const where = and(eq(listings.id, input.product), eq(listings.seller, user), inArray(listings.state, ["active", "hidden"]));
        const [changed] = input.action === "deleteListing" ? await tx.delete(listings).where(where).returning({ id: listings.id })
          : await tx.update(listings).set({ state: input.publish ? "active" : "hidden" }).where(where).returning({ id: listings.id });
        if (!changed) throw new MarketError("Объявление недоступно или товар уже продан.");
        if (input.action === "deleteListing") await tx.delete(favorites).where(eq(favorites.key, input.product));
      });
      break;
    }
    case "rate": {
      await db.transaction(async tx => {
        const [changed] = await tx.update(orders).set({ rating: input.rating }).where(and(eq(orders.id, input.order), eq(orders.buyer, user), eq(orders.status, "complete"))).returning({ seller: orders.seller });
        if (!changed) throw new MarketError("Заказ не найден.");
        if (input.rating === 5 && isMemberId(changed.seller)) await tx.insert(awards).values({ member: changed.seller, badge: "rated" }).onConflictDoNothing();
      });
      break;
    }
    case "message": await sendMessage(user, input.recipient, input.body); break;
    case "read": {
      await db.update(messages).set({ seen: true }).where(and(eq(messages.recipient, user), eq(messages.sender, input.peer), eq(messages.seen, false)));
      break;
    }
  }
  return {};
}
