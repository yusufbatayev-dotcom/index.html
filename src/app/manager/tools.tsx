import Link from "next/link";
import { CreatorBadge } from "@/components/creator-badge";
import { useState } from "react";
import { Check, BadgeCheck, ImageUp, Mail, QrCode, Smartphone } from "lucide-react";
import { PaymentQr } from "@/components/wallet";
import { dateLabel, fundingLabels, money } from "@/lib/types";
import type { ToolProps } from "./panel";

export function FundRequests({ data, busy, execute }: ToolProps) {
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const active = data.funds.find((t) => t.ref === selected);
  const rows = data.funds.filter((row) => `${row.ref} ${row.amount}`.includes(query.trim().toUpperCase()));
  return <div className="manage-grid">
    <div className="manage-list">
      <input className="field" type="search" placeholder="Номер пополнения или сумма" aria-label="Найти пополнение" value={query} onChange={(e) => setQuery(e.target.value)} />
      {rows.map((row) => <button className="manage-item" key={row.ref} aria-pressed={row.ref === selected} disabled={busy} onClick={() => setSelected(row.ref)}>
        <span className="wallet-symbol"><QrCode size={17} /></span>
        <span className="row-meta"><span>{row.method === "sbp" ? "СБП" : "Telegram"} · {dateLabel(row.createdAt)}</span><strong>{row.ref}</strong><span className={row.status === "review" ? "positive" : ""}>{fundingLabels[row.status]}</span></span>
        <b>{money(row.amount)}</b>
      </button>)}
      {!rows.length && <p className="muted">Нет пополнений для проверки.</p>}
    </div>
    {active ? <form key={active.ref} className="manage-details dialog-form" onSubmit={async (e) => {
      e.preventDefault(); const transaction = String(new FormData(e.currentTarget).get("transaction"));
      if (await execute({ action: "credit", ref: active.ref, transaction }, `${money(active.amount)} зачислено по заявке ${active.ref}.`)) setSelected("");
    }}>
      <h2>{active.ref}</h2><h1>{money(active.amount)}</h1>
      <p className="muted">Сверьте фактическое поступление, сумму и номер заявки из переписки. Скриншот или нажатие «Я оплатил» не подтверждают перевод.</p>
      <label>Номер банковской операции<input className="field" name="transaction" placeholder="Из вашей выписки" minLength={5} maxLength={128} required /></label>
      <label className="check"><input required type="checkbox" />Деньги поступили на мой счёт</label>
      <button className="btn primary full" disabled={busy}><Check size={17} />Зачислить {money(active.amount)}</button>
      <button type="button" className="text-action cancel-action" disabled={busy} onClick={() => {
        if (confirm(`Закрыть заявку ${active.ref} без зачисления?`)) void execute({ action: "decline", ref: active.ref }, "Заявка закрыта.");
      }}>Отклонить заявку</button>
    </form> : <div className="manage-details muted">Здесь проверяются только переводы через менеджера и постоянный QR СБП. ЮKassa подтверждает платежи автоматически.</div>}
  </div>;
}

export function BankSettings({ data, busy, execute }: ToolProps) {
  const [url, setUrl] = useState(data.funding.url);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const auto = data.funding.method === "yookassa";
  async function decode(file: File) {
    setError(""); setScanning(true);
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error("Файл больше 8 МБ. Выберите картинку поменьше.");
      const { default: jsQR } = await import("jsqr");
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const zoom = Math.min(1, 1600 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * zoom)); canvas.height = Math.max(1, Math.round(image.height * zoom));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
      const raw = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(raw.data, canvas.width, canvas.height);
      if (!code?.data || !/^https:\/\/qr\.nspk\.ru\//i.test(code.data) || code.data.length > 1024) throw new Error("Не нашли ссылку СБП. Выберите фото с чётким постоянным QR-кодом банка или вставьте ссылку.");
      setUrl(code.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось считать QR-код."); }
    finally { setScanning(false); }
  }
  return <div className="manage-grid">
    <form className="manage-details dialog-form" onSubmit={(e) => {
      e.preventDefault(); setError("");
      if (url.trim()) void execute({ action: "setSbp", url }, "Постоянный QR СБП сохранён.");
    }}>
      <h2>QR-код для пополнений</h2>
      <p className="muted">Используйте постоянный QR-код СБП из банка без фиксированной суммы. Покупатель введёт сумму в банковском приложении. Переводы нужно сверять в разделе «Пополнения».</p>
      <label className="upload-qr"><ImageUp size={23} />{scanning ? "Читаем QR-код…" : "Выбрать изображение QR-кода"}<input type="file" disabled={scanning} accept="image/png,image/jpeg,image/webp" onChange={(e) => {
        const file = e.target.files?.[0]; e.target.value = ""; if (file) void decode(file);
      }} /></label>
      {error && <p role="alert" className="validation">{error}</p>}
      <label>Ссылка из QR-кода банка<textarea className="field" required maxLength={1024} rows={3} placeholder="https://qr.nspk.ru/…" value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }} /></label>
      <label className="check"><input required type="checkbox" />Я проверил ссылку и получателя платежа</label>
      <button disabled={busy || scanning || !url.trim()} className="btn primary">Сохранить QR-код</button>
      {data.funding.url && <button type="button" className="text-action cancel-action" disabled={busy} onClick={() => {
        if (confirm("Убрать постоянный QR для новых заявок?")) void execute({ action: "setSbp", url: "" }, "Постоянный QR удалён.");
      }}>Убрать QR-код</button>}
    </form>
    <div className="manage-details bank-preview">
      <h3>{auto ? "Подключена ЮKassa" : data.funding.url ? "Подключён QR СБП" : "Заявки через Telegram"}</h3>
      {/^(https:\/\/qr\.nspk\.ru\/)/i.test(url.trim()) && <PaymentQr url={url.trim()} label="Предпросмотр QR СБП" />}
      <p className="muted">{auto ? "Платёжная ссылка с точной суммой создаётся для каждой заявки. Постоянный QR не используется." : "Пока постоянный банковский код не задан, QR открывает подготовленное сообщение в Telegram. Пришлите покупателю свой код и дождитесь перевода."}</p>
      <p className="form-caption">Изображение обрабатывается в браузере. На сервер сохраняется только ссылка. Изменения действуют для новых заявок.</p>
    </div>
  </div>;
}

