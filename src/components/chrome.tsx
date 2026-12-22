import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpLeft, Crown, ChevronDown, ChevronRight, CircleHelp, CirclePlus, Heart, House, LayoutGrid, LifeBuoy, LogIn, LogOut, MessageCircleMore, Package, Plus, QrCode, Search, ShieldCheck, Trophy, UserRound, Wallet, X } from "lucide-react";
import { categoryName, popular, searchCategories, searchOffers } from "@/lib/catalog";
import { modeKey } from "@/lib/modes";
import { ModeImage, useModeMatches } from "./modes";
import { CreatorBadge } from "./identity";
import { money, needsConfirmation } from "@/lib/types";
import { MarketLink, useMarket, type View } from "./market-context";
import { AppIcon, Avatar, Brand } from "./shared";
import { ManagerLink, TelegramIcon } from "./contact";
import { manager } from "@/lib/telegram";

function QuickSearch() {
  const { products, navigate, modal, view, value } = useMarket();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const root = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const term = q.trim();
  const categories = (term ? searchCategories(term) : popular).slice(0, term ? 5 : 6);
  const matches = term ? searchOffers(products, term).slice(0, 3) : [];
  const modes = useModeMatches(term, categories.length ? 2 : 4);
  const options = [...categories.map((c) => ({ id: c.id, view: "category" as const })), ...modes.map((m) => ({ id: modeKey(m), view: "mode" as const })), ...matches.map((p) => ({ id: p.id, view: "offer" as const }))];

  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
      if (!modal && e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) {
        e.preventDefault(); input.current?.focus(); setOpen(true);
      }
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", key); };
  }, [modal]);

  function close() {
    input.current?.blur(); setOpen(false); setSelected(-1); setQ("");
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const option = options[selected];
    if (option) navigate(option.view, option.id);
    else if (term && categories.length === 1 && categories[0].name.toLowerCase() === term.toLowerCase()) navigate("category", categories[0].id);
    else if (term) navigate("find", term);
    else { input.current?.focus(); setOpen(true); return; }
    close();
  }
  return <form ref={root} role="search" className={`quick-search ${open ? "search-active" : ""}`} onSubmit={submit}
    onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <button className="search-symbol" type="submit" aria-label="Найти"><Search size={21} strokeWidth={1.85} /></button>
    <input ref={input} aria-label="Поиск игр и приложений" autoComplete="off" spellCheck={false} value={q} maxLength={100}
      placeholder={view === "find" && !open ? value : "Поиск игр и приложений"}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setSelected(-1); }}
      onKeyDown={(e) => {
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && options.length) {
          e.preventDefault(); setOpen(true);
          setSelected((prev) => (e.key === "ArrowDown" ? (prev + 1) % options.length : prev <= 0 ? options.length - 1 : prev - 1));
        }
      }} />
    {q ? <button className="clear-search" type="button" aria-label="Очистить поиск" onClick={() => { setQ(""); input.current?.focus(); setSelected(-1); }}><X size={19} /></button>
      : <kbd aria-hidden="true">/</kbd>}
    {open && <div className="popover search-popover" onMouseMove={() => { if (selected !== -1) setSelected(-1); }}>
      {!!categories.length && <p className="popover-caption">{term ? "Игры и приложения" : "Популярные запросы"}</p>}
      {categories.map((category, index) => <MarketLink to="category" value={category.id} className={`search-link ${index === selected ? "highlighted" : ""}`} key={category.id} onClick={close}>
        <AppIcon id={category.id} size={34} /><span>{category.name}</span>
        <small>{category.group === "games" ? "Игра" : "Приложение"}</small><ArrowUpLeft size={16} />
      </MarketLink>)}
      {!!modes.length && <p className="popover-caption">Режимы Roblox</p>}
      {modes.map((mode, i) => <MarketLink className={`search-link ${i + categories.length === selected ? "highlighted" : ""}`} to="mode" value={modeKey(mode)} key={mode.id} onClick={close}><span className="choice-icon"><ModeImage mode={mode} /></span><span>{mode.name}</span><small>Roblox</small><ArrowUpLeft size={16} /></MarketLink>)}
      {!!matches.length && <p className="popover-caption">Товары</p>}
      {matches.map((p, i) => <MarketLink to="offer" value={p.id} key={p.id} className={`search-link product ${i + categories.length + modes.length === selected ? "highlighted" : ""}`} onClick={close}>
        <AppIcon id={p.category} size={34} /><span><small>{categoryName(p.category)}</small>{p.title}</span><b>{money(p.price)}</b>
      </MarketLink>)}
      {!options.length && <div className="nothing-found"><Search size={23} />Ничего не нашлось. Попробуйте другое название.</div>}
      {term && options.length > 0 && <button type="button" className="all-results" onClick={() => { navigate("find", term); close(); }}>Все результаты <ChevronRight size={16} /></button>}
    </div>}
  </form>;
}

