import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Check, ChevronRight, CircleCheck, Clock3, Copy, Gift, History, QrCode, RefreshCw, Wallet, XCircle, Zap } from "lucide-react";
import { dateLabel, fundingLabels, money, type Topup } from "@/lib/types";
import { manager, telegramChat } from "@/lib/telegram";
import { ReserveWallet } from "./escrow";
import { useMarket, type Checkout } from "./market-context";
import { ManagerLink, TelegramIcon } from "./contact";

// Keep QR data on this device. Four light modules on every side form the quiet zone.
export function PaymentQr({ url, label }: { url: string; label: string }) {
  const qr = useMemo(() => {
    const { size, data } = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
    let path = "";
    for (let i = 0; i < data.length; i++) if (data[i]) path += `M${i % size + 4} ${Math.floor(i / size) + 4}h1v1h-1z`;
    return { side: size + 8, path };
  }, [url]);
  return <svg role="img" aria-label={label} className="payment-qr" viewBox={`0 0 ${qr.side} ${qr.side}`} shapeRendering="crispEdges">
    <rect width="100%" height="100%" fill="white" /><path fill="#090912" d={qr.path} />
  </svg>;
}

const active = (t: Topup) => t.status === "pending" || t.status === "review";
function FundingTicket({ request, back, close }: { request: Topup; back?: Checkout; close: () => void }) {
  const { send, show, notify, pending } = useMarket();
  const { ref, amount, method, status, url } = request;
  const [checking, setChecking] = useState(false);
  const [cancel, setCancel] = useState(false);
  const manual = method !== "yookassa";
  const contact = method === "telegram";
  const review = status === "review";
  const finished = !active(request);
  const check = useCallback(async (silent = false) => {
    if (!silent) setChecking(true);
    const result = await send({ action: "checkTopup", ref });
    const current = result?.data.topups.find((t) => t.ref === ref);
    if (!silent && current && active(current)) notify(current.status === "review" ? "Менеджер проверяет перевод" : "Оплата пока не подтверждена");
    if (!silent) setChecking(false);
  }, [ref, notify, send]);
  useEffect(() => {
    if (manual || finished) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(delay: number) {
      if (!document.hidden) await check(true);
      if (!stopped) timer = setTimeout(() => poll(Math.min(delay * 1.4, 30000)), delay);
    }
    timer = setTimeout(() => poll(6500), 2500);
    return () => { stopped = true; clearTimeout(timer); };
  }, [check, manual, finished]);

  const receipt = telegramChat(`Здравствуйте! Вопрос по пополнению Lootix ${ref} на ${amount} ₽. Проверьте, пожалуйста, поступление.`);
  return <div className="fund-ticket">
    <div className="ticket-ref"><button onClick={close}><ArrowLeft size={17} />Кошелёк</button>
      <button className="copy-reference" aria-label={`Скопировать ${ref}`} onClick={async () => {
        try { await navigator.clipboard.writeText(ref); notify("Номер заявки скопирован"); }
        catch { notify(`Номер заявки: ${ref}`); }
      }}>{ref}<Copy size={14} /></button></div>
    <div className="ticket-total"><span>{contact ? "Пополнение через менеджера" : "Пополнение через СБП"}</span><strong>{money(amount)}</strong></div>
    {!finished && !review && <>
      <a className="qr-wrap" href={url} target="_blank" rel="noopener noreferrer"><PaymentQr url={url} label={contact ? "QR-код заявки в Telegram" : "QR-код для оплаты через СБП"} /></a>
      <p className="ticket-how">{contact ? <>Наведите камеру телефона и отправьте заявку <ManagerLink message={`Здравствуйте! Пополнение Lootix ${ref} на ${amount} ₽. Пришлите, пожалуйста, QR-код СБП.`} />. Это QR для чата. Банковский QR-код пришлёт менеджер.</> : method === "sbp" ? <>Отсканируйте QR в приложении банка, введите <b>{money(amount)}</b> и проверьте получателя. После перевода нажмите «Я оплатил» и сообщите менеджеру номер заявки.</> : "Наведите камеру телефона на QR-код или откройте ссылку ниже. Выберите банк и подтвердите платёж. Баланс обновится после подтверждения от ЮKassa."}</p>
      <a className={`btn full ${contact ? "telegram-btn" : "primary"}`} href={url} target="_blank" rel="noopener noreferrer">{contact ? <TelegramIcon size={19} /> : <QrCode size={19} />}{contact ? "Открыть Telegram" : "Оплатить через СБП"}<ArrowUpRight size={17} /></a>
    </>}
    {(finished || review) && <div className={`fund-result ${status}`}>
      {review ? <Clock3 size={38} /> : status === "credited" ? <CircleCheck size={38} /> : <XCircle size={38} />}
      <strong>{review ? "Перевод на проверке" : status === "credited" ? "Баланс пополнен" : "Заявка закрыта"}</strong>
      <p>{review ? "Отправьте номер заявки менеджеру в Telegram. После проверки перевода деньги поступят на баланс. Не оплачивайте повторно." : status === "credited" ? "Деньги уже доступны в вашем кошельке." : "Если деньги уже отправлены, обратитесь к менеджеру и укажите номер заявки."}</p>
    </div>}
    {active(request) && <>
      {manual && !review && <button className="btn secondary full" disabled={pending} onClick={async () => {
        const result = await send({ action: "reportTopup", ref });
        if (result) setCancel(false);
      }}><Check size={18} />Я оплатил</button>}
      {review && <a className="btn full telegram-btn" href={receipt} target="_blank" rel="noopener noreferrer"><TelegramIcon size={19} />Отправить номер менеджеру</a>}
      <div className="ticket-actions">
        <button className="text-action" disabled={pending} onClick={() => check()}><RefreshCw size={15} />{checking ? "Проверяем…" : "Проверить статус"}</button>
        {manual && !review && <button disabled={pending} className="text-action cancel-action" onClick={() => setCancel(!cancel)}>Отменить</button>}
      </div>
      {cancel && <div className="cancel-request"><p>Отменить неоплаченную заявку? Если вы уже перевели деньги, не отменяйте её.</p><div><button className="btn secondary" onClick={() => setCancel(false)}>Назад</button><button className="btn cancel-action" disabled={pending} onClick={() => send({ action: "cancelTopup", ref })}>Да, отменить</button></div></div>}
    </>}
    {finished && <button className="btn primary full" onClick={() => back ? show(back) : close()}>{back ? "Вернуться к заказу" : "В кошелёк"}<ChevronRight size={17} /></button>}
    {status === "cancelled" && <a className="manager-inline" href={receipt} target="_blank" rel="noopener noreferrer">Менеджер {manager}</a>}
    <small className="ticket-foot">{dateLabel(request.createdAt)} · {fundingLabels[status]}</small>
  </div>;
}