export function IdentitySettings({ data, busy, execute }: ToolProps) {
  const { profile, locked, assigned, auth } = data;
  return <div className="manage-grid">
    <section className="manage-list delivery-settings">
      <h2>Автоматические коды</h2>
      <p className="muted">Код отправляется сразу после запроса. Он действует 5 минут и не показывается в кабинете.</p>
      <div className="transport-row"><Mail size={20} /><strong>Письма</strong><span className={auth.email ? "positive" : ""}>{auth.email || "Не настроено"}</span></div>
      <details open={!auth.email}><summary>Настройка почты</summary>
        <p>Для <a href="https://resend.com/domains" target="_blank" rel="noopener noreferrer">Resend</a> подтвердите домен и задайте <code>RESEND_API_KEY</code>, <code>LOOTIX_FROM_EMAIL</code> на сервере.</p>
        <p>Для SMTP укажите <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code> и адрес отправителя <code>LOOTIX_FROM_EMAIL</code>. Нужен TLS.</p>
      </details>
      <div className="transport-row"><Smartphone size={20} /><strong>SMS</strong><span className={auth.phone ? "positive" : ""}>{auth.phone || "Не настроено"}</span></div>
      <details open={!auth.phone}><summary>Настройка SMS</summary>
        <p>Для <a href="https://sms.ru/" target="_blank" rel="noopener noreferrer">SMS.RU</a> задайте <code>SMSRU_API_ID</code> и проверьте баланс сервиса. Имя отправителя <code>SMSRU_SENDER</code> необязательно.</p>
        <p>Для Twilio укажите <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code> и <code>TWILIO_FROM_NUMBER</code> или <code>TWILIO_MESSAGING_SERVICE_SID</code>.</p>
      </details>
      <p className="form-caption">Задавайте ключи только в переменных окружения сервера. После перезапуска сайта нажмите «Обновить». Здесь показано наличие настроек, а не факт доставки.</p>
    </section>
    <section className="manage-details dialog-form">
      <h2>Создатель<CreatorBadge /></h2>
      <p className="muted">Публичный ник «Создатель», галочка и DEV закреплены за одним профилем. Почта и номер не видны посетителям.</p>
      {profile && <><strong>{profile.name}</strong><p>{profile.email || profile.phone}</p></>}
      {assigned ? <p className="positive">Это ваш профиль создателя.</p> : locked ? <p className="muted">Контакт владельца задан на сервере. Войдите на сайт по коду с этого контакта.</p> : profile ?
        <button disabled={busy} className="btn primary" onClick={() => { if (confirm("Привязать профиль «Создатель» к вашему аккаунту? У предыдущего владельца метка исчезнет.")) void execute({ action: "setOwner" }, "Профиль «Создатель» привязан к вашему аккаунту."); }}><BadgeCheck size={19} />Привязать мой аккаунт</button> : <p className="muted">Войдите на сайт по коду в этом же браузере и нажмите «Обновить». Для автоматической привязки задайте LOOTIX_OWNER_EMAIL или LOOTIX_OWNER_PHONE на сервере.</p>}
      <Link href="/?view=creator" className="btn secondary">Открыть профиль на сайте</Link>
    </section>
  </div>;
}
