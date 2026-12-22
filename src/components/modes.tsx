import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Earth, Gamepad2, LoaderCircle, Plus, Search, X } from "lucide-react";
import { amount, type Experience } from "@/lib/types";
import { findFeatured, GENERAL_MODE, modeKey, normalizeMode, placeNumber, popularModes } from "@/lib/modes";
import { MarketLink, useMarket } from "./market-context";
import { AppIcon, Arrows } from "./shared";

interface Result {
  items: Experience[];
  total: number;
  next: string;
  more: boolean;
  unavailable?: boolean;
}
function combine(...lists: Experience[][]) {
  const seen = new Set<string>();
  return lists.flat().filter((mode) => {
    const key = mode.id || normalizeMode(mode.name);
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function useModeMatches(query: string, limit: number) {
  const [response, setResponse] = useState<{ query: string; items: Experience[] }>();
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/roblox?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (res.ok) {
          const { items } = await res.json() as Result;
          if (!controller.signal.aborted) setResponse({ query, items });
        }
      } catch { /* While offline, popular modes remain searchable locally. */ }
    }, 180);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [query]);
  if (query.length < 2 || !normalizeMode(query)) return [];
  return (response?.query === query ? response.items : findFeatured(query)).slice(0, limit);
}

function useModeSearch() {
  const { products } = useMarket();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Result>({ items: popularModes, total: 0, next: "", more: true });
  const [waiting, setWaiting] = useState(false);
  const [network, setNetwork] = useState(false);
  const [online, setOnline] = useState<Experience[]>([]);
  const [extra, setExtra] = useState("");
  const controller = useRef<AbortController | null>(null);
  const term = q.trim();
  const id = placeNumber(term);
  const published = products.filter((p) => p.category === "roblox" && p.mode && p.mode !== GENERAL_MODE.name &&
    (!term || (id && p.placeId === id) || normalizeMode(p.mode).includes(normalizeMode(term)))).map((p) => ({ name: p.mode!, id: p.placeId || undefined }));
  const results = combine(found.items, published, online);
  const load = useCallback(async function loadResults(query: string, offset = 0, remote = false, token = ""): Promise<void> {
    const cancel = new AbortController();
    controller.current?.abort();
    controller.current = cancel;
    setWaiting(true);
    if (remote) setNetwork(true);
    try {
      const params = new URLSearchParams({ q: query, offset: String(offset) });
      if (remote) params.set("source", "roblox");
      if (token) params.set("page", token);
      const response = await fetch(`/api/roblox?${params}`, { signal: cancel.signal });
      if (!response.ok) throw new Error("failed search");
      const result: Result = await response.json();
      if (cancel.signal.aborted) return;
      if (remote) {
        setExtra(result.next); setOnline((items) => combine(items, result.items));
      } else {
        setFound((previous) => ({ ...result, items: offset ? combine(previous.items, result.items) : combine(result.items, findFeatured(query)) }));
        if (!offset && query.length > 1 && !result.items.length) void loadResults(query, 0, true);
      }
    } catch {
      if (!cancel.signal.aborted && !remote) setFound({ items: findFeatured(query), more: false, total: 0, next: "", unavailable: true });
    } finally { if (!cancel.signal.aborted) setWaiting(false); }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => { void load(term); }, term ? 200 : 0);
    return () => { clearTimeout(timer); controller.current?.abort(); };
  }, [term, load]);
  function change(text: string) {
    if (text.trim() === term) { setQ(text); return; }
    controller.current?.abort();
    setQ(text); setWaiting(true); setOnline([]); setNetwork(false); setExtra("");
    setFound({ items: findFeatured(text.trim()), total: 0, more: false, next: "" });
  }
  return { q, change, results, found, waiting, network, extra, id,
    more: () => load(term, found.items.length), expand: () => load(term, 0, true, extra) };
}

