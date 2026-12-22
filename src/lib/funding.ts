import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { members, messages, operations, settings, topups } from "@/db/schema";
import { support } from "./catalog";
import { bankReference } from "./transfer";
import { MarketError } from "./session";
import { telegramChat } from "./telegram";
import { money, type TopupMethod } from "./types";

const hour = 60 * 60 * 1000;
const openStates = ["pending", "review"] as const;
const open = () => inArray(topups.status, [...openStates]);
const shopReady = () => Boolean(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY && process.env.LOOTIX_MANAGER_PASSWORD);

// Never assemble an NSPK payment link from a phone number, raw card or guessed parameters.
// Only accept an existing static, unpriced acquiring link supplied by the shop.
export function validateSbpUrl(value: string): string {
  if (!value.trim()) return "";
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new MarketError("Вставьте полную ссылку из QR-кода СБП."); }
  if (url.origin !== "https://qr.nspk.ru" || url.username || url.password || url.hash || !/^\/[a-z0-9_-]{6,160}\/?$/i.test(url.pathname) || url.searchParams.get("type") === "02" || Array.from(url.searchParams.keys()).some((k) => ["sum", "amount"].includes(k.toLowerCase()))) {
    throw new MarketError("Нужна постоянная ссылка https://qr.nspk.ru/ без фиксированной суммы. Динамические QR-коды не подходят.");
  }
  return value.trim();
}

export async function fundingConfig(): Promise<{ method: TopupMethod; url: string }> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, "sbp"));
  const url = row?.value || "";
  return { url, method: shopReady() ? "yookassa" : url && process.env.LOOTIX_MANAGER_PASSWORD ? "sbp" : "telegram" };
}

interface YooPayment {
  id: string;
  amount: { value: string; currency: string };
  status: string;
  paid: boolean;
  test: boolean;
  recipient: { account_id: string };
  payment_method: { type: string };
  metadata: { topup_ref: string };
  confirmation?: { confirmation_url?: string };
}

async function gateway(id?: string, init?: { key: string; payload: Record<string, unknown> }): Promise<YooPayment> {
  const shop = process.env.YOOKASSA_SHOP_ID;
  const key = process.env.YOOKASSA_SECRET_KEY;
  if (!shop || !key) throw new MarketError("Проверка СБП временно недоступна. Сохраните номер заявки и свяжитесь с менеджером.");
  try {
    const response = await fetch(`https://api.yookassa.ru/v3/payments${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: init ? "POST" : "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Basic ${Buffer.from(`${shop}:${key}`).toString("base64")}`,
        ...(init ? { "Content-Type": "application/json", "Idempotence-Key": init.key } : {}),
      },
      body: init ? JSON.stringify(init.payload) : undefined,
    });
    if (!response.ok) throw new Error("provider error");
    return await response.json() as YooPayment;
  } catch {
    throw new MarketError("ЮKassa временно недоступна. Проверьте статус позже или обратитесь к менеджеру.");
  }
}

function verify(payment: YooPayment, request: { ref: string; amount: number }) {
  if (!payment.id || payment.amount?.currency !== "RUB" || payment.amount.value !== request.amount.toFixed(2) ||
    payment.metadata?.topup_ref !== request.ref || payment.recipient?.account_id !== process.env.YOOKASSA_SHOP_ID ||
    payment.payment_method?.type !== "sbp" || payment.test !== false) {
    throw new MarketError("Параметры платежа не совпали или магазин работает в тестовом режиме. Обратитесь к менеджеру.");
  }
}

function returnUrl(ref: string, origin: string) {
  let site: URL;
  try { site = new URL(process.env.LOOTIX_SITE_URL || origin); }
  catch { throw new MarketError("Не настроен адрес магазина для возврата после оплаты."); }
  if (site.protocol !== "https:") throw new MarketError("Для оплаты через СБП нужен защищённый адрес магазина.");
  return `${site.origin}/?wallet=${ref}`;
}

