import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ArrowRightLeft, Check, ChevronDown, Info, RotateCcw, Search, X } from "lucide-react";
import { categories, categoryName, searchCategories } from "@/lib/catalog";
import { currencyFor, estimateRubles, gameCurrencies, MAX_UNITS, quoteFor, rateText, suggestedPrice, unitLabel, unitsForRubles, type Currency, type Quote } from "@/lib/currencies";
import { amount, type Experience } from "@/lib/types";
import { useMarket, type CalculatedLot } from "./market-context";
import { AppIcon } from "./shared";

const gameChoices = Object.keys(gameCurrencies).map((id) => categories.find((item) => item.id === id)!);
const format = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const iconFile = (token: string) => `/currency/${token}.webp`;

function CalculatorArt({ currency }: { currency: Currency }) {
  const { token } = currency;
  return <div className={`coin-art art-${token}`} aria-hidden="true">
    <i /><i /><i />
    <Image className="back-coins" src={iconFile("stack")} width={115} height={125} alt="" unoptimized />
    <Image className="main-coin" src={iconFile(token)} width={90} height={90} alt="" unoptimized />
  </div>;
}

function GameSelector({ selected, onChange }: { selected: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const listId = useId();
  const menuId = useId();
  const term = query.toLowerCase().trim();
  const hits = new Set(term ? searchCategories(term).map((it) => it.id) : []);
  const rows = term ? gameChoices.filter(({ id }) => {
    const c = gameCurrencies[id];
    return hits.has(id) || `${c.name} ${c.unit}`.toLowerCase().replaceAll("ё", "е").includes(term.replaceAll("ё", "е"));
  }) : gameChoices;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus({ preventScroll: true }); } };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    input.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const fit = () => {
      const menu = popover.current;
      const triggerBox = trigger.current?.getBoundingClientRect();
      if (!menu || !triggerBox) return;
      const inset = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
      const bottom = (viewport?.height ?? innerHeight) + (viewport?.offsetTop ?? 0);
      const nav = document.querySelector(".bottom-nav")?.getBoundingClientRect();
      const free = Math.min(bottom, nav?.height ? nav.top : bottom);
      const height = Math.min(385, Math.max(148, free - inset - triggerBox.height - 50));
      const space = free - triggerBox.bottom - 20;
      if (space < height) window.scrollBy({ top: height - space, behavior: "instant" });
      const actual = trigger.current?.getBoundingClientRect().bottom ?? triggerBox.bottom;
      menu.style.maxHeight = Math.max(136, Math.min(height, free - actual - 18)) + "px";
    };
    fit();
    viewport?.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", escape);
      viewport?.removeEventListener("resize", fit);
    };
  }, [open]);
  function choose(id: string) {
    onChange(id);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return <div className="fx-selector" ref={root} onBlur={(e) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }}>
    <button type="button" className="fx-trigger" aria-expanded={open} aria-controls={open ? menuId : undefined} aria-label={`Выбрать игру: ${categoryName(selected)}`} ref={trigger} onClick={() => {
      setOpen(!open); setQuery(""); setCursor(0);
    }}>
      <AppIcon id={selected} size={36} priority /><span>{categoryName(selected)}</span><ChevronDown size={18} />
    </button>
    {open && <div role="group" id={menuId} ref={popover} className="popover fx-game-menu" aria-label="Выбор игры или приложения">
      <div className="fx-search"><Search size={17} /><input role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={rows[cursor] ? `${listId}-${cursor}` : undefined} ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setCursor(0); if (list.current) list.current.scrollTop = 0; }} placeholder="Игра или валюта" aria-label="Поиск игры или валюты" maxLength={64} autoComplete="off" onKeyDown={(e) => {
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
          e.preventDefault();
          const next = (cursor + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
          setCursor(next); list.current?.children[next]?.scrollIntoView({ block: "nearest" });
        } else if (e.key === "Enter" && rows[cursor]) { e.preventDefault(); choose(rows[cursor].id); }
      }} />
        {query && <button type="button" aria-label="Очистить поиск валюты" onClick={() => { setQuery(""); setCursor(0); input.current?.focus(); }}><X size={17} /></button>}
      </div>
      <div className="fx-options" ref={list} id={listId} role="listbox" aria-label="Игры и приложения">
        {rows.map((entry, i) => <button type="button" key={entry.id} role="option" id={`${listId}-${i}`} tabIndex={-1} aria-selected={entry.id === selected} className={cursor === i ? "fx-highlight" : ""} onMouseEnter={() => setCursor(i)} onClick={() => choose(entry.id)}>
          <AppIcon id={entry.id} size={32} /><span>{entry.name}</span><small>{gameCurrencies[entry.id].unit}</small>{entry.id === selected && <Check size={15} />}
        </button>)}
      </div>
      {!rows.length && <p className="fx-no-results">Ничего не нашли. Попробуйте название игры.</p>}
    </div>}
  </div>;
}

