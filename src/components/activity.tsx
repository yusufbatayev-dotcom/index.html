import { useState } from "react";
import { AlertTriangle, ChevronRight, CircleCheck, Clock3, LockKeyhole, RotateCcw, Package, Pencil, Plus, Store, Trash2, XCircle } from "lucide-react";
import { currencyLabel } from "@/lib/currencies";
import { categoryName } from "@/lib/catalog";
import { dateLabel, money, needsConfirmation, orderNumber, orderStates, type ListingState } from "@/lib/types";
import { ReserveSummary } from "./escrow";
import { MarketLink, useMarket } from "./market-context";
import { Cover, Crumbs, Empty } from "./shared";

export function MyOrders() {
  const { data: { orders, me }, show, value } = useMarket();
  const sales = value === "sales";
  const alerts = orders.filter((item) => needsConfirmation(item, me.id));
  const toBuy = alerts.filter((o) => o.buyer === me.id).length;
  const toSell = alerts.length - toBuy;
  const items = orders.filter((o) => sales ? o.seller === me.id : o.buyer === me.id)
    .sort((a,b) => Number(needsConfirmation(b, me.id)) - Number(needsConfirmation(a, me.id)));
  return <>
    <Crumbs><span>Заказы</span></Crumbs>
    <div className="page-heading"><h1>Заказы</h1><MarketLink className="btn secondary" to="listings"><Store size={17} />Мои объявления</MarketLink></div>
    <div className="pill-list tabs">
      <MarketLink to="orders" className={!sales ? "active" : ""}>Покупки{toBuy > 0 && <span className="tab-alert">{toBuy}</span>}</MarketLink>
      <MarketLink to="orders" value="sales" className={sales ? "active" : ""}>Продажи{toSell > 0 && <span className="tab-alert">{toSell}</span>}</MarketLink>
    </div>
    <ReserveSummary sales={sales} />
    {!items.length ? <Empty title={sales ? "Продаж пока нет" : "Покупок пока нет"} icon={Package} text={sales ? "Разместите объявление, чтобы другие пользователи смогли купить ваш товар." : "Здесь появятся ваши покупки, данные для получения товаров и кнопки подтверждения."}>
      {sales ? <button className="btn primary" onClick={() => show({ type: "sell" })}>Продать товар</button> : <MarketLink className="btn primary" to="home">Перейти к покупкам</MarketLink>}
    </Empty> : <div className="order-list">{items.map((item) => <button key={item.id} className="history-row" onClick={() => show({ type: "order", orderId: item.id })}>
      <Cover item={item} />
      <span className="row-meta"><span>{orderNumber(item.id)} · {categoryName(item.category)}{item.mode && ` · ${item.mode}`}</span><strong>{item.title}</strong><span>{dateLabel(item.createdAt)} · {currencyLabel(item) || `${item.quantity} шт.`} · {item.payment === "telegram" ? "Telegram" : "Кошелёк"}</span></span>
      <span className={`row-status ${item.status === "complete" ? "successful" : item.status}`}>{item.status === "complete" ? <CircleCheck size={16} /> : item.status === "disputed" ? <AlertTriangle size={16} /> : item.status === "held" ? <LockKeyhole size={15} /> : item.status === "refunded" ? <RotateCcw size={16} /> : item.status !== "cancelled" ? <Clock3 size={16} /> : <XCircle size={16} />}{item.status === "held" ? needsConfirmation(item, me.id) ? "В резерве · подтвердить" : sales ? "Ждём покупателя" : "Ждём продавца" : orderStates[item.status]}</span>
      <b>{(sales && item.status === "complete") || (!sales && item.status === "refunded") ? "+" : ""}{money(item.total)}</b><ChevronRight className="history-next" size={18} />
    </button>)}</div>}
  </>;
}

const states: Record<ListingState, string> = { active: "В продаже", sold: "Продано", hidden: "Скрыто", reserved: "В сделке", returned: "Возврат" };
export function MyListings() {
  const { data: { listings, me, orders }, show, send, pending, notify } = useMarket();
  const [confirmRemove, setRemove] = useState("");
  const [tab, setTab] = useState<ListingState | "all">("all");
  const own = listings.filter((listing) => listing.seller === me.id);
  const items = tab === "all" ? own : own.filter((item) => item.state === tab);
  return <>
    <Crumbs><span>Мои объявления</span></Crumbs>
    <div className="page-heading"><h1>Мои объявления</h1><button className="btn primary" onClick={() => show({ type: "sell" })}><Plus size={18} />Создать объявление</button></div>
    <div className="pill-list tabs">{(["all", "active", "reserved", "hidden", "sold", "returned"] as const).map((key) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{key === "all" ? "Все" : states[key]}</button>)}</div>
    {!items.length ? <Empty title={own.length ? "Нет объявлений в этом разделе" : "Вы ещё ничего не продаёте"} icon={Store} text={own.length ? "Откройте другую вкладку или добавьте новый товар." : "Выберите категорию, укажите цену и добавьте цифровой товар для автоматической выдачи."}>
      <button className="btn primary" onClick={() => show({ type: "sell" })}>Продать товар</button>
    </Empty> : <div className="order-list">{items.map((item) => {
      const trade = !["active", "hidden"].includes(item.state) ? orders.find(o => o.product === item.id && o.seller === me.id && o.status !== "cancelled") : undefined;
      const status = item.state === "reserved" && trade ? orderStates[trade.status] : states[item.state];
      return <article key={item.id} className="history-row seller-row">
      <MarketLink className="offer-preview" to="offer" value={item.id}>
        <Cover item={item} /><span className="row-meta"><span>{categoryName(item.category)}{item.mode && ` · ${item.mode}`} · {item.kind}</span><strong>{item.title}</strong><span>{dateLabel(item.createdAt)}{currencyLabel(item) ? ` · ${currencyLabel(item)}` : ""}</span></span>
      </MarketLink>
      <span className={`row-status ${item.state === "active" ? "successful" : trade?.status || ""}`}>{status}</span>
      <b>{money(item.price)}</b>
      {trade ? <button className="btn secondary order-from-listing" onClick={() => show({ type: "order", orderId: trade.id })}>Открыть заказ</button> : item.state === "sold" || item.state === "reserved" || item.state === "returned" ? <MarketLink className="btn secondary" to="orders" value="sales">Мои продажи</MarketLink> : <div className="listing-actions"><button className="btn secondary" disabled={pending} onClick={async () => {
        const publish = item.state === "hidden";
        if (await send({ action: "publish", product: item.id, publish })) notify(publish ? "Товар снова в продаже" : "Объявление скрыто");
      }}>{item.state === "active" ? "Снять с продажи" : "Опубликовать"}</button>
        <button type="button" className="edit-post" disabled={pending} onClick={() => show({ type: "sell", edit: item })} aria-label="Изменить объявление" title="Изменить объявление"><Pencil size={18} /></button>
        <button type="button" className="delete-post" title="Удалить объявление" aria-label="Удалить объявление" onClick={() => setRemove(item.id)}><Trash2 size={18} /></button>
      </div>}
      {confirmRemove === item.id && <div className="remove-confirm"><span>Удалить объявление навсегда?</span><button type="button" disabled={pending} onClick={() => setRemove("")}>Отмена</button><button className="cancel-action" disabled={pending} onClick={async () => {
        if (await send({ action: "deleteListing", product: item.id })) { setRemove(""); notify("Объявление удалено"); }
      }}>Удалить</button></div>}
    </article>; })}</div>}
  </>;
}
