export const dealKinds = ["Игровая валюта", "Подписки", "Подарочные карты", "Пополнение", "Ключи", "Предметы", "Наборы", "Услуги", "Игровые пропуски", "Другое"] as const;
export type DealKind = (typeof dealKinds)[number];
export type BonusState = "available" | "active" | "spent";
export type ListingState = "active" | "hidden" | "sold" | "reserved" | "returned";
export type OperationType = "deposit" | "purchase" | "cashback" | "sale" | "refund" | "hold";

export interface Category {
  id: string;
  name: string;
  aliases: string;
  group: "games" | "apps";
}

export interface Experience { name: string; id?: string; image?: string; aliases?: string; cover?: string }
export interface ModeData { mode?: string | null; placeId?: string | null }

export interface Offer extends ModeData {
  currencyAmount?: number | null;
  id: string;
  category: string;
  seller: string;
  title: string;
  price: number;
  kind: DealKind;
  art: number;
  description: string;
  state: ListingState;
  createdAt: number;
}

export interface Person {
  developer?: boolean;
  id: string;
  name: string;
  avatar: number;
  rating: number | null;
  sales: number;
}

export interface Member {
  phone: string | null;
  developer: boolean;
  verified: boolean;
  id: string;
  name: string;
  avatar: number;
  email: string | null;
  balance: number;
  bonus: BonusState;
}

export type PaymentMethod = "wallet" | "telegram";
export type OrderStatus = "pending" | "processing" | "held" | "disputed" | "refunded" | "complete" | "cancelled";
export const orderStates: Record<OrderStatus, string> = {
  pending: "Ожидает оплаты", processing: "На выдаче", held: "В резерве", disputed: "Открыт спор",
  refunded: "Возврат", complete: "Выполнен", cancelled: "Отменён",
};

export interface SupportContext {
  category?: string;
  offers?: string[];
  orderId?: number;
  action?: "catalog" | "home" | "manager" | "wallet" | "orders" | "profile" | "sell" | "bonus" | "favorites" | "support" | "escrow";
}

export type HoldState = "held" | "disputed" | "released" | "refunded";
export interface EscrowDetails {
  state: HoldState;
  amount: number;
  fundedAt: number;
  sellerConfirmedAt: number | null;
  buyerConfirmedAt: number | null;
  closedAt: number | null;
  disputes: {
    id: number;
    openedAt: number;
    openedBy: "buyer" | "seller";
    reason: string;
    decision: "resume" | "refund" | null;
    response: string | null;
    resolvedAt: number | null;
  }[];
}

export interface Purchase extends ModeData {
  currencyAmount?: number | null;
  escrow?: EscrowDetails;
  id: number;
  payment: PaymentMethod;
  status: OrderStatus;
  product: string;
  seller: string;
  buyer: string;
  category: string;
  title: string;
  art: number;
  quantity: number;
  total: number;
  cashback: number;
  delivery: string;
  rating: number | null;
  createdAt: number;
}

export interface ChatMessage {
  id: number;
  context?: SupportContext | null;
  sender: string;
  recipient: string;
  body: string;
  seen: boolean;
  createdAt: number;
}

export interface WalletOperation {
  id: number;
  amount: number;
  type: OperationType;
  label: string;
  orderId?: number | null;
  createdAt: number;
}

export type TopupMethod = "yookassa" | "sbp" | "telegram";
export type TopupStatus = "pending" | "review" | "credited" | "cancelled";
export interface Topup {
  ref: string;
  amount: number;
  method: TopupMethod;
  status: TopupStatus;
  url: string;
  createdAt: number;
}
export const fundingLabels: Record<TopupStatus, string> = {
  pending: "Ожидает оплаты", review: "На проверке", credited: "Зачислено", cancelled: "Закрыто",
};
export interface MarketData {
  achievements: { id: string; createdAt: number }[];
  auth: { email: boolean; phone: boolean };
  creator: Person;
  topups: Topup[];
  topupMethod: TopupMethod;
  me: Member;
  members: Person[];
  listings: Offer[];
  favorites: string[];
  orders: Purchase[];
  messages: ChatMessage[];
  operations: WalletOperation[];
}

export interface MarketResult {
  data: MarketData;
  orderId?: number;
  listingId?: string;
  topupRef?: string;
  created?: boolean;
  challenge?: { channel: "email" | "phone"; id: string; contact: string; resendAt: number; expiresAt: number; serverTime: number };
}

const formatter = new Intl.NumberFormat("ru-RU");
export const amount = (value: number) => formatter.format(value);
export const money = (value: number) => `${amount(value)}\u00a0₽`;
export const orderNumber = (id: number) => `#${10000 + id}`;
export function hasHold(order: Purchase) {
  return order.status === "held" || order.status === "disputed";
}
export function heldTotal(orders: Purchase[], member: string, direction: "buyer" | "seller") {
  return orders.reduce((sum, order) => order[direction] === member && hasHold(order) ? sum + order.total : sum, 0);
}
export function needsConfirmation(order: Purchase, user: string) {
  if (!order.escrow || order.status !== "held") return false;
  return order.buyer === user ? !order.escrow.buyerConfirmedAt : order.seller === user && !order.escrow.sellerConfirmedAt;
}
export const cashbackFor = (total: number) => Math.min(500, Math.floor(total / 10));
export const iconPath = (category: string) => `/icons/${category}.webp`;
export const avatarPath = (id: number) => `/avatars/${id}.webp`;
export const productPath = (id: number) => `/products/${id}.webp`;

const longTime = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
const shortTime = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
export const dateLabel = (date: number, short = false) => (short ? shortTime : longTime).format(date);
