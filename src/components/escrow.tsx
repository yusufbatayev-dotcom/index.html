import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, CheckCheck, ChevronRight, CircleCheck, CircleHelp, CirclePause, Clock3, HandCoins, LockKeyhole, PackageCheck, RotateCcw, ShieldCheck, Wallet } from "lucide-react";
import { dateLabel, hasHold, heldTotal, money, needsConfirmation, orderNumber, type Purchase } from "@/lib/types";
import { manager } from "@/lib/telegram";
import { ManagerLink, TelegramIcon } from "./contact";
import { MarketLink, useMarket } from "./market-context";

export function EscrowLink({ short = false }: { short?: boolean }) {
  const { show } = useMarket();
  return <button type="button" className={short ? "escrow-short" : "escrow-feature"} onClick={() => show({ type: "escrow" })}>
    <ShieldCheck size={short ? 18 : 23} strokeWidth={2} />
    {short ? <span>Как работает эскроу</span> : <span><strong>Безопасная сделка</strong><small>Выплата только после двух подтверждений</small></span>}
    <ChevronRight size={16} />
  </button>;
}

export function EscrowGuide() {
  const [sale, setSale] = useState(false);
  const { data, show } = useMarket();
  const roleOrders = data.orders.filter((o) => (sale ? o.seller : o.buyer) === data.me.id);
  const steps = [
    { icon: LockKeyhole, label: "Оплата в резерве", text: sale
      ? "Дождитесь статуса «В резерве» в заказе. Пока статус «Ожидает оплаты», не передавайте товар, даже если вам прислали чек."
      : "Сумма списывается с кошелька и остаётся в резерве Lootix. При оплате через Telegram резерв создаётся после проверки перевода менеджером." },
    { icon: PackageCheck, label: sale ? "Подтвердите передачу" : "Проверьте товар", text: sale
      ? "Данные из объявления откроются покупателю. Доведите обмен до конца, затем нажмите «Подтвердить передачу» в разделе «Заказы → Продажи»."
      : "Откройте «Заказы → Покупки». Проверьте код или дождитесь передачи предмета. Только затем нажмите «Подтвердить получение»." },
    { icon: HandCoins, label: "Выплата продавцу", text: "После подтверждения продавца и покупателя сумма автоматически поступит на баланс продавца. По таймеру деньги не переводятся." },
  ];
  return <div className="escrow-guide">
    <div className="guide-intro"><div className="protection-emblem"><ShieldCheck size={39} /></div>
      <div><strong>Безопасная сделка</strong><p>До двух подтверждений деньги не может потратить ни одна сторона.</p></div>
    </div>
    <div className="wallet-tabs" role="group" aria-label="Как работает эскроу для участников"><button aria-pressed={!sale} onClick={() => setSale(false)}>Я покупатель</button><button aria-pressed={sale} onClick={() => setSale(true)}>Я продавец</button></div>
    <ol className="guide-steps">{steps.map((step) => <li key={step.label}><span><step.icon size={19} /></span><div><strong>{step.label}</strong><p>{step.text}</p></div></li>)}</ol>
    <details className="guide-trouble"><summary><CircleHelp size={18} />Что делать, если возникла проблема?<ChevronRight size={17} /></summary>
      <p>Откройте спор в заказе до второго подтверждения. Выплата остановится. Менеджер может вернуть сумму на кошелёк покупателя или возобновить сделку с двумя новыми подтверждениями.</p>
      <p>Резерв ведётся на площадке Lootix, это не банковский счёт эскроу. Переводы напрямую другому пользователю не защищены.</p>
    </details>
    {roleOrders.length ? <MarketLink className="btn primary full" to="orders" value={sale ? "sales" : undefined}>{sale ? "Мои продажи" : "Мои покупки"}<ArrowRight size={17} /></MarketLink> : sale ? <button className="btn primary full" onClick={() => show({ type: "sell" })}>Добавить товар<ArrowRight size={17} /></button> : <MarketLink to="home" className="btn primary full">Перейти в каталог<ArrowRight size={17} /></MarketLink>}
  </div>;
}

function ParticipantStatus({ order, side }: { order: Purchase; side: "seller" | "buyer" }) {
  const { data: { me }, people } = useMarket();
  const seller = side === "seller";
  const timestamp = seller ? order.escrow?.sellerConfirmedAt : order.escrow?.buyerConfirmedAt;
  const you = me.id === order[side];
  const name = you ? "Вы" : people.get(order[side])?.name || (seller ? "Продавец" : "Покупатель");
  return <li className={timestamp ? "step-done" : ""}>
    <span className="step-check">{timestamp ? <Check size={14} strokeWidth={3} /> : <Clock3 size={14} />}</span>
    <div><strong>{seller ? "Передача товара" : "Получение товара"}</strong><small>{name} · {seller ? "продавец" : "покупатель"}</small></div>
    <span className="party-note">{timestamp ? dateLabel(timestamp) : order.status === "disputed" ? "Пауза" : "Ожидание"}</span>
  </li>;
}

