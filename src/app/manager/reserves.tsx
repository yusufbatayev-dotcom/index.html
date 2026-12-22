import { useState } from "react";
import { AlertTriangle, Check, CircleDashed, LockKeyhole, RotateCcw, ShieldCheck } from "lucide-react";
import { categoryName } from "@/lib/catalog";
import { dateLabel, money, orderNumber, type Purchase } from "@/lib/types";
import type { ToolProps } from "./panel";

export type ReserveRow = Pick<Purchase, "id" | "title" | "category" | "mode" | "payment" | "total" | "status"> & {
  buyer: string;
  seller: string;
  fundedAt: number;
  buyerConfirmedAt: number | null;
  sellerConfirmedAt: number | null;
  disputeId: number | null;
  openedBy: "buyer" | "seller" | null;
  openedAt: number | null;
  reason: string | null;
};

export function ReserveDesk({ data, busy, execute, disputesOnly }: ToolProps & { disputesOnly: boolean }) {
  const [query, setQuery] = useState("");
  const [selection, select] = useState<number>();
  const records = data.reserves.filter((r) => (!disputesOnly || r.disputeId) &&
    `${orderNumber(r.id)} ${r.title} ${r.buyer} ${r.seller}`.toLowerCase().includes(query.trim().toLowerCase()));
  const active = records.find((r) => r.id === selection);
  const amount = records.reduce((sum, r) => sum + r.total, 0);
  return <div className="manage-grid escrow-desk">
    <section className="manage-list">
      <div className="desk-total"><LockKeyhole size={20} />{disputesOnly ? "В спорах" : "В резерве"}<strong>{money(amount)}</strong></div>
      <input type="search" className="field" placeholder="Заказ, товар или участник" aria-label="Поиск по сделкам" onChange={(e) => setQuery(e.target.value)} />
      {records.map((r) => <button key={r.id} className="manage-item" aria-pressed={r.id === selection} disabled={busy} onClick={() => select(r.id)}>
        {r.disputeId ? <AlertTriangle size={20} className="case-alert" /> : <ShieldCheck size={21} className="reserve-color" />}
        <span className="row-meta"><span>{orderNumber(r.id)} · {dateLabel(r.fundedAt)}</span><strong>{r.title}</strong><span>{r.disputeId ? "Открыт спор" : `Подтверждений: ${Number(!!r.sellerConfirmedAt) + Number(!!r.buyerConfirmedAt)} из 2`}</span></span>
        <b>{money(r.total)}</b>
      </button>)}
      {!records.length && <p className="muted">{query ? "Ничего не найдено." : disputesOnly ? "Открытых споров нет." : "Сейчас нет активных резервов."}</p>}
    </section>
    {active ? <section className="manage-details dialog-form" key={`${active.id}-${active.disputeId}`}>
      <div><h2>Заказ {orderNumber(active.id)}</h2><p className="muted">{categoryName(active.category)}{active.mode ? ` · ${active.mode}` : ""} · {active.payment === "wallet" ? "Кошелёк" : "Telegram"}</p></div>
      <strong>{active.title} · {money(active.total)}</strong>
      <div className="manager-parties">{(["seller", "buyer"] as const).map((role) => {
        const confirmed = role === "seller" ? active.sellerConfirmedAt : active.buyerConfirmedAt;
        return <div key={role}>{confirmed ? <Check size={18} className="positive" /> : <CircleDashed size={18} />}
          <span>{role === "seller" ? "Продавец" : "Покупатель"}: <b>{active[role]}</b><small>{confirmed ? `Подтверждено ${dateLabel(confirmed)}` : "Нет подтверждения"}</small></span>
        </div>;
      })}</div>
      {active.disputeId ? <>
        <div className="case-reason"><strong>Спор: {active.openedBy === "seller" ? "продавец" : "покупатель"}</strong><p>{active.reason}</p>{active.openedAt && <small>{dateLabel(active.openedAt)}</small>}</div>
        <form className="dialog-form" onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const decision = String(fields.get("decision"));
          const refund = decision === "refund";
          const response = String(fields.get("response")).trim();
          if (!active.disputeId || response.length < 5 || !confirm(refund ? `Вернуть ${money(active.total)} на баланс покупателя? Выплаты продавцу не будет.` : "Возобновить сделку? Обе стороны должны будут подтвердить её снова.")) return;
          const ok = await execute({ action: "resolveDispute", order: active.id, dispute: active.disputeId, decision, response },
            refund ? "Сумма возвращена на кошелёк покупателя." : "Сделка возобновлена. Прежние подтверждения сброшены.");
          if (ok) select(undefined);
        }}>
          <label>Решение<select className="field" name="decision" required defaultValue=""><option value="" disabled>Выберите решение</option><option value="resume">Возобновить сделку</option><option value="refund">Вернуть деньги покупателю</option></select></label>
          <label>Пояснение для обеих сторон<textarea className="field" rows={3} name="response" required minLength={5} maxLength={1000} placeholder="Что проверили и почему приняли это решение" /></label>
          <p className="form-caption">При возврате деньги поступят на кошелёк Lootix, а объявление закроется. При возобновлении сумма останется в резерве до двух новых подтверждений.</p>
          <button type="submit" className="btn primary" disabled={busy}><RotateCcw size={16} />Применить решение</button>
        </form>
      </> : <p className="muted">Деньги остаются в резерве до двух подтверждений. Менеджер не может подтвердить сделку вместо участников.</p>}
    </section> : <section className="manage-details muted">{disputesOnly ? "Выберите спор для рассмотрения. До решения деньги остаются в резерве." : "Здесь показаны оплаченные заказы, по которым деньги ещё не поступили продавцу."}</section>}
  </div>;
}