export async function requestTopup(member: string, amount: number, origin: string) {
  const { method, url: staticLink } = await fundingConfig();
  // Serialize creation per wallet, reuse a live identical request on double click or retry.
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ balance: members.balance }).from(members).where(eq(members.id, member)).for("update");
    const existing = await tx.select().from(topups).where(and(eq(topups.member, member), open(), gt(topups.createdAt, new Date(Date.now() - hour))))
      .orderBy(desc(topups.createdAt));
    const same = existing.find((row) => row.method === method && row.amount === amount && (method !== "sbp" || row.url === staticLink));
    if (same) return same.ref;
    if (existing.length >= 6 || user.balance + amount + existing.reduce((sum, r) => sum + r.amount, 0) > 1000000) {
      throw new MarketError("Достигнут лимит пополнений. Проверьте открытые заявки в кошельке.");
    }
    const id = randomUUID();
    const ref = `LT-${randomBytes(5).toString("hex").toUpperCase()}`;
    let url = staticLink;
    let providerId: string | null = null;
    if (method === "yookassa") {
      const payment = await gateway(undefined, { key: id, payload: {
        amount: { value: amount.toFixed(2), currency: "RUB" },
        payment_method_data: { type: "sbp" }, capture: true,
        confirmation: { type: "redirect", return_url: returnUrl(ref, origin) },
        description: `Пополнение кошелька Lootix ${ref}`, metadata: { topup_ref: ref },
      } });
      verify(payment, { ref, amount });
      const confirmation = payment.confirmation?.confirmation_url;
      if (!confirmation || !/^https:\/\/(?:yoomoney\.ru|yookassa\.ru|qr\.nspk\.ru)\//i.test(confirmation) || payment.status !== "pending") {
        throw new MarketError("Не удалось получить платёжную ссылку СБП. Попробуйте позже.");
      }
      providerId = payment.id;
      url = confirmation;
    } else if (method === "telegram") {
      url = telegramChat(`Здравствуйте! Пополнение Lootix ${ref} на ${amount} ₽. Пришлите, пожалуйста, QR-код СБП.`);
    }
    await tx.insert(topups).values({ id, ref, member, amount, method, url, providerId });
    return ref;
  });
}

// No client flag can reach a credited state. A verified gateway payment OR a manager's
// manual bank match is required. The guarded transition and posting are one transaction.
async function finalize(ref: string, credit: boolean, source: "manager" | "provider", transactionRef?: string) {
  return db.transaction(async (tx) => {
    const reference = credit && source === "manager" ? await bankReference(tx, transactionRef) : transactionRef;
    const [row] = await tx.update(topups).set({
      status: credit ? "credited" : "cancelled", closedAt: new Date(),
      transactionRef: credit ? reference : null,
    }).where(and(eq(topups.ref, ref), open(), source === "provider" ? eq(topups.method, "yookassa") : inArray(topups.method, ["telegram", "sbp"])))
      .returning({ member: topups.member, amount: topups.amount });
    if (!row) return false;
    if (credit) {
      await tx.update(members).set({ balance: sql`${members.balance} + ${row.amount}` }).where(eq(members.id, row.member));
      await tx.insert(operations).values({ member: row.member, amount: row.amount, type: "deposit", label: `Пополнение по QR · ${ref}` });
    }
    await tx.insert(messages).values({ sender: support.id, recipient: row.member,
      body: credit ? `Пополнение ${ref} подтверждено. На баланс зачислено ${money(row.amount)}.` : `Пополнение ${ref} закрыто. Если вы уже оплатили заявку, свяжитесь с менеджером.`,
      context: { action: credit ? "wallet" : "manager" },
    });
    return true;
  });
}

export async function settleManually(ref: string, receipt?: string) {
  if (!await finalize(ref, receipt !== undefined, "manager", receipt)) throw new MarketError("Заявка уже закрыта или назначена для автоматической проверки.");
}

export async function verifyGatewayPayment(providerId: string) {
  const [row] = await db.select().from(topups).where(and(eq(topups.providerId, providerId), eq(topups.method, "yookassa"), open()));
  if (!row) return;
  const payment = await gateway(providerId);
  verify(payment, row);
  if (payment.id !== row.providerId) throw new MarketError("Номер платежа не совпал. Обратитесь к менеджеру.");
  if (payment.status === "succeeded" && payment.paid === true) await finalize(row.ref, true, "provider", `yoo:${payment.id}`);
  else if (payment.status === "canceled") await finalize(row.ref, false, "provider");
}

export async function changeTopup(member: string, ref: string, action: "checkTopup" | "reportTopup" | "cancelTopup") {
  const owned = and(eq(topups.member, member), eq(topups.ref, ref));
  const [row] = await db.select().from(topups).where(owned);
  if (!row) throw new MarketError("Заявка не найдена в вашем профиле.");
  if (row.status === "credited" || row.status === "cancelled") return;
  if (action === "checkTopup") {
    if (row.providerId) await verifyGatewayPayment(row.providerId);
    return;
  }
  if (row.method === "yookassa") throw new MarketError("Статус этого платежа определяет банк.");
  const cancel = action === "cancelTopup";
  const [changed] = await db.update(topups).set({ status: cancel ? "cancelled" : "review", closedAt: cancel ? new Date() : null })
    .where(and(owned, eq(topups.status, "pending"))).returning({ id: topups.id });
  if (!changed) throw new MarketError("Заявка уже передана на проверку. Обновите статус.");
}
