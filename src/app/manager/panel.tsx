"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, LockKeyhole, LogOut, RefreshCw } from "lucide-react";
import { Cover } from "@/components/shared";
import { categoryName } from "@/lib/catalog";
import { dateLabel, money, orderNumber, type Purchase, type Topup, type TopupMethod } from "@/lib/types";
import { ReserveDesk, type ReserveRow } from "./reserves";
import { BankSettings, FundRequests, IdentitySettings } from "./tools";

type RequestRow = Pick<Purchase, "id" | "product" | "category" | "title" | "quantity" | "total" | "createdAt" | "art" | "payment" | "mode" | "placeId">;
export interface ManagementData {
  requests: RequestRow[];
  reserves: ReserveRow[];
  funds: Omit<Topup, "url">[];
  funding: { method: TopupMethod; url: string };
  assigned: boolean;
  locked: boolean;
  auth: { email: string | null; phone: string | null };
  profile?: { name: string; phone: string | null; email: string | null };
}
interface Command { action: string; [key: string]: string | number | null }
export interface ToolProps {
  data: ManagementData;
  busy: boolean;
  execute: (request: Command, notice?: string) => Promise<boolean>;
}
const tabs = { requests: "Оплаты", reserves: "Резервы", disputes: "Споры", funds: "Пополнения", bank: "QR СБП", auth: "Вход и DEV" } as const;
type Tab = keyof typeof tabs;

export function ManagerConsole({ configured }: { configured: boolean }) {
  const secret = useRef("");
  const [data, setData] = useState<ManagementData | null>(null);
  const [tab, setTab] = useState<Tab>("requests");
  const [notice, setNotice] = useState("");
  const totals = { requests: data?.requests.length || 0, funds: data?.funds.length || 0, reserves: data?.reserves.length || 0, disputes: data?.reserves.filter((r) => r.disputeId).length || 0 };
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function exit() {
    secret.current = ""; setData(null); setTab("requests"); setError(""); setNotice("");
  }
  async function execute(command: Command, success?: string) {
    if (busy) return false;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/manager", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...command, password: secret.current }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401 || response.status === 503) exit();
        setError(result.error || "Не удалось выполнить операцию."); return false;
      }
      setData(result);
      if (success) setNotice(success);
      return true;
    } catch { setError("Нет соединения с сервером. Обновите список заявок."); return false; }
    finally { setBusy(false); }
  }
  return <main className="manage-wrap wrap">
    <div className="manage-nav"><Link href="/" className="brand"><Image src="/brand.svg" alt="" width={40} height={43} unoptimized />Lootix</Link><Link className="text-action" href="/"><ArrowLeft size={17} />К магазину</Link></div>
    {!data ? <section className="manage-auth">
      <span className="empty-icon"><LockKeyhole size={30} /></span><h1>Кабинет менеджера</h1>
      {configured ? <form className="dialog-form" onSubmit={(e) => {
        e.preventDefault(); secret.current = String(new FormData(e.currentTarget).get("password")); void execute({ action: "list" });
      }}><label>Пароль менеджера<input className="field" required name="password" type="password" autoComplete="current-password" maxLength={1024} /></label>
        <button className="btn primary" disabled={busy}>Открыть кабинет<ChevronRight size={17} /></button>
      </form> : <p className="muted">Доступ закрыт. Задайте переменную LOOTIX_MANAGER_PASSWORD в настройках сервера и перезапустите сайт, чтобы управлять оплатой, проверить доставку кодов и привязать профиль создателя.</p>}
      {error && <p role="alert" className="validation">{error}</p>}
    </section> : <>
      <div className="page-heading"><h1>Кабинет менеджера</h1>
        <div className="page-buttons"><button className="btn secondary" disabled={busy} onClick={() => execute({ action: "list" }, "Данные обновлены")}><RefreshCw size={17} />Обновить</button><button disabled={busy} className="btn secondary" onClick={exit}><LogOut size={17} />Выйти</button></div>
      </div>
      <div className="pill-list manage-tabs">{(Object.keys(tabs) as Tab[]).map((key) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => { setTab(key); setNotice(""); setError(""); }}>{tabs[key]}{key !== "bank" && key !== "auth" && ` · ${totals[key]}`}</button>)}</div>
      {notice && <p role="status" className="positive">{notice}</p>}
      {error && <p role="alert" className="validation">{error}</p>}
      {tab === "requests" && <OrderRequests data={data} execute={execute} busy={busy} />}
      {(tab === "reserves" || tab === "disputes") && <ReserveDesk key={tab} data={data} busy={busy} execute={execute} disputesOnly={tab === "disputes"} />}
      {tab === "funds" && <FundRequests data={data} execute={execute} busy={busy} />}
      {tab === "bank" && <BankSettings key={data.funding.url} data={data} execute={execute} busy={busy} />}
      {tab === "auth" && <IdentitySettings data={data} execute={execute} busy={busy} />}
    </>}
  </main>;
}

