import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, CheckCheck, ChevronRight, MessageCircleMore, Package, Send } from "lucide-react";
import { categoryName, support } from "@/lib/catalog";
import { manager } from "@/lib/telegram";
import { answerSupport, askedOrderId } from "@/lib/support";
import { dateLabel, money, orderNumber, type ChatMessage, type SupportContext } from "@/lib/types";
import { MarketLink, useMarket } from "./market-context";
import { ManagerLink, ManagerRow, TelegramIcon } from "./contact";
import { PeerOrderShortcut } from "./escrow";
import { CreatorBadge } from "./creator-badge";
import { Avatar, Cover, Crumbs } from "./shared";

function AnswerText({ text }: { text: string }) {
  const parts = text.split(manager);
  return <p>{parts.map((part, i) => <span key={i}>{i > 0 && <ManagerLink />}{part}</span>)}</p>;
}

function AnswerButtons({ context }: { context: SupportContext }) {
  const { show, data, products } = useMarket();
  const { action, orderId, category } = context;
  const order = orderId && data.orders.find((o) => o.id === orderId && (o.buyer === data.me.id || o.seller === data.me.id));
  const selected = context.offers?.map((id) => products.find((item) => item.id === id)).filter((item) => !!item) ?? [];
  if (!action && !order && !category && !selected.length) return null;
  return <div className="answer-buttons">
    {selected.map((item) => <MarketLink className="answer-offer" to="offer" value={item.id} key={item.id}>
      <Cover item={item} /><span>{item.title}</span><b>{money(item.price)}</b><ChevronRight size={16} />
    </MarketLink>)}
    {category && <MarketLink className="answer-link" to="category" value={category}>Все товары {categoryName(category)}<ChevronRight size={15} /></MarketLink>}
    {order && <button className="answer-link" onClick={() => show({ type: "order", orderId: order.id })}><Package size={16} />Открыть заказ {orderNumber(order.id)}<ChevronRight size={15} /></button>}
    {action === "manager" && <ManagerLink className="answer-link direct" message={order ? `Здравствуйте! У меня вопрос по заказу ${orderNumber(order.id)} на Lootix.` : undefined}>
      <TelegramIcon size={17} />Написать менеджеру<ArrowUpRight size={16} />
    </ManagerLink>}
    {action === "escrow" && <button className="answer-link" onClick={() => show({ type: "escrow" })}>Как работает эскроу<ChevronRight size={15} /></button>}
    {action === "home" && <MarketLink className="answer-link" to="home">На главную<ChevronRight size={15} /></MarketLink>}
    {action === "catalog" && <MarketLink className="answer-link" to="browse">Открыть каталог<ChevronRight size={15} /></MarketLink>}
    {action === "orders" && !order && <MarketLink className="answer-link" to="orders">Мои заказы<ChevronRight size={15} /></MarketLink>}
    {action === "favorites" && <MarketLink className="answer-link" to="favorites">Моё избранное<ChevronRight size={15} /></MarketLink>}
    {(action === "wallet" || action === "profile" || action === "sell") && <button className="answer-link" onClick={() => show(action === "sell" ? { type: "sell", category } : { type: action })}>
      {{ wallet: "Открыть кошелёк", profile: "Мой профиль", sell: "Продать товар", bonus: "Условия кэшбэка" }[action]}<ChevronRight size={15} />
    </button>}
  </div>;
}

const topics = ["Как работает эскроу?", "Где мой заказ?", "Пополнение по QR", "Открыть спор", "Режимы Roblox"];
export function Chats() {
  const { data: { messages, me }, people, value } = useMarket();
  const threads = [...new Set([...messages].reverse().map((m) => m.sender === me.id ? m.recipient : m.sender))].filter((id) => people.has(id));
  const explicit = !!value && people.has(value) && me.id !== value;
  if (!threads.includes(support.id)) threads.push(support.id);
  if (explicit && !threads.includes(value)) threads.unshift(value);
  const peerId = explicit ? value : threads[0];
  return <>
    <Crumbs><span>Чаты</span></Crumbs>
    <div className={`chat-layout ${explicit ? "with-peer" : ""}`}>
      <aside className="chat-side">
        <h1>Чаты</h1>
        <div className="chat-list">{threads.map((id) => {
          const person = people.get(id)!;
          const thread = messages.filter((m) => m.sender === id || m.recipient === id);
          const recent = thread.at(-1);
          const count = thread.filter((m) => m.recipient === me.id && !m.seen).length;
          return <MarketLink key={id} className={`chat-link ${peerId === id ? "current" : ""}`} to="chats" value={id}>
            <Avatar index={person.avatar} size={45} />
            <span className="chat-name"><strong>{person.name}{person.developer && <CreatorBadge />}</strong><small>{recent?.body || "Новый диалог"}</small></span>
            <span className="chat-aside">{recent && dateLabel(recent.createdAt, true)}{count > 0 && <span>{count}</span>}</span>
          </MarketLink>;
        })}</div>
        <div className="chat-side-contact"><ManagerRow /></div>
      </aside>
      <Conversation key={peerId} peerId={peerId} explicit={explicit} />
    </div>
  </>;
}

