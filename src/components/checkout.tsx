import { useState } from "react";
import { ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronRight, Clock3, Copy, MessageCircleMore, ShieldCheck, Star, Wallet, XCircle } from "lucide-react";
import { currencyLabel } from "@/lib/currencies";
import { categoryName } from "@/lib/catalog";
import { dateLabel, money, orderNumber, orderStates, type PaymentMethod, type Purchase } from "@/lib/types";
import { manager, orderHelpLink, paymentLink, paymentMessage } from "@/lib/telegram";
import { MarketLink, useMarket, type Checkout } from "./market-context";
import { ManagerLink, TelegramIcon } from "./contact";
import { Cover } from "./shared";
import { DisputeLog, EscrowActions, EscrowPanel } from "./escrow";

export function CheckoutForm({ order }: { order: Checkout }) {
  const { products, data: { me, orders }, send, show, pending, navigate } = useMarket();
  const quantity = 1;
  const product = products.find((p) => p.id === order.product);
  const [method, setMethod] = useState<PaymentMethod>(order.wallet || (product && me.balance >= product.price) ? "wallet" : "telegram");
  if (!product) return <p>Этот товар уже недоступен.</p>;
  const total = product.price * quantity;
  const enough = total <= me.balance;
  const telegram = method === "telegram";
  const openOrder = orders.find((o) => o.product === order.product && o.payment === "telegram" && o.status === "pending" && o.quantity === quantity && o.total === total);

  async function pay() {
    if (pending) return;
    if (!telegram) {
      if (!enough) { show({ type: "wallet", back: { ...order, quantity, wallet: true } }); return; }
      const result = await send({ action: "buy", product: order.product, quantity, useBonus: false, total });
      if (result?.orderId) {
        navigate("orders");
        show({ type: "order", orderId: result.orderId, success: true });
      }
      return;
    }
    // Open during the actual user gesture. Once the server has priced and numbered
    // the request, navigate the tab. A persistent link also works if popups are blocked.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    const result = await send({ action: "telegramOrder", product: order.product, quantity, total });
    const saved = result?.data.orders.find((o) => o.id === result.orderId);
    if (!saved || saved.status !== "pending") { tab?.close(); return; }
    navigate("orders");
    show({ type: "order", orderId: saved.id });
    if (tab && !tab.closed) tab.location.replace(paymentLink(saved));
  }

  return <>
    <div className="summary-item"><Cover item={product} /><div><span>{categoryName(product.category)}{product.mode && ` · ${product.mode}`}</span><strong>{product.title}</strong><span>{currencyLabel(product) ? `${currencyLabel(product)} · ${money(product.price)}` : `${money(product.price)} за шт.`}</span></div></div>
    <div className="protection-info"><ShieldCheck size={22} /><div><strong>Безопасная сделка</strong><p>Деньги останутся в резерве Lootix, пока продавец не подтвердит передачу, а вы — получение товара.</p></div></div>
    <fieldset className="payment-options" disabled={pending}>
      <legend>Способ оплаты</legend>
      <label className={`payment-choice telegram-choice ${telegram ? "chosen" : ""}`}>
        <span className="manager-symbol"><TelegramIcon size={20} /></span>
        <span className="method-copy"><b>Telegram</b><small>В личном чате с менеджером</small></span>
        <input type="radio" name="payment" value="telegram" checked={telegram} onChange={() => setMethod("telegram")} />
      </label>
      <label className={`payment-choice wallet-choice ${!telegram ? "chosen" : ""}`}>
        <span className="wallet-symbol"><Wallet size={20} /></span>
        <span className="method-copy"><b>Кошелёк Lootix</b><small>Баланс · {money(me.balance)}</small></span>
        <input type="radio" name="payment" value="wallet" checked={!telegram} onChange={() => setMethod("wallet")} />
      </label>
    </fieldset>
    <div className="order-summary checkout-totals">
      <div className="summary-total"><span>К оплате</span><strong>{money(total)}</strong></div>
    </div>
    {telegram ? <>
      <p className="form-caption">Отправьте готовое сообщение в личный чат <ManagerLink />. Менеджер проверит перевод, и деньги попадут в резерв. Если одобрен возврат, сумма вернётся на кошелёк Lootix, не на карту.</p>
      {openOrder && <p className="resume-note">Заявка {orderNumber(openOrder.id)} уже создана. Повторный заказ не нужен.</p>}
      <button className="btn telegram-btn full lg" disabled={pending} onClick={pay}>
        <TelegramIcon size={22} />{pending ? "Готовим заявку…" : openOrder ? "Продолжить в Telegram" : "Оплатить через Telegram"}<ArrowUpRight size={19} />
      </button>
    </> : <>
      <p className="form-caption">После оплаты проверьте товар в заказе. При проблеме откройте спор до завершения сделки.</p>
      {!enough && <p className="validation">Для покупки не хватает {money(total - me.balance)}</p>}
      <button className="btn primary full lg" disabled={pending} onClick={pay}>{enough ? `Оплатить ${money(total)}` : "Пополнить баланс"}<ArrowRight size={18} /></button>
    </>}
  </>;
}

