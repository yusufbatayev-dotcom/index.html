import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowRight, ChevronRight, CircleHelp, Gamepad2, Plus, Search, ShieldCheck, Trophy, X } from "lucide-react";
import { apps, games, popular, searchCategories } from "@/lib/catalog";
import type { Category } from "@/lib/types";
import { MarketLink, useMarket } from "./market-context";
import { AppIcon, Arrows, Crumbs, Empty, SectionIcon } from "./shared";

export function PromoCarousel() {
  const { navigate, show } = useMarket();
  const [slide, setSlide] = useState(0);
  const touch = useRef({ x: 0, y: 0 });
  const slides = [
    {
      id: "reward", badge: "Эскроу Lootix", icon: ShieldCheck,
      title: <>Безопасная <em>сделка</em></>, subtitle: "Деньги в резерве до двух подтверждений",
      cta: "Добавить товар", action: () => show({ type: "sell" }),
    },
    {
      id: "mascot", badge: "Режимы Roblox", icon: Gamepad2, title: <>Найди свой режим</>,
      subtitle: "Поиск по названию, ссылке или ID", cta: "Все режимы", action: () => navigate("category", "roblox"),
    },
    {
      id: "store", badge: "Достижения", icon: Trophy, title: <>Собери награды</>,
      subtitle: "Открывай значки за покупки и продажи", cta: "Мои достижения", action: () => show({ type: "achievements" }),
    },
  ];
  const item = slides[slide];
  function change(step: number) { setSlide((prev) => (prev + step + slides.length) % slides.length); }
  return <section className={`promo banner-${item.id}`} aria-label="Акции и подборки" aria-roledescription="карусель"
    onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
    onTouchEnd={(e) => {
      const dx = touch.current.x - e.changedTouches[0].clientX;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(touch.current.y - e.changedTouches[0].clientY)) change(dx > 0 ? 1 : -1);
    }}>
    <Image key={item.id} className="banner-illustration" src={`/images/${item.id}.jpg`} alt="" width={1760} height={576} loading="eager" fetchPriority="high" unoptimized />
    <div className="banner-shade" />
    <div className="banner-copy" key={`text-${item.id}`} aria-live="polite">
      {!slide ? <button type="button" className="banner-tag protection-tag" onClick={() => show({ type: "escrow" })}><ShieldCheck size={16} strokeWidth={2} />{item.badge}<ChevronRight size={14} /></button>
        : <span className="banner-tag"><item.icon size={16} strokeWidth={2} />{item.badge}</span>}
      <h1>{item.title}</h1>
      <p>{item.subtitle}</p>
      <div className="promo-buttons"><button className="promo-action" onClick={item.action}>{!slide && <Plus size={19} strokeWidth={2.45} />}{item.cta}{!!slide && <ArrowRight size={18} strokeWidth={2.35} />}</button>
        {!slide && <button className="promo-action guide-button" onClick={() => show({ type: "escrow" })}><CircleHelp size={18} strokeWidth={2.15} />Как это работает</button>}
      </div>
    </div>
    <div className="promo-navigation">
    <div className="dots">{slides.map((s, i) => <button key={s.id} aria-label={`Слайд ${i + 1}: ${s.badge}`} aria-pressed={slide === i} onClick={() => setSlide(i)} />)}</div>
    <Arrows title="Баннер" change={change} />
    </div>
  </section>;
}

const shortNames: Record<string, string> = { cs2: "CS2", honkai: "Honkai: SR", lol: "LoL", wot: "WoT Blitz", tft: "TFT", zzz: "ZZZ" };
export function Tile({ category, compact = false, eager = false }: { category: Category; compact?: boolean; eager?: boolean }) {
  const name = compact ? shortNames[category.id] ?? category.name : category.name;
  const narrow = category.id === "genshin" ? "Genshin" : category.id === "clash" ? "Clash" : shortNames[category.id];
  return <MarketLink to="category" value={category.id} title={category.name} aria-label={category.name} className="category-tile">
    <div className="tile-art"><AppIcon id={category.id} size={92} priority={eager} /></div>
    <span className={name.length > 12 ? "tile-long" : ""}>{narrow && name !== narrow ? <><span className="wide-name">{name}</span><span className="narrow-name">{narrow}</span></> : name}</span>
  </MarketLink>;
}