export function EscrowPanel({ order }: { order: Purchase }) {
  const { data: { me } } = useMarket();
  const hold = order.escrow;
  if (!hold) return null;
  const sale = order.seller === me.id;
  const disputed = order.status === "disputed";
  const complete = order.status === "complete";
  const returned = order.status === "refunded";
  const confirmations = Number(!!hold.buyerConfirmedAt) + Number(!!hold.sellerConfirmedAt);
  const Icon = returned ? RotateCcw : complete ? CheckCheck : disputed ? CirclePause : LockKeyhole;
  const headline = returned ? "Деньги возвращены" : complete ? "Сделка завершена" : disputed ? "Выплата приостановлена" : "Деньги в резерве";
  return <section className={`escrow-card escrow-${hold.state}`} aria-label="Статус безопасной сделки" aria-live="polite">
    <div className="hold-title">
      <span className="hold-symbol"><Icon size={21} /></span>
      <div><strong>{headline}</strong><small>{returned ? "На кошелёк покупателя" : complete ? sale ? "Зачислено на ваш баланс" : "Переведено продавцу" : `${confirmations} из 2 подтверждений`}</small></div>
      <b>{money(hold.amount)}</b>
    </div>
    {!returned && <ul className="escrow-parties"><ParticipantStatus order={order} side="seller" /><ParticipantStatus order={order} side="buyer" /></ul>}
    {!!hold.closedAt && <div className="hold-time">{returned ? "Возврат" : "Выплата"} · {dateLabel(hold.closedAt)}</div>}
  </section>;
}

export function DisputeLog({ order }: { order: Purchase }) {
  const { data: { me } } = useMarket();
  const cases = order.escrow?.disputes;
  if (!cases?.length) return null;
  const current = cases.find((c) => !c.decision);
  const history = cases.filter((c) => !!c.decision);
  return <div className="dispute-log">
    {current && <div className="dispute-notice">
      <h3><AlertTriangle size={18} />Спор открыт</h3>
      <p className="case-caption">{order[current.openedBy] === me.id ? "Вы" : current.openedBy === "buyer" ? "Покупатель" : "Продавец"} · {dateLabel(current.openedAt)}</p>
      <p className="case-text">{current.reason}</p>
      <p>Деньги остаются в резерве. До решения менеджера подтверждение и выплата недоступны. При необходимости отправьте материалы по спору в Telegram.</p>
      <ManagerLink className="text-action" message={`Здравствуйте! Открыт спор по заказу ${orderNumber(order.id)} на Lootix. Прошу рассмотреть обращение.`}><TelegramIcon size={17} />{manager} · Написать менеджеру</ManagerLink>
    </div>}
    {history.map((entry, index) => <details key={entry.id} className="case-history" open={index === 0 && !current && order.status !== "complete"}>
      <summary>{entry.decision === "refund" ? "Решение о возврате" : "Спор закрыт · сделка возобновлена"}<ChevronRight size={15} /></summary>
      <div><small>Причина спора · {dateLabel(entry.openedAt)}</small><p>{entry.reason}</p>
        <small>Решение менеджера{entry.resolvedAt ? ` · ${dateLabel(entry.resolvedAt)}` : ""}</small><p>{entry.response}</p>
        {entry.decision === "resume" && <p>Прежние подтверждения сброшены. Для выплаты нужно согласие обеих сторон.</p>}
      </div>
    </details>)}
  </div>;
}