function PendingRequest({ order }: { order: Purchase }) {
  const [cancel, setCancel] = useState(false);
  const [copyManually, setCopyManually] = useState(false);
  const { send, pending, notify } = useMarket();
  return <>
    <p className="form-caption">Отправьте заявку менеджеру <ManagerLink /> в Telegram. Менеджер проверит перевод и поместит деньги в резерв. После оплаты дождитесь подтверждения и не платите повторно.</p>
    <a className="btn telegram-btn full lg" href={paymentLink(order)} target="_blank" rel="noopener noreferrer"><TelegramIcon />Открыть Telegram<ArrowUpRight size={18} /></a>
    <button className="copy-request" onClick={async () => {
      try { await navigator.clipboard.writeText(paymentMessage(order)); notify("Текст заявки скопирован"); }
      catch { setCopyManually(true); }
    }}><Copy size={16} />Скопировать заявку</button>
    {copyManually && <textarea className="field" aria-label="Текст заявки" value={paymentMessage(order)} rows={6} readOnly onFocus={(e) => e.currentTarget.select()} />}
    <div className="request-actions">
      {!cancel ? <>
        <MarketLink to="orders" className="text-action">Мои заказы</MarketLink>
        <button className="text-action cancel-action" onClick={() => setCancel(true)}>Отменить заявку</button>
      </> : <div className="cancel-request">
        <p>Отменить неоплаченную заявку? Если вы уже перевели деньги, сначала свяжитесь с менеджером.</p>
        <div><button className="btn secondary" onClick={() => setCancel(false)}>Назад</button>
          <button disabled={pending} className="btn cancel-action" onClick={async () => {
            if (await send({ action: "cancelOrder", order: order.id })) notify("Заявка отменена");
          }}>Да, отменить</button></div>
      </div>}
    </div>
  </>;
}

export function OrderDetails({ id, success }: { id: number; success?: boolean }) {
  const { data: { orders, me }, people, notify, send, pending } = useMarket();
  const order = orders.find((o) => o.id === id);
  const [copied, setCopied] = useState(false);
  const [hover, setHover] = useState(0);
  if (!order) return <p>Заказ не найден.</p>;
  const sale = order.seller === me.id;
  const peer = people.get(sale ? order.buyer : order.seller);
  const viaTg = order.payment === "telegram";
  const complete = order.status === "complete";
  const protectedDeal = !!order.escrow;
  const pendingPayment = order.status === "pending";
  const detailsAvailable = complete || order.status === "held" || order.status === "disputed";
  const StateIcon = complete ? BadgeCheck : order.status === "cancelled" ? XCircle : Clock3;
  const peerText = sale ? "Покупатель" : "Продавец";
  return <div className="order-dialog-content">
    <div className="summary-item"><Cover item={order} /><div><span>{categoryName(order.category)}{order.mode && ` · ${order.mode}`}</span><strong>{order.title}</strong><span>{currencyLabel(order) ? `${currencyLabel(order)} · ` : ""}{dateLabel(order.createdAt)} · {viaTg ? "Telegram" : "Кошелёк Lootix"}</span></div></div>
    {protectedDeal ? <EscrowPanel order={order} /> : <div className="order-summary compact">
      <div><span>Статус</span><strong className={complete ? "positive" : pendingPayment ? "wait-label" : ""}><StateIcon size={18} />{orderStates[order.status]}</strong></div>
      <div><span>{complete ? sale ? "Поступление" : "Оплачено" : "Сумма заказа"}</span><strong>{money(order.total)}</strong></div>
    </div>}
    {pendingPayment && (sale ? <div className="protection-info pending-funds"><Clock3 size={21} /><div><strong>Оплата ещё не поступила в резерв</strong><p>Не передавайте товар до появления статуса «В резерве». Сообщение от покупателя не подтверждает оплату.</p></div></div> : <PendingRequest order={order} />)}
    {order.status === "cancelled" && <p className="form-caption">{sale ? "Заявка отменена до оплаты. Товар снова в продаже." : <>Заявка закрыта. Если вы уже перевели деньги, напишите менеджеру <ManagerLink /> и укажите номер заказа.</>}</p>}
    {order.status === "refunded" && <p className="form-caption">{sale ? "Выплата не производилась. Объявление закрыто, чтобы уже открытый товар не продавался повторно." : "Деньги возвращены на баланс Lootix. Для проверки откройте историю кошелька."}</p>}
    <DisputeLog order={order} />
    {detailsAvailable && order.delivery && <>
      <h3 className="dialog-section">{sale ? "Данные для покупателя" : "Ваш цифровой товар"}</h3>
      <div className="delivery"><code>{order.delivery}</code><button type="button" aria-label="Скопировать товар" title="Скопировать" onClick={async () => {
        try { await navigator.clipboard.writeText(order.delivery); setCopied(true); notify("Скопировано"); }
        catch { notify("Выделите текст товара и скопируйте его вручную", true); }
      }}>{copied ? <Check size={19} /> : <Copy size={19} />}</button></div>
    </>}
    {order.status === "held" && <EscrowActions key={`${order.id}-${order.escrow?.disputes.length}`} order={order} />}
    {complete && !sale && <div className="review-row"><span>{order.rating ? "Ваша оценка" : "Оцените покупку"}</span>
      <div onMouseLeave={() => setHover(0)}>{[1, 2, 3, 4, 5].map((n) => <button key={n} className={n <= (hover || order.rating || 0) ? "rated" : ""} aria-label={`Оценка ${n}`} disabled={pending} onMouseEnter={() => setHover(n)} onClick={async () => {
        if (await send({ action: "rate", order: id, rating: n })) notify("Спасибо за оценку!");
      }}><Star size={22} fill="currentColor" /></button>)}</div>
    </div>}
    {peer && <MarketLink className="deal-peer" to="chats" value={peer.id}><MessageCircleMore size={18} /><span>{peerText}: <strong>{peer.name}</strong></span><ChevronRight size={16} /></MarketLink>}
    {viaTg && !pendingPayment && order.status !== "disputed" && <a href={orderHelpLink(order)} target="_blank" rel="noopener noreferrer" className="order-manager"><TelegramIcon size={16} />Менеджер {manager}</a>}
    {success && complete && <MarketLink className="btn primary full lg" to="orders">Мои заказы<ChevronRight size={18} /></MarketLink>}
  </div>;
}
