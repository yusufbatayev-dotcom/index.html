import "server-only";
import { and, avg, count, desc, eq, getTableColumns, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { awards, disputes, escrows, favorites, listings, members, messages, operations, orders, topups } from "@/db/schema";
import { creatorId } from "./verification";
import { deliveryOptions } from "./delivery";
import { officialProfile, publicName } from "./creator";
import { support } from "./catalog";
import { fundingConfig } from "./funding";
import { welcome } from "./session";
import type { EscrowDetails, MarketData, Member, Person, Purchase } from "./types";

const guest: Member = { id: "", name: "Игрок", balance: 0, bonus: "available", avatar: 0, email: null, phone: null, developer: false, verified: false };
const serialize = <T extends { createdAt: Date }>(row: T) => {
  const { createdAt, ...rest } = row;
  return { ...rest, createdAt: createdAt.getTime() };
};
export const isMemberId = (id: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function getOrders(tx: Tx, viewer: string): Promise<Purchase[]> {
  const participant = or(eq(orders.buyer, viewer), eq(orders.seller, viewer));
  const result = await tx.select({ order: getTableColumns(orders), hold: getTableColumns(escrows) })
    .from(orders).leftJoin(escrows, eq(escrows.orderId, orders.id)).where(participant).orderBy(desc(orders.id));
  if (!result.length) return [];
  const history = await tx.select(getTableColumns(disputes)).from(disputes)
    .innerJoin(orders, eq(disputes.orderId, orders.id)).where(participant).orderBy(desc(disputes.id));
  const cases = new Map<number, EscrowDetails["disputes"]>();
  for (const entry of history) {
    const list = cases.get(entry.orderId) ?? [];
    list.push({ id: entry.id, reason: entry.reason, openedBy: entry.openedBy,
      openedAt: entry.openedAt.getTime(), resolvedAt: entry.resolvedAt?.getTime() ?? null,
      decision: entry.decision, response: entry.response,
    });
    cases.set(entry.orderId, list);
  }
  return result.map(({ order, hold }) => ({
    ...serialize(order),
    // Never expose delivery to somebody with an unpaid or revoked order.
    delivery: ["complete", "held", "disputed"].includes(order.status) ? order.delivery : "",
    escrow: hold ? {
      state: hold.state, amount: hold.amount, fundedAt: hold.fundedAt.getTime(),
      buyerConfirmedAt: hold.buyerConfirmedAt?.getTime() ?? null,
      sellerConfirmedAt: hold.sellerConfirmedAt?.getTime() ?? null,
      closedAt: hold.closedAt?.getTime() ?? null, disputes: cases.get(order.id) ?? [],
    } : undefined,
  }));
}

export async function snapshot(viewer: string | null): Promise<MarketData> {
  const [funding, owner] = await Promise.all([fundingConfig(), creatorId()]);
  // Use one read snapshot so that a simultaneous payout cannot be shown both as
  // available money and as a current hold. Listing delivery stays private.
  return db.transaction(async (tx) => {
    const available = await tx.select({
      id: listings.id, category: listings.category, seller: listings.seller, mode: listings.mode, placeId: listings.placeId,
      kind: listings.kind, title: listings.title, art: listings.art, price: listings.price, currencyAmount: listings.currencyAmount,
      createdAt: listings.createdAt, state: listings.state, description: listings.description,
    }).from(listings).where(or(eq(listings.state, "active"), viewer ? eq(listings.seller, viewer) : undefined))
      .orderBy(desc(listings.createdAt));
    const [profile] = viewer ? await tx.select({ id: members.id, name: members.name, email: members.email, phone: members.phone, verified: sql`${members.verifiedAt} is not null`.mapWith(Boolean), avatar: members.avatar, balance: members.balance, bonus: members.bonus })
      .from(members).where(eq(members.id, viewer)) : [];
    const saved = viewer ? await tx.select({ key: favorites.key }).from(favorites).where(eq(favorites.member, viewer)).orderBy(desc(favorites.createdAt)) : [];
    const purchases = viewer ? await getOrders(tx, viewer) : [];
    const chats = viewer ? await tx.select().from(messages).where(or(eq(messages.recipient, viewer), eq(messages.sender, viewer))).orderBy(messages.id) : [];
    const entries = viewer ? await tx.select().from(operations).where(eq(operations.member, viewer)).orderBy(desc(operations.id)) : [];
    const requests = viewer ? await tx.select({ref: topups.ref, status: topups.status, amount: topups.amount, method: topups.method, url: topups.url, createdAt: topups.createdAt}).from(topups).where(eq(topups.member, viewer)).orderBy(desc(topups.createdAt)) : [];
    const earned = viewer ? await tx.select({ id: awards.badge, createdAt: awards.createdAt }).from(awards).where(eq(awards.member, viewer)).orderBy(desc(awards.createdAt)) : [];
    const ids = [...new Set([
      viewer ?? "", owner ?? "", ...available.map((o) => o.seller), ...purchases.flatMap((p) => [p.buyer, p.seller]),
      ...chats.flatMap((msg) => [msg.sender, msg.recipient]),
    ].filter(isMemberId))];
    const people: Person[] = ids.length ? (await tx.select({
      id: members.id, name: members.name, avatar: members.avatar,
      rating: avg(orders.rating), sales: count(orders.id),
    }).from(members).leftJoin(orders, and(eq(orders.seller, sql`${members.id}::text`), eq(orders.status, "complete")))
      .where(inArray(members.id, ids)).groupBy(members.id))
      .map((person) => ({ ...person, name: publicName(person, owner), developer: owner === person.id, rating: person.rating ? Number(Number(person.rating).toFixed(1)) : null })) : [];
    return {
      topupMethod: funding.method, topups: requests.map((row) => serialize(row)),
      creator: people.find((person) => person.developer) ?? officialProfile,
      auth: deliveryOptions(), achievements: earned.map((row) => serialize(row)),
      me: profile ? { ...profile, name: publicName(profile, owner), developer: owner === profile.id } : guest, members: people, listings: available.map(serialize),
      favorites: saved.map((item) => item.key), orders: purchases,
      operations: entries.map((entry) => serialize(entry)), messages: viewer ? chats.filter((message) => !message.sender.startsWith("shop-") && !message.recipient.startsWith("shop-")).map((message) => serialize(message)) : [{
        id: 0, sender: support.id, recipient: "", body: welcome, createdAt: Date.now(), seen: false,
      }],
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