function QuoteInfo({ currency, quote }: { currency: Currency; quote: Quote }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return <div className="fx-info" ref={box}>
    <button type="button" ref={trigger} aria-label="Как рассчитывается курс" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><Info size={16} /></button>
    {open && <div className="fx-explanation popover" role="note" id={id}>
      <strong>{quote.sellers ? "Курс по объявлениям" : "Справочный курс"}</strong>
      <p>{quote.sellers ? `Учитываем цены за единицу валюты в активных объявлениях: ${quote.offers}. Сначала берём медиану у каждого продавца, затем медиану по всем продавцам.` : `Пока нет подходящих объявлений, используем ориентир: ${amount(currency.initial)} ${currency.unit} ≈ ${format.format(currency.initial * currency.reference)} ₽.`}</p>
      <p>{currency.platform && "Для этой игры считаем пополнение кошелька Steam. "}Это примерный расчёт. Итоговую цену указывает продавец, лот продаётся целиком.</p>
    </div>}
  </div>;
}

// Text inputs accept pasted amounts with Russian grouping spaces. Do not turn a
// negative number or decimal quantity into an unrelated positive integer.
function parseInput(text: string, decimals: boolean, max: number) {
  const cleaned = text.replace(/[\s\u00a0\u202f₽]/g, "").replace(",", ".");
  if (!cleaned) return "";
  if (!/^\d*(\.\d*)?$/.test(cleaned) || (!decimals && cleaned.includes("."))) return null;
  const [integer, cents] = cleaned.split(".");
  if (cents && cents.length > 2) return null;
  const reduced = (integer || "0").replace(/^0+(?=\d)/, "");
  const result = reduced + (cents !== undefined ? "." + cents : "");
  if (Number(result) > max) return null;
  return result;
}

type NumberFieldProps = {
  label: string;
  currency: Currency;
  value: string;
  rubles?: boolean;
  selling?: boolean;
  onChange: (raw: string) => void;
  onInvalid: (hint: string) => void;
};