export function PopularStrip() {
  const strip = useRef<HTMLDivElement>(null);
  function scroll(direction: -1 | 1) {
    const el = strip.current;
    if (!el) return;
    const step = (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
    const end = el.scrollWidth - el.clientWidth;
    const jump = Math.max(1, Math.round(el.clientWidth / step) - 1) * step;
    let left = el.scrollLeft + jump * direction;
    if (direction < 0 && el.scrollLeft < 3) left = end;
    if (direction > 0 && end - el.scrollLeft < 3) left = 0;
    el.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  return <section className="popular-section" aria-labelledby="popular-title">
    <div className="section-bar">
      <h2 id="popular-title"><SectionIcon type="popular" />Популярные категории</h2>
      <Arrows title="Категории" change={scroll} />
    </div>
    <div ref={strip} className="popular-strip">{popular.map((category, i) => <Tile key={category.id} category={category} compact eager={i < 11} />)}</div>
  </section>;
}

function Group({ type }: { type: "games" | "apps" }) {
  const isGames = type === "games";
  const items = isGames ? games : apps;
  const title = isGames ? "Игры" : "Приложения";
  return <section className={`directory-panel directory-${type}`} aria-label={title}>
    <div className="section-bar">
      <h2><SectionIcon type={type} />{title}<span className="category-count">{items.length}</span></h2>
      <MarketLink className="view-link" to={type} aria-label={`Все ${title.toLowerCase()}`}>Все<ChevronRight size={17} strokeWidth={2.35} /></MarketLink>
    </div>
    <div className="group-grid">{items.slice(0, isGames ? 21 : 12).map((category) => <Tile category={category} key={category.id} compact />)}</div>
  </section>;
}
export function GroupPair() {
  return <div className="directory-pair"><Group type="games" /><Group type="apps" /></div>;
}

export function TileGrid({ items, removable = false }: { items: Category[]; removable?: boolean }) {
  const { send, notify } = useMarket();
  return <div className="all-tiles">{items.map((category) => <div className="tile-slot" key={category.id}>
    <Tile category={category} />
    {removable && <button className="tile-remove" aria-label={`Убрать ${category.name} из избранного`} onClick={async () => {
      if (await send({ action: "favorite", key: `cat:${category.id}`, save: false })) notify("Удалено из избранного");
    }}><X size={14} /></button>}
  </div>)}</div>;
}

export function AllCategories() {
  const { view } = useMarket();
  const [term, setTerm] = useState("");
  const isGames = view === "games";
  const title = isGames ? "Игры" : "Приложения";
  const items = searchCategories(term).filter((c) => c.group === view);
  return <>
    <Crumbs><span>{title}</span></Crumbs>
    <div className="page-heading"><h1>{title}<span className="category-count">{isGames ? games.length : apps.length}</span></h1>
      <div className="mini-search"><Search size={18} /><input value={term} onChange={(e) => setTerm(e.target.value)} maxLength={100} placeholder={isGames ? "Найти игру" : "Найти приложение"} aria-label={isGames ? "Найти игру" : "Найти приложение"} />
        {term && <button onClick={() => setTerm("")} aria-label="Очистить"><X size={17} /></button>}
      </div>
    </div>
    {items.length ? <TileGrid items={items} /> : <Empty title="Ничего не найдено" text="Измените запрос или проверьте написание." icon={Search}><button className="btn secondary" onClick={() => setTerm("")}>Сбросить поиск</button></Empty>}
  </>;
}
