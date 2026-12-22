import { currencyLabel } from "./currencies";
import { categoryName } from "./catalog";
import { money, orderNumber, type Purchase } from "./types";

export const manager = "@cyborgGG20";
export const telegramUrl = `https://t.me/${manager.slice(1)}`;
export const telegramChat = (message?: string) => message ? `${telegramUrl}?text=${encodeURIComponent(message)}` : telegramUrl;

export type TelegramDetails = Pick<Purchase, "id" | "category" | "title" | "quantity" | "total" | "mode" | "currencyAmount">;

export function paymentMessage(order: TelegramDetails) {
  return [
    `Здравствуйте! Хочу оплатить заказ ${orderNumber(order.id)} на Lootix.`,
    `Категория: ${categoryName(order.category)}`,
    ...(order.mode ? [`Режим: ${order.mode}`] : []),
    `Товар: ${order.title}`,
    `Количество: ${currencyLabel(order) || `${order.quantity} шт.`}`,
    `Итого: ${money(order.total)}`,
    "Подтвердите, пожалуйста, наличие и пришлите реквизиты для оплаты.",
  ].join("\n");
}

export const paymentLink = (order: TelegramDetails) => telegramChat(paymentMessage(order));
export const orderHelpLink = (order: TelegramDetails) => telegramChat(
  `Здравствуйте! У меня вопрос по заказу ${orderNumber(order.id)} на Lootix: ${categoryName(order.category)} — ${order.title}.`,
);