export function ModeImage({ mode, wide = false }: { mode: Experience; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  const file = (wide && mode.cover) || mode.image;
  if (failed || !file) return <span className="mode-image-fallback"><AppIcon id="roblox" size={52} /></span>;
  return <Image alt="" src={file} width={wide ? 498 : 150} height={wide ? 280 : 150} unoptimized onError={() => setFailed(true)} />;
}

function ModeCard({ game, children }: { game: Experience; children?: ReactNode }) {
  return <MarketLink to="mode" value={modeKey(game)} className="mode-card" title={game.name}>
    <div className="mode-landscape"><ModeImage mode={game} wide /></div>
    <div className="mode-title"><span>{game.name}</span>{children ?? <ChevronRight size={16} />}</div>
  </MarketLink>;
}

export function RobloxRail() {
  const strip = useRef<HTMLDivElement>(null);
  function scroll(direction: -1 | 1) {
    const el = strip.current;
    if (!el) return;
    const step = (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
    const end = el.scrollWidth - el.clientWidth;
    const count = Math.max(1, Math.round(el.clientWidth / step));
    let left = el.scrollLeft + count * step * direction;
    if (direction < 0 && el.scrollLeft < 2) left = end;
    if (direction > 0 && end - el.scrollLeft < 2) left = 0;
    el.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  return <section className="roblox-rail" aria-label="Режимы Roblox">
    <div className="section-bar">
      <h2><AppIcon id="roblox" size={26} />Режимы Roblox</h2>
      <div className="top-links"><MarketLink to="category" value="roblox" className="view-link">Все режимы<ChevronRight size={17} /></MarketLink><Arrows title="Режимы Roblox" change={scroll} /></div>
    </div>
    <div className="mode-rail-track" ref={strip}>{popularModes.map((game) => <ModeCard key={game.id} game={game} />)}</div>
  </section>;
}

type PickerProps = { selected?: Experience; onSelect?: (m: Experience) => void };
export function ModePicker({ selected, onSelect }: PickerProps) {
  const { q, change, results, found, waiting, network, extra, more, expand, id } = useModeSearch();
  const [expanded, setExpanded] = useState(false);
  const { show, products } = useMarket();
  const term = q.trim();
  const custom = !!term && !id && !!normalizeMode(term) && term.length <= 96 && !/https?:\/\/|www\.|@/i.test(term);
  const isNew = custom && !results.some((g) => normalizeMode(g.name) === normalizeMode(term));
  const chooseNew = (game: Experience) => onSelect ? onSelect(game) : show({ type: "sell", category: "roblox", experience: game });
  const clipped = !term && !expanded && !onSelect;
  const visible = clipped ? results.slice(0, 12) : results;
  const row = (mode: Experience) => {
    const active = selected && modeKey(selected) === modeKey(mode);
    const child = <><span className="choice-icon"><ModeImage mode={mode} /></span><span className="choice-label">{mode.name}</span>{active ? <Check size={17} /> : <ChevronRight size={16} />}</>;
    return onSelect ? <button type="button" key={modeKey(mode)} className="mode-choice" aria-pressed={!!active} onClick={() => onSelect(mode)}>{child}</button>
      : <MarketLink key={modeKey(mode)} className="mode-choice" to="mode" value={modeKey(mode)}>{child}</MarketLink>;
  };
  return <section className={`mode-picker ${onSelect ? "inline-modes" : "browse-modes"}`} aria-label="Выбор режима Roblox">
    <div className="mode-search-head">
      {!onSelect && <h2>Режимы Roblox</h2>}
      <div className="mini-search"><Search size={18} /><input value={q} autoComplete="off" aria-label="Поиск режима Roblox" onChange={(e) => change(e.target.value)} placeholder="Название, ссылка или ID режима" maxLength={180} onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (onSelect && visible.length) onSelect(visible[0]);
          else if (!visible.length && isNew) chooseNew({ name: term });
        }
      }} />{q && <button type="button" aria-label="Очистить поиск режима" onClick={() => change("")}><X size={17} /></button>}</div>
    </div>
    {onSelect && !term && <button className="whole-game" type="button" onClick={() => onSelect(GENERAL_MODE)}><AppIcon id="roblox" size={28} />Весь Roblox<small>Без привязки к режиму</small></button>}
    <div className="mode-subheading"><span>{term ? "Результаты поиска" : expanded ? "Все режимы" : "Популярные режимы"}</span>
      {waiting ? <LoaderCircle size={16} className="spinning" /> : <small>{term ? `${amount(Math.max(found.total, results.length))} в каталоге` : found.total ? `${amount(found.total)} в каталоге` : ""}</small>}
    </div>
    <div className="mode-scroll" key={term}>
      {visible.length > 0 && <div className="mode-choices">{visible.map(row)}</div>}
      {!visible.length && <div className="mode-help">{waiting ? "Ищем в Roblox…" : id ? "Не удалось получить название по ID. Можно использовать сам ID." : custom ? "Не нашли такой режим. Можно добавить его вручную." : "Укажите название режима, Place ID или ссылку roblox.com/games/…"}</div>}
      {(clipped || found.more) && <button type="button" className="all-mode-results" disabled={waiting} onClick={() => clipped ? setExpanded(true) : more()}>{clipped ? "Показать все режимы" : "Показать ещё"}<ChevronDown size={16} /></button>}
    </div>
    {term.length >= 2 && results.length > 0 && (!network || !!extra) && !id && <button type="button" className="text-action search-more" disabled={waiting} onClick={expand}><Earth size={15} />{network ? "Ещё результаты Roblox" : "Поискать также в Roblox"}</button>}
    {(isNew || (id && !results.length)) && <button type="button" className="create-custom-mode" onClick={() => chooseNew({ name: id ? `Roblox #${id}` : term, id })}>
      <Plus size={16} /><span>{onSelect ? "Указать" : "Добавить товар в"} «{id ? `Roblox #${id}` : term}»</span>
    </button>}
    {!onSelect && !term && products.some((p) => p.mode === GENERAL_MODE.name) && <MarketLink to="mode" value={modeKey(GENERAL_MODE)} className="text-action search-more">Без привязки к режиму<ChevronRight size={16} /></MarketLink>}
  </section>;
}

export function ModeField({ value, onChange }: { value?: Experience; onChange: (m: Experience) => void }) {
  const [open, setOpen] = useState(!value);
  return <fieldset className="mode-field"><legend>Режим Roblox</legend>
    <button type="button" className="field choose-mode" aria-expanded={open} onClick={() => setOpen(!open)}>
      {value ? <span className="choice-icon"><ModeImage mode={value} /></span> : <Gamepad2 size={19} />}
      <span>{value?.name || "Выберите режим"}</span><ChevronDown size={17} />
    </button>
    {open && <ModePicker selected={value} onSelect={(m) => { onChange(m); setOpen(false); }} />}
  </fieldset>;
}