function Conversation({ peerId, explicit }: { peerId: string; explicit: boolean }) {
  const { data, send, people, pending } = useMarket();
  const { messages, me } = data;
  const [local, setLocal] = useState<ChatMessage[]>([]);
  const peer = people.get(peerId)!;
  const assistant = peerId === support.id;
  const chat = [...messages.filter((m) => m.sender === peerId || m.recipient === peerId), ...local].sort((a, b) => a.createdAt - b.createdAt);
  const lastId = chat.at(-1)?.id;
  const unread = chat.some((m) => m.recipient === me.id && !m.seen);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState("");
  const pane = useRef<HTMLDivElement>(null);
  const marked = useRef<number | null>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = pane.current.scrollHeight;
  }, [lastId, sending]);
  useEffect(() => {
    if (!unread || lastId === undefined || marked.current === lastId || pending || (!explicit && window.innerWidth <= 740)) return;
    marked.current = lastId;
    void send({ action: "read", peer: peerId });
  }, [lastId, unread, pending, explicit, peerId, send]);

  async function post(text: string, sentAt: number, suggestion = false) {
    if (!text.trim() || pending || sending) return;
    if (!suggestion) setDraft("");
    setSending(text);
    const saved = await send({ action: "message", recipient: peerId, body: text.trim() });
    if (!saved && assistant) {
      // A blocked embed or an offline connection must not disable catalogue help.
      // Show an explicitly local answer, never simulate an order, a payment or a manager.
      const ref = askedOrderId(text);
      const order = data.orders.find((entry) => ref !== undefined ? entry.id === ref : /прода[жв]|выплат/i.test(text) ? entry.seller === me.id : entry.buyer === me.id);
      const previous = [...chat].reverse().find((m) => m.sender === support.id)?.context;
      const response = answerSupport({ question: text, account: me, sale: order?.seller === me.id, products: data.listings.filter(p => p.state === "active"), topup: data.topups[0], order, previous });
      const time = Math.max(Math.floor(performance.timeOrigin + sentAt), (chat.at(-1)?.createdAt ?? 0) + 1);
      setLocal((before) => [...before,
        { id: -time, body: text, sender: me.id, recipient: support.id, createdAt: time, seen: false },
        { id: -time - 1, ...response, sender: support.id, recipient: me.id, createdAt: time + 1, seen: true },
      ]);
    } else if (!saved && !suggestion) setDraft((current) => current || text);
    setSending("");
    if (!suggestion) box.current?.focus();
  }
  const onSubmit = (e: FormEvent) => { e.preventDefault(); void post(draft, e.timeStamp); };
  return <section className="conversation" aria-label={peer.name}>
    <header className="dialog-peer">
      <MarketLink className="chat-return" to="chats" aria-label="Все чаты"><ArrowLeft size={22} /></MarketLink>
      <Avatar index={peer.avatar} size={41} />
      <div><strong>{assistant ? <>Поддержка<span className="chat-wordmark"> Lootix</span></> : peer.developer ? <MarketLink className="official-author" to="creator">{peer.name}<CreatorBadge /></MarketLink> : peer.name}</strong><small>{assistant ? "Бот отвечает 24/7" : peer.developer ? "Основатель Lootix" : "Пользователь Lootix"}</small></div>
      <ManagerLink className="chat-telegram" aria-label={`Написать менеджеру ${manager} в Telegram`}><TelegramIcon size={18} /><span>{manager}</span><ArrowUpRight size={16} /></ManagerLink>
    </header>
    {!assistant && <PeerOrderShortcut peerId={peerId} />}
    <div className="dialog-history" ref={pane} role="log" aria-live="polite">
      {!chat.length && <div className="start-chat"><MessageCircleMore size={32} />Задайте вопрос о товаре</div>}
      {chat.map((m) => <div key={m.id} className={`bubble ${m.sender === me.id || (m.id < 0 && m.sender !== support.id) ? "mine" : ""}`}>
        {m.sender === support.id ? <><AnswerText text={m.body} />{m.context && <AnswerButtons context={m.context} />}</> : <p>{m.body}</p>}
        <span>{m.id < 0 && (m.sender === support.id ? "Локальная справка · " : "Не сохранено · ")}{dateLabel(m.createdAt, true)}{m.sender === me.id && m.seen && <CheckCheck size={14} />}</span>
      </div>)}
      {sending && <><div className="bubble mine"><p>{sending}</p></div>{assistant && <div className="typing" role="status">Помощник печатает…</div>}</>}
    </div>
    {assistant && <div className="quick-answers">{topics.map((text) => <button key={text} type="button" disabled={pending} onClick={(e) => post(text, e.timeStamp, true)}>{text}</button>)}</div>}
    <form className="composer" onSubmit={onSubmit}>
      <input ref={box} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1500} placeholder={assistant ? "Задайте вопрос..." : "Напишите сообщение..."} autoComplete="off" aria-label="Сообщение" />
      <button type="submit" className="btn primary" aria-label="Отправить сообщение" disabled={!draft.trim() || pending}><Send size={19} /></button>
    </form>
  </section>;
}
