import { sql } from "drizzle-orm";
import {
  boolean, check, index, uniqueIndex, integer, jsonb, pgTable, primaryKey, serial,
  smallint, text, timestamp, uuid, varchar,
} from "drizzle-orm/pg-core";
import type { BonusState, DealKind, HoldState, ListingState, OperationType, OrderStatus, PaymentMethod, SupportContext, TopupMethod, TopupStatus } from "@/lib/types";

const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const members = pgTable("market_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 28 }).notNull(),
  avatar: smallint("avatar").notNull().default(0),
  email: varchar("email", { length: 254 }).unique(),
  passwordHash: text("password_hash"),
  phone: varchar("phone", { length: 18 }),
  verifiedAt: timestamp("verified_at", {withTimezone:true}),
  balance: integer("balance").notNull().default(0),
  bonus: text("bonus").$type<BonusState>().notNull().default("available"),
  createdAt: created(),
}, (t) => [uniqueIndex("unique_member_phone").on(t.phone), check("balance_non_negative", sql`${t.balance} >= 0`)]);

export const sessions = pgTable("market_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  member: uuid("member").notNull().references(() => members.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const listings = pgTable("market_listings", {
  id: uuid("id").defaultRandom().primaryKey(),
  seller: uuid("seller").notNull().references(() => members.id),
  mode: varchar("mode", { length: 96 }),
  placeId: varchar("place_id", { length: 20 }),
  category: text("category").notNull(),
  title: varchar("title", { length: 94 }).notNull(),
  kind: text("kind").$type<DealKind>().notNull(),
  art: smallint("art").notNull(),
  price: integer("price").notNull(),
  currencyAmount: integer("currency_amount"),
  description: text("description").notNull(),
  delivery: text("delivery").notNull(),
  state: text("state").$type<ListingState>().notNull().default("active"),
  createdAt: created(),
}, (t) => [index("listing_by_seller").on(t.seller), check("positive_price", sql`${t.price} > 0`)]);

// Image bytes stay out of the public catalogue and chat snapshots.
export const listingImages = pgTable("market_listing_images", {
  listing: uuid("listing").primaryKey().references(() => listings.id, { onDelete: "cascade" }),
  webp: text("webp").notNull(),
});