export function WalletForm({ back }: { back?: Checkout }) {
  const { data, products, send, pending, show } = useMarket();
  const { me, operations, topups, topupMethod } = data;
  const query = useSearchParams();
  const [tab, setTab] = useState<"fund" | "history">("fund");
  const [current, setCurrent] = useState<string | undefined>(query.get("wallet") || undefined);
  const total = back ? (products.find((p) => p.id === back.product)?.price ?? 0) * back.quantity : 0;
  const [sum, setSum] = useState(back ? String(Math.max(10, Math.min(50000, total - me.balance))) : "500");
  const request = topups.find((t) => t.ref === current);
  const waiting = topups.filter(active);
  const valid = /^\d+$/.test(sum) && Number(sum) >= 10 && Number(sum) <= 50000;
  const ticket = (item: Topup) => <button key={item.ref} className="topup-line" onClick={() => setCurrent(item.ref)}>
    <span className="money-icon"><QrCode size={18} /></span>
    <span><strong>{item.ref}</strong><small>{fundingLabels[item.status]} · {dateLabel(item.createdAt)}</small></span>
    <b>{money(item.amount)}</b><ChevronRight size={16} /></button>;
  if (request) return <FundingTicket key={request.ref} request={request} back={back} close={() => setCurrent(undefined)} />;
  return <div className="wallet-content">
    <div className="wallet-card"><span><Wallet size={19} />Доступный баланс</span><strong>{money(me.balance)}</strong><Zap strokeWidth={1} /></div>
    <ReserveWallet />
    <div className="wallet-tabs"><button aria-pressed={tab === "fund"} onClick={() => setTab("fund")}><QrCode size={17} />Пополнить</button>
      <button aria-pressed={tab === "history"} onClick={() => setTab("history")}><History size={17} />История</button></div>
    {tab === "fund" ? <>
      <form className="dialog-form" onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || pending) return;
        const created = await send({ action: "startTopup", amount: Number(sum) });
        if (created?.topupRef) setCurrent(created.topupRef);
      }}>
        <label>Сумма пополнения, ₽<input type="number" inputMode="numeric" min="10" max="50000" step="1" required value={sum} onChange={(e) => setSum(e.target.value)} className="field" placeholder="От 10 до 50 000" /></label>
        <div className="amounts">{[100, 500, 1000, 3000].map((n) => <button key={n} type="button" aria-pressed={Number(sum) === n} onClick={() => setSum(String(n))}>{money(n)}</button>)}</div>
        <div className="fund-method"><span className="wallet-symbol"><QrCode size={22} /></span>
          <div><strong>{topupMethod === "telegram" ? "QR-заявка менеджеру" : "Система быстрых платежей"}</strong>
            <p>{topupMethod === "yookassa" ? "Автоматическое зачисление через ЮKassa" : topupMethod === "sbp" ? "Перевод по QR с проверкой менеджером" : <>Банковский QR пришлёт <ManagerLink /> в Telegram</>}</p></div>
        </div>
        <p className="form-caption">{!valid && sum ? "Введите целую сумму от 10 до 50 000 ₽." : "От 10 до 50 000 ₽. Деньги зачислим после подтверждения платежа."} {!me.verified && <>Гостевой кошелёк доступен только в этом браузере. <button className="wallet-register" type="button" onClick={() => show({ type: "register" })}>Сохранить профиль</button></>}</p>
        <button className="btn primary full lg" disabled={pending || !valid} type="submit"><QrCode size={19} />{pending ? "Создаём заявку…" : "Получить QR-код"}</button>
        {back && <button type="button" className="text-action" onClick={() => show(back)}>Вернуться к заказу</button>}
      </form>
      {!!waiting.length && <><h3 className="dialog-section">Активные заявки</h3>{waiting.map(ticket)}</>}
    </> : <div className="wallet-history">
      {topups.filter((t) => t.status !== "credited").map(ticket)}
      {operations.map((entry) => {
        const order = entry.orderId ? data.orders.find((o) => o.id === entry.orderId) : null;
        const label = entry.type === "hold" && order?.status === "complete" ? entry.label.replace("Резерв", "Покупка") : entry.label;
        return <div key={entry.id} className="transaction">
        <span className={`money-icon ${entry.amount > 0 ? "in" : ""}`}>{entry.type === "cashback" ? <Gift size={18} /> : entry.amount < 0 ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}</span>
        <div>{order ? <button className="wallet-order-link" onClick={() => show({ type: "order", orderId: order.id })}>{label}<ChevronRight size={14} /></button> : <span>{label}</span>}<small>{dateLabel(entry.createdAt)}</small></div>
        <b className={entry.amount > 0 ? "positive" : ""}>{entry.amount > 0 && "+"}{money(entry.amount)}</b>
      </div>; })}
      {!topups.some((t) => t.status !== "credited") && !operations.length && <div className="wallet-empty"><History size={29} /><strong>Движений по кошельку пока нет</strong><p>Резервы по сделкам через Telegram учитываются отдельно.</p></div>}
    </div>}
  </div>;
}