function NumberField({ label, currency, value, rubles = false, selling = false, onChange, onInvalid }: NumberFieldProps) {
  const [editing, setEditing] = useState(false);
  const max = rubles ? (selling ? 50000 : 99999999999) : MAX_UNITS;
  const precise = rubles && !selling;
  const display = value === "" ? "" : editing ? value.replace(".", ",") : format.format(Number(value));
  const name = rubles ? selling ? "Цена лота в рублях" : "Сумма в рублях" : `Количество ${currency.unit}`;
  const crowded = !rubles && currency.unit.length >= 7;
  return <label className={`fx-value ${crowded ? "fx-wide-label" : ""} ${display.length >= 6 ? "fx-many-digits" : ""} ${rubles ? "fx-roubles" : "fx-coins"} ${display.length >= 9 ? "fx-long" : ""} ${display.length >= 13 ? "fx-extra-long" : ""}`}>
    <span className="fx-value-label" title={label}>{label.length > 15 ? currency.unit : label}</span>
    <span className="fx-inner">
      <input aria-label={name} className="fx-number" name={selling ? rubles ? "lotPrice" : "currencyAmount" : undefined} spellCheck={false} autoComplete="off" placeholder="0" type="text" inputMode={precise ? "decimal" : "numeric"} value={display}
        onFocus={(e) => e.currentTarget.select()}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text").trim();
          const match = text.match(/^(\d[\d\s]*(?:[,.]\d+)?)\s*([\p{L}₽$ -]+)$/u);
          if (!match) return;
          const suffix = match[2].trim().toLowerCase();
          const labels = rubles ? ["руб", "рубля", "рубли", "рублей", "рубль", "₽", "rub"] : [currency.unit.toLowerCase(), currency.name.toLowerCase(), unitLabel(currency, 1).slice(2).toLowerCase(), unitLabel(currency, 5).slice(2).toLowerCase()];
          if (!rubles && currency.unit === "Gold") labels.push("голды", "голд", "голду", "золота", "g");
          if (!rubles && currency.unit === "Robux") labels.push("робуксов", "робукса", "робукс");
          if (!labels.includes(suffix)) return;
          const next = parseInput(match[1], precise, max);
          if (next === null) return;
          e.preventDefault(); setEditing(true); onInvalid(""); onChange(next);
        }}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          const next = parseInput(e.target.value, precise, max);
          if (next === null) { onInvalid(precise ? "Введите положительную сумму в рублях, не более двух знаков после запятой." : `Введите целое число от 1 до ${amount(max)}.`); return; }
          setEditing(true); onInvalid(""); onChange(next);
        }} />
      <span className="fx-symbol" title={rubles ? "Российские рубли" : currency.name}>
        <Image src={iconFile(rubles ? "rub" : currency.token)} alt="" width={26} height={26} unoptimized />
        <span>{rubles ? "RUB" : currency.unit}</span>
      </span>
    </span>
  </label>;
}

function Pair({ units, rubles, swap, reversed = false, selling = false }: { units: ReactNode; rubles: ReactNode; swap?: () => void; reversed?: boolean; selling?: boolean }) {
  return <div className={`fx-pair ${selling ? "fx-sell-pair" : ""} ${reversed ? "reverse" : ""}`}>
    {units}
    {swap && <button type="button" className="fx-swap" aria-label="Поменять валюты местами" title="Поменять валюты местами" aria-pressed={reversed} onClick={swap}><ArrowRightLeft strokeWidth={2.2} size={18} /></button>}
    {rubles}
  </div>;
}

export function CurrencyCalculator({ category, experience, onEstimate }: {
  category?: string; experience?: Experience; onEstimate?: (lot?: CalculatedLot) => void;
}) {
  const [game, select] = useState(category || "standoff");
  const currency = currencyFor(game);
  if (!currency) return null;
  return <Calculator key={game} game={game} select={category ? undefined : select} currency={currency} experience={experience} onEstimate={onEstimate} />;
}