function OrderRequests({ data, busy, execute }: ToolProps) {
  const [selected, setSelected] = useState<number>();
  const [search, setSearch] = useState("");
  const filtered = data.requests.filter((row) => `${orderNumber(row.id)} ${categoryName(row.category)} ${row.title}`.toLowerCase().includes(search.trim().toLowerCase()));
  const active = data.requests.find((row) => row.id === selected);

  return <div className="manage-grid">
    <div className="manage-list">
      <input className="field" type="search" placeholder="Номер заказа или название" aria-label="Найти заявку" value={search} onChange={(e) => setSearch(e.target.value)} />
      {filtered.map((row) => <button key={row.id} disabled={busy} className="manage-item" aria-pressed={selected === row.id} onClick={() => setSelected(row.id)}>
        <Cover item={row} /><span className="row-meta"><span>{orderNumber(row.id)} · {dateLabel(row.createdAt)}</span><strong>{row.title}</strong><span>{row.quantity} шт. · {categoryName(row.category)}</span><span className={row.payment === "wallet" ? "positive" : ""}>{row.payment === "wallet" ? "Оплачено из кошелька" : "Ожидает оплаты"}</span></span><b>{money(row.total)}</b>
      </button>)}
      {!filtered.length && <p className="muted">{data.requests.length ? "Нет заявок по этому запросу" : "Нет новых заказов"}</p>}
    </div>
    {active ? <form key={active.id} className="dialog-form manage-details" onSubmit={async (e) => {
      e.preventDefault(); 
      const transaction = String(new FormData(e.currentTarget).get("transaction"));
      if (await execute({ action: "fund", order: active.id, transaction }, `Оплата ${orderNumber(active.id)} в резерве. Обе стороны уведомлены.`)) setSelected(undefined);
    }}><h2>Заказ {orderNumber(active.id)}</h2><strong>{categoryName(active.category)} · {active.title} × {active.quantity}</strong><h2>{money(active.total)}</h2>
      {active.mode && <p>Режим: {active.mode}</p>}
      <p className="muted">Сверьте поступление по выписке. Сумма перейдёт в резерв, а покупателю откроются данные товара. Выплата продавцу произойдёт только после подтверждений обоих участников.</p>
      <label>Номер банковской операции<input className="field" name="transaction" minLength={5} maxLength={128} placeholder="Из выписки банка" required /></label>
      <label className="check"><input required type="checkbox" />Я проверил поступление оплаты</label>
      <button disabled={busy} className="btn primary"><Check size={16} />Подтвердить оплату и заморозить</button>
      <button type="button" disabled={busy} className="text-action cancel-action" onClick={() => {
        if (confirm(`Отменить заказ ${orderNumber(active.id)}? Товар вернётся в продажу.`)) void execute({ action: "cancelled", order: active.id }, "Заказ отменён.");
      }}>Отменить заявку</button>
    </form> : <section className="manage-details muted">Выберите заявку Telegram, чтобы проверить поступление и зарезервировать оплату.</section>}
  </div>;
}