function UserMenu() {
  const { data: { me }, show } = useMarket();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", escape); };
  }, [open]);
  return <div className="user-area" ref={root} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <button type="button" className="user-trigger" aria-label="Меню профиля" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Avatar index={me.avatar} online size={43} />{me.developer && <span className="header-owner">{me.name}<CreatorBadge /></span>}<ChevronDown size={17} />
    </button>
    {open && <div className="popover profile-popover" onClick={() => setOpen(false)}>
      <button className="menu-identity" onClick={() => show({ type: "profile" })}><Avatar index={me.avatar} /><span>{me.name}{me.developer && <CreatorBadge />}<small>{me.email || me.phone || "Гостевой профиль"}</small></span><ChevronRight size={16} /></button>
      <button className="menu-sell" onClick={() => show({ type: "sell" })}><CirclePlus />Продать товар</button>
      <button onClick={() => show({ type: "profile" })}><UserRound />Мой профиль</button>
      <button onClick={() => show({ type: "achievements" })}><Trophy />Достижения</button>
      <MarketLink to="listings"><LayoutGrid />Мои объявления</MarketLink>
      <button onClick={() => show({ type: "wallet" })}><Wallet />Кошелёк <b>{money(me.balance)}</b></button>
      <div className="line" />
      <button onClick={() => show({ type: "escrow" })}><ShieldCheck />Безопасная сделка</button>
      <button onClick={() => show({ type: "help" })}><CircleHelp />Как это работает</button>
      <MarketLink to="chats" value="support"><LifeBuoy />Чат поддержки</MarketLink>
      <MarketLink to="creator"><Crown />{me.developer ? "Публичный профиль" : <>Создатель<CreatorBadge /></>}</MarketLink>
      <ManagerLink className="menu-telegram"><TelegramIcon />Менеджер {manager}</ManagerLink>
      {me.verified ? <button onClick={() => show({ type: "logout" })}><LogOut />Выйти</button> : <button onClick={() => show({ type: "login" })}><LogIn />Войти или создать аккаунт</button>}
    </div>}
  </div>;
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const { data, view, show } = useMarket();
  const count = data.messages.filter((m) => m.recipient === data.me.id && !m.seen).length;
  const needed = data.orders.filter((o) => needsConfirmation(o, data.me.id));
  const showSales = needed.length > 0 && needed.every((o) => o.seller === data.me.id);
  const link = (to: View, label: string, Icon: typeof Heart) => <MarketLink to={to} value={to === "chats" && count === 0 ? "support" : to === "orders" && showSales ? "sales" : undefined} className={`nav-link ${view === to ? "current" : ""}`} title={label} aria-current={view === to ? "page" : undefined}>
    <span className="nav-symbol"><Icon size={23} strokeWidth={1.9} />{to === "orders" && !!needed.length && <span aria-hidden="true" className="chat-badge action-badge" title={`Нужно подтверждение: ${needed.length}`}>{needed.length > 9 ? "9+" : needed.length}</span>}{to === "chats" && count > 0 && <span aria-hidden="true" className="chat-badge" title={`Непрочитанных сообщений: ${count}`}>{count > 9 ? "9+" : count}</span>}</span>
    <span>{label}</span>
  </MarketLink>;
  return <nav aria-label={mobile ? "Мобильное меню" : "Личный кабинет"} className={mobile ? "bottom-nav" : "header-nav"}>
    {mobile && link("home", "Главная", House)}
    {!mobile && <button className="nav-link awards-button" title="Достижения" onClick={() => show({ type: "achievements" })}><span className="nav-symbol"><Trophy size={23} strokeWidth={1.9} /></span><span>Достижения</span></button>}
    {link("favorites", "Избранное", Heart)}
    {mobile && <button onClick={() => show({ type: "sell" })} className="nav-link sell-link"><span className="nav-symbol"><Plus size={20} strokeWidth={2.5} /></span><span>Продать</span></button>}
    {link("orders", "Заказы", Package)}
    {link("chats", "Чаты", MessageCircleMore)}
  </nav>;
}

export function Header() {
  const { data: { me }, show, view, value } = useMarket();
  return <>
    <header className="site-header"><div className="wrap header-inner">
      <Brand />
      <QuickSearch key={`${view}-${value}`} />
      <Navigation />
      <div className={`header-account ${me.developer ? "owner-view" : ""}`}>
        <button className="wallet-link" onClick={() => show({ type: "wallet" })} title="Пополнить по QR-коду" aria-label={`Кошелёк, ${money(me.balance)}. Пополнить по QR-коду`}>
          <Wallet size={21} strokeWidth={2} /><span>{money(me.balance)}</span><span className="wallet-plus"><QrCode size={16} strokeWidth={2.25} /></span>
        </button>
        {!me.verified && <button className="btn primary login-trigger" onClick={() => show({ type: "login" })}>Войти</button>}
        <UserMenu />
      </div>
    </div></header>
    <Navigation mobile />
  </>;
}

export function Footer() {
  const { show } = useMarket();
  return <footer className="site-footer"><div className="wrap footer-inner">
    <Brand />
    <nav><button onClick={() => show({ type: "sell" })}>Продать товар</button><button onClick={() => show({ type: "escrow" })}>Безопасная сделка</button><button onClick={() => show({ type: "rules" })}>Правила</button><MarketLink to="chats" value="support">Чат поддержки</MarketLink><MarketLink to="creator" className="official-author">Создатель<CreatorBadge /></MarketLink><ManagerLink className="footer-manager"><TelegramIcon size={17} />{manager}</ManagerLink></nav>
    <div className="copyright">© 2026 Lootix</div>
    <p>Эскроу Lootix — резерв средств на балансе площадки, а не банковский счёт эскроу. Торговые марки принадлежат их владельцам.</p>
  </div></footer>;
}