export const favorites = pgTable("market_favorites", {
  member: uuid("member").notNull().references(() => members.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  createdAt: created(),
}, (t) => [primaryKey({ columns: [t.member, t.key] })]);

export const orders = pgTable("market_orders", {
  id: serial("id").primaryKey(),
  buyer: uuid("buyer").notNull().references(() => members.id),
  // The catalog uses a single storefront ID. Community purchases keep their member UUID.
  seller: text("seller").notNull(),
  payment: text("payment").$type<PaymentMethod>().notNull().default("wallet"),
  status: text("status").$type<OrderStatus>().notNull().default("complete"),
  product: text("product").notNull(),
  mode: varchar("mode", { length: 96 }),
  placeId: varchar("place_id", { length: 20 }),
  title: text("title").notNull(),
  category: text("category").notNull(),
  art: smallint("art").notNull(),
  quantity: smallint("quantity").notNull(),
  currencyAmount: integer("currency_amount"),
  total: integer("total").notNull(),
  cashback: integer("cashback").notNull(),
  delivery: text("delivery").notNull(),
  rating: smallint("rating"),
  createdAt: created(),
}, (t) => [index("orders_by_buyer").on(t.buyer), index("orders_by_merchant").on(t.seller)]);

export const operations = pgTable("market_operations", {
  id: serial("id").primaryKey(),
  member: uuid("member").notNull().references(() => members.id),
  amount: integer("amount").notNull(),
  type: text("type").$type<OperationType>().notNull(),
  label: text("label").notNull(),
  orderId: integer("order_id").references(() => orders.id),
  createdAt: created(),
}, (t) => [index("wallet_history").on(t.member, t.createdAt), uniqueIndex("one_order_operation").on(t.orderId, t.type)]);

export const messages = pgTable("market_messages", {
  id: serial("id").primaryKey(),
  sender: text("sender").notNull(),
  recipient: text("recipient").notNull(),
  body: text("body").notNull(),
  context: jsonb("context").$type<SupportContext>(),
  seen: boolean("seen").notNull().default(false),
  createdAt: created(),
}, (t) => [index("inbox").on(t.recipient, t.sender), index("outbox").on(t.sender)]);

// Separate payment requests from posted wallet operations. An open request has no value.
export const topups = pgTable("market_topups", {
  id: uuid("id").defaultRandom().primaryKey(),
  member: uuid("member").notNull().references(() => members.id),
  ref: varchar("ref", { length: 14 }).notNull().unique(),
  amount: integer("amount").notNull(),
  method: text("method").$type<TopupMethod>().notNull(),
  status: text("status").$type<TopupStatus>().default("pending").notNull(),
  url: text("url").notNull(),
  providerId: text("provider_id").unique(),
  transactionRef: text("transaction_ref").unique(),
  createdAt: created(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => [
  check("topup_amount", sql`${t.amount} between 10 and 50000`),
  index("topups_user").on(t.member, t.createdAt),
  index("open_topups").on(t.status, t.method),
]);

export const settings = pgTable("market_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Only the retail price is included in public snapshots.
export const prices = pgTable("market_prices", {
  product: text("product").primaryKey(),
  price: integer("price").notNull(),
  cost: integer("cost"),
}, (t) => [check("valid_retail_price", sql`${t.price} between 10 and 50000`)]);

export const loginChallenges = pgTable("market_login_challenges", {
  id: uuid("id").defaultRandom().primaryKey(),
  destination: varchar("destination", { length: 254 }).notNull(),
  channel: text("channel").$type<"email" | "phone">().notNull(),
  client: text("client").notNull(),
  intent: text("intent").$type<"login" | "register">().notNull(),
  member: uuid("member").references(() => members.id, {onDelete: "cascade"}),
  codeHash: text("code_hash").notNull(),
  attempts: smallint("attempts").notNull().default(0),
  consumed: boolean("consumed").notNull().default(false),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: created(),
}, (t) => [index("verification_destination").on(t.destination,t.createdAt), index("verification_client").on(t.client,t.createdAt)]);

export const awards = pgTable("market_achievements", {
  member: uuid("member").notNull().references(() => members.id, { onDelete: "cascade" }),
  badge: text("badge").notNull(),
  createdAt: created(),
}, (t) => [primaryKey({columns:[t.member,t.badge]})]);

// Each funded order has exactly one escrow entry. Closed entries are retained for audit.
export const escrows = pgTable("market_escrows", {
  orderId: integer("order_id").primaryKey().references(() => orders.id),
  amount: integer("amount").notNull(),
  // Manager-checked transfer reference, private to the payment ledger.
  transactionRef: text("transaction_ref").unique(),
  state: text("state").$type<HoldState>().notNull().default("held"),
  fundedAt: timestamp("funded_at", { withTimezone: true }).defaultNow().notNull(),
  buyerConfirmedAt: timestamp("buyer_confirmed_at", { withTimezone: true }),
  sellerConfirmedAt: timestamp("seller_confirmed_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => [
  check("reserve_amount_positive", sql`${t.amount} > 0`),
  check("reserve_state_valid", sql`${t.state} IN ('held', 'disputed', 'released', 'refunded')`),
  check("reserve_settlement_time", sql`(${t.closedAt} IS NOT NULL) = (${t.state} IN ('released', 'refunded'))`),
  check("payout_requires_both_parties", sql`(${t.state} = 'released') = (${t.buyerConfirmedAt} IS NOT NULL AND ${t.sellerConfirmedAt} IS NOT NULL)`),
  index("reserves_by_state").on(t.state, t.fundedAt),
]);

export const disputes = pgTable("market_disputes", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => escrows.orderId),
  openedBy: text("opened_by").$type<"buyer" | "seller">().notNull(),
  reason: text("reason").notNull(),
  openedAt: timestamp("opened_at", { withTimezone: true }).defaultNow().notNull(),
  decision: text("decision").$type<"resume" | "refund">(),
  response: text("response"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (t) => [
  index("disputes_by_order").on(t.orderId, t.openedAt),
  uniqueIndex("one_active_dispute").on(t.orderId).where(sql`${t.resolvedAt} IS NULL`),
  check("dispute_participant", sql`${t.openedBy} IN ('buyer', 'seller')`),
  check("valid_dispute_decision", sql`(${t.decision} IS NULL AND ${t.resolvedAt} IS NULL AND ${t.response} IS NULL) OR (${t.decision} IS NOT NULL AND ${t.decision} IN ('resume','refund') AND ${t.resolvedAt} IS NOT NULL AND ${t.response} IS NOT NULL)`),
]);