export function EscrowActions({ order }: { order: Purchase }) {
  const { send, notify, pending, data: { me } } = useMarket();
  const [form, setForm] = useState<"confirm" | "dispute" | null>(null);
  const [reason, setReason] = useState("");
  const sale = order.seller === me.id;
  const mustConfirm = needsConfirmation(order, me.id);
  const confirm = async () => {
    const result = await send({ action: sale ? "confirmDelivery" : "confirmReceipt", order: order.id, afterDispute: order.escrow?.disputes[0]?.id });
    if (!result) return;
    setForm(null);
    const settled = result.data.orders.find((item) => item.id === order.id)?.status === "complete";
    notify(settled ? sale ? "Сделка завершена. Деньги на вашем балансе." : "Сделка завершена. Деньги поступили продавцу." : "Подтверждение принято. Сумма остаётся в резерве.");
  };
  if (order.status !== "held" || !order.escrow) return null;
  if (form === "dispute") return <form className="dispute-form" onSubmit={async (e) => {
    e.preventDefault();
    if (reason.trim().length < 5 || pending) return;
    const result = await send({ action: "openDispute", order: order.id, reason: reason.trim() });
    if (result) { setForm(null); notify("Спор открыт. Выплата приостановлена."); }
  }}>
    <label>Причина спора<textarea className="field" placeholder="Опишите проблему и что уже пробовали сделать" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} maxLength={1000} required rows={3} /></label>
    <p className="form-caption">Минимум 5 символов. Текст увидят менеджер и вторая сторона. Не указывайте пароли и платёжные данные.</p>
    <div className="deal-actions"><button type="button" className="btn secondary" disabled={pending} onClick={() => setForm(null)}>Назад</button><button type="submit" className="btn challenge-btn" disabled={pending || reason.trim().length < 5}>Отправить спор</button></div>
  </form>;
  if (form === "confirm" && mustConfirm) return <section className="deal-consent">
    <h3>{sale ? "Вы передали весь товар?" : "Вы получили и проверили товар?"}</h3>
    <p>{sale ? "Подтвердите, только если выполнили условия заказа." : "Если товар не получен или не работает, откройте спор вместо подтверждения."} После двух подтверждений {money(order.total)} поступят {sale ? "на ваш баланс" : "продавцу"}. Отменить выплату на сайте будет нельзя.</p>
    <div className="deal-actions"><button className="btn secondary" disabled={pending} onClick={() => setForm(null)}>Назад</button><button type="button" className="btn primary" disabled={pending} onClick={confirm}><Check size={17} />{sale ? "Да, передал" : "Да, получил"}</button></div>
  </section>;
  return <div className="deal-controls">
    {mustConfirm ? <>
      <p className="form-caption">{sale ? "Убедитесь, что вы передали товар полностью. Покупатель получит уведомление после вашего подтверждения." : "Проверьте код или дождитесь передачи товара. Подтверждайте получение только после проверки."}</p>
      <button type="button" className="btn primary full lg" disabled={pending} onClick={() => setForm("confirm")}><CircleCheck size={19} />{sale ? "Подтвердить передачу" : "Подтвердить получение"}</button>
    </> : <div className="confirmation-wait"><Clock3 size={18} /><div><strong>{sale ? "Ждём покупателя" : "Ждём продавца"}</strong><small>Ваше подтверждение принято. Деньги в резерве.</small></div></div>}
    <button type="button" className="dispute-link" disabled={pending} onClick={() => setForm("dispute")}><AlertTriangle size={16} />Открыть спор</button>
  </div>;
}

export function ReserveSummary({ sales }: { sales: boolean }) {
  const { data: { orders, me }, show } = useMarket();
  const deals = orders.filter((item) => (sales ? item.seller : item.buyer) === me.id && hasHold(item));
  const total = heldTotal(deals, me.id, sales ? "seller" : "buyer");
  const attention = deals.filter((order) => needsConfirmation(order, me.id));
  const disputes = deals.filter((order) => order.status === "disputed");
  return <section className="reserve-summary">
    <div className="summary-amount"><span className="hold-symbol"><LockKeyhole size={22} /></span><div><small>{sales ? "Ожидает выплаты" : "В резерве"}</small><b>{money(total)}</b></div></div>
    <div className="summary-hint">{attention.length ? <button type="button" onClick={() => show({ type: "order", orderId: attention[0].id })}>Нужно ваше подтверждение: {attention.length}<ChevronRight size={16} /></button>
      : disputes.length ? <button type="button" onClick={() => show({ type: "order", orderId: disputes[0].id })}>На рассмотрении: {disputes.length}<ChevronRight size={16} /></button>
      : deals.length ? <span>Ожидаем подтверждения второй стороны</span> : <span>Выплата продавцу после двух подтверждений</span>}</div>
    <EscrowLink short />
  </section>;
}

export function ReserveWallet() {
  const { data: { orders, me }, show } = useMarket();
  const active = orders.filter(hasHold);
  const purchases = active.filter((o) => o.buyer === me.id);
  const sales = active.filter((o) => o.seller === me.id);
  return <div className="reserve-wallet">
    {!active.length ? <EscrowLink short /> : <>
      <h3><ShieldCheck size={18} />Резерв сделок</h3>
      {[purchases, sales].map((items, index) => items.length ? <button key={index} className="reserve-wallet-line" onClick={() => show({ type: "order", orderId: items[0].id })}>
        {index ? <HandCoins size={17} /> : <Wallet size={17} />}<span>{index ? "Ожидает выплаты" : "Мои покупки"} · {items.length}</span>
        <b>{money(items.reduce((sum, o) => sum + o.total, 0))}</b><ChevronRight size={16} />
      </button> : null)}
      <small>Суммы в резерве не входят в доступный баланс.</small>
      <MarketLink className="text-action" to="orders" value={purchases.length ? undefined : "sales"}>Все сделки<ChevronRight size={16} /></MarketLink>
    </>}
  </div>;
}

export function PeerOrderShortcut({ peerId }: { peerId: string }) {
  const { data: { orders, me }, show } = useMarket();
  const current = orders.filter((o) => (o.buyer === peerId || o.seller === peerId) && hasHold(o));
  const order = current.find((o) => needsConfirmation(o, me.id)) ?? current[0];
  if (!order) return null;
  return <button className="peer-order-shortcut" onClick={() => show({ type: "order", orderId: order.id })}>
    <ShieldCheck size={19} /><span>{orderNumber(order.id)} · {order.status === "disputed" ? "Открыт спор" : "В резерве"}</span><b>{money(order.total)}</b><ChevronRight size={17} />
  </button>;
}