function Calculator({ game, select, currency, experience, onEstimate }: {
  game: string; select?: (game: string) => void; currency: Currency; experience?: Experience; onEstimate?: (lot?: CalculatedLot) => void;
}) {
  const { products, navigate } = useMarket();
  const params = useSearchParams();
  const given = Number(params.get("units"));
  const initial = !select && Number.isInteger(given) && given > 0 && given <= MAX_UNITS ? given : currency.initial;
  const [raw, setRaw] = useState(String(initial));
  const [budget, setBudget] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [hint, setHint] = useState("");
  const quote = quoteFor(game, products, experience);
  const { rate } = quote;
  const units = budget ? unitsForRubles(Number(raw), rate) : Number(raw);
  const price = budget ? Number(raw) : estimateRubles(units, rate);
  const tooMany = units > MAX_UNITS;
  const preset = (n: number) => { setBudget(false); setRaw(String(n)); setHint(""); };
  const message = hint || (tooMany ? `Максимум ${amount(MAX_UNITS)} ${currency.unit}. Уменьшите сумму.` :
    raw && units < 1 ? budget ? "Суммы не хватает на одну единицу." : "Введите количество больше нуля." :
    raw && !budget && price === 0 ? "Стоимость меньше одной копейки." : "");
  useEffect(() => {
    if (onEstimate) onEstimate(units > 0 && units <= MAX_UNITS ? { units } : undefined);
  }, [onEstimate, units]);
  const rateLine = rateText(currency, rate);
  return <section className={`fx-panel ${select ? "fx-home" : "fx-detail"}`} aria-label={`Калькулятор валюты · ${categoryName(game)}`}>
    <div className="fx-head">
      <CalculatorArt currency={currency} />
      <div className="fx-heading">
        <div className="fx-title"><h2>Калькулятор валют</h2><QuoteInfo currency={currency} quote={quote} /></div>
        <span className="fx-unit-price">{rateLine}</span>
        {!select && <p className="fx-source">{quote.sellers ? `По объявлениям · ${quote.offers}` : "Справочный курс"}</p>}
      </div>
    </div>
    {select && <GameSelector selected={game} onChange={select} />}
    <Pair reversed={reverse} swap={() => { setReverse(!reverse); setHint(""); }}
      units={<NumberField currency={currency} label={currency.name} value={!raw || tooMany ? "" : budget ? String(units) : raw} onChange={(v) => { setRaw(v); setBudget(false); }} onInvalid={setHint} />}
      rubles={<NumberField currency={currency} label="Стоимость" rubles value={!raw ? "" : budget ? raw : String(price)} onChange={(v) => { setRaw(v); setBudget(true); }} onInvalid={setHint} />} />
    {select && <button type="button" disabled={tooMany} className="fx-open btn primary" aria-label={`В раздел ${categoryName(game)}`} title={`Открыть ${categoryName(game)}`} onClick={() => navigate("category", game, units > 0 && !tooMany ? units : undefined)}>В раздел<ArrowRight size={18} /></button>}
    {!select && <div className="fx-presets" role="group" aria-label="Быстрый выбор количества">
      {currency.presets.map((n) => <button type="button" key={n} aria-pressed={units === n} onClick={() => preset(n)}>{amount(n)}</button>)}
    </div>}
    {message && <p role="status" className="fx-message">{message}</p>}
    <output className="sr-only" aria-live="polite">{!raw || tooMany ? "" : `${amount(units)} ${currency.unit} ≈ ${format.format(price)} ₽`}</output>
  </section>;
}

export function LotPricing({ currency, quote, units, price, setUnits, setPrice, manual }: {
  currency: Currency; quote: Quote; units: string; price: string; setUnits: (value: string) => void; setPrice: (value: string | null) => void;
  manual: boolean;
}) {
  const [hint, setHint] = useState("");
  const suggestion = suggestedPrice(Number(units), quote.rate);
  return <fieldset className="lot-pricing">
    <legend>Количество и цена</legend>
    <Pair selling
      units={<NumberField label={currency.name} currency={currency} value={units} onChange={setUnits} onInvalid={setHint} selling />}
      rubles={<NumberField label="Цена лота, ₽" currency={currency} rubles value={price} onChange={setPrice} onInvalid={setHint} selling />} />
    <div className="lot-price-help"><span>{hint || (!units ? "Укажите количество" : suggestion ? `Ориентир: ${amount(suggestion)} ₽` : "Укажите цену от 10 до 50 000 ₽")}</span>
      {suggestion && manual && <button type="button" className="text-action" onClick={() => {setPrice(null); setHint("");}}><RotateCcw size={13} />По курсу</button>}
      {suggestion && !manual && <small>Цену можно изменить</small>}
    </div>
  </fieldset>;
}
