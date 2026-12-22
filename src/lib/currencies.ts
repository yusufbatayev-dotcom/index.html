import { amount, type DealKind, type Experience, type Offer } from "./types";
import { sameMode } from "./modes";

export type Coin = "gold" | "gem" | "diamond" | "robux" | "vbucks" | "star" | "crystal" | "silver" | "uc" | "credit";
export type Currency = {
  name: string;
  unit: string;
  token: Coin;
  art: number;
  presets: number[];
  initial: number;
  reference: number;
  platform?: boolean;
  kind: DealKind;
};
export const MAX_UNITS = 99_999_999;
const art: Record<Coin, number> = { gold: 2, gem: 3, diamond: 5, robux: 0, vbucks: 4, star: 1, crystal: 5, silver: 0, uc: 0, credit: 8 };
function unit(name: string, label: string, token: Coin, initial: number, rubles: number, presets: number[], platform = false): Currency {
  return { name, unit: label, token, art: art[token], initial, reference: rubles / initial, presets, platform, kind: platform ? "Пополнение" : "Игровая валюта" };
}

// These indicative examples are not inventory and cannot be checked out. Amounts are
// whole game units for one listing. Only the seller's saved RUB price is charged.
const steam = unit("Баланс Steam", "Steam ₽", "credit", 1000, 1099, [100, 500, 1000, 2000, 5000], true);
export const gameCurrencies: Readonly<Record<string, Currency>> = {
  standoff: unit("Голда", "Gold", "gold", 1000, 899, [100, 500, 1000, 2000, 3000]),
  roblox: unit("Робуксы", "Robux", "robux", 800, 999, [100, 400, 800, 1700, 4500]),
  brawl: unit("Гемы", "Гемы", "gem", 170, 949, [30, 80, 170, 360, 950]),
  pubg: unit("Unknown Cash", "UC", "uc", 660, 899, [60, 325, 660, 1800, 3850]),
  fortnite: unit("В-баксы", "V-Bucks", "vbucks", 1000, 999, [500, 1000, 2800, 5000, 13500]),
  genshin: unit("Кристаллы сотворения", "Кристаллы", "crystal", 300, 499, [60, 300, 980, 1980, 3280]),
  minecraft: unit("Майнкоины", "Minecoins", "gold", 1720, 1099, [350, 700, 1720, 3500]),
  valorant: unit("Valorant Points", "VP", "silver", 1000, 999, [475, 1000, 2050, 3650, 5350]),
  gta: unit("Доллары GTA Online", "GTA$", "credit", 1500000, 1699, [250000, 600000, 1500000, 4200000]),
  lol: unit("Riot Points", "RP", "gold", 1380, 1099, [650, 1380, 2800, 5000]),
  royale: unit("Кристаллы", "Гемы", "gem", 500, 499, [80, 500, 1200, 2500, 6500]),
  clash: unit("Кристаллы", "Гемы", "gem", 500, 499, [80, 500, 1200, 2500, 6500]),
  wot: unit("Золото", "Gold", "gold", 2500, 749, [500, 1000, 2500, 5000, 10000]),
  freefire: unit("Алмазы", "Алмазы", "diamond", 310, 319, [100, 310, 520, 1060, 2180]),
  cod: unit("COD Points", "CP", "gold", 880, 899, [80, 420, 880, 2400, 5000]),
  honkai: unit("Сущности древних снов", "Сущности", "crystal", 300, 499, [60, 300, 980, 1980, 3280]),
  apex: unit("Монеты Apex", "Монеты", "gold", 1000, 999, [500, 1000, 2150, 4350, 6700]),
  delta: unit("Delta Coins", "DC", "gold", 680, 949, [60, 300, 680, 1280, 1680]),
  zzz: unit("Монохромы", "Монохромы", "crystal", 300, 499, [60, 300, 980, 1980, 3280]),
  warthunder: unit("Золотые орлы", "GE", "gold", 2500, 1499, [150, 500, 1000, 2500, 5000]),
  hearthstone: unit("Рунные камни", "Камни", "crystal", 500, 499, [100, 500, 1000, 2000, 5000]),
  albion: unit("Золото", "Gold", "gold", 750, 549, [250, 750, 1200, 2500, 5000]),
  fc: unit("FC Points", "FC Points", "silver", 1050, 999, [100, 500, 1050, 2800, 5900]),
  arena: unit("Облигации", "Bonds", "credit", 630, 899, [60, 310, 630, 1580, 3200]),
  rift: unit("Wild Cores", "WC", "diamond", 525, 549, [250, 525, 1100, 2200]),
  among: unit("Звёзды", "Stars", "star", 110, 599, [20, 30, 50, 110, 300]),
  hay: unit("Алмазы", "Алмазы", "diamond", 130, 449, [13, 50, 130, 275, 570]),
  tft: unit("Монеты TFT", "Монеты", "gold", 600, 549, [300, 600, 1300, 2800]),
  subway: unit("Монеты", "Монеты", "gold", 7500, 149, [2500, 7500, 15000, 32500]),
  cs2: steam, dota: steam, rust: steam, steam,
  telegram: unit("Звёзды Telegram", "Stars", "star", 500, 799, [50, 100, 250, 500, 1000]),
  tiktok: unit("Монеты TikTok", "Coins", "gold", 700, 849, [70, 350, 700, 1400, 3500]),
  twitch: unit("Биты Twitch", "Bits", "diamond", 500, 699, [100, 500, 1500, 5000]),
};

export function currencyFor(category: string): Currency | undefined {
  return Object.hasOwn(gameCurrencies, category) ? gameCurrencies[category] : undefined;
}
export function isCurrencyKind(category: string, kind: DealKind) {
  const currency = currencyFor(category);
  return !!currency && (kind === "Игровая валюта" || (currency.platform && kind === "Пополнение"));
}
const nouns: Record<string, [string, string, string]> = {
  Гемы: ["гем", "гема", "гемов"], Кристаллы: ["кристалл", "кристалла", "кристаллов"],
  Сущности: ["сущность", "сущности", "сущностей"], Алмазы: ["алмаз", "алмаза", "алмазов"],
  Монеты: ["монета", "монеты", "монет"], Монохромы: ["монохром", "монохрома", "монохромов"],
  Камни: ["камень", "камня", "камней"],
};
const plural = new Intl.PluralRules("ru-RU");
export function unitLabel(currency: Currency, count: number) {
  const names = nouns[currency.unit];
  const form = plural.select(count);
  const label = names ? names[form === "one" ? 0 : form === "few" ? 1 : 2] : currency.unit;
  return `${amount(count)} ${label}`;
}
export function currencyLabel(item: { category: string; currencyAmount?: number | null }) {
  const currency = currencyFor(item.category);
  return currency && item.currencyAmount ? unitLabel(currency, item.currencyAmount) : null;
}

export interface Quote {
  rate: number;
  sellers: number;
  offers: number;
}
const median = (numbers: number[]) => {
  const sorted = numbers.sort((a, b) => a - b);
  const center = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
};

// Give each seller the same weight even when they post multiple denominations.
export type PriceSource = Pick<Offer, "id" | "kind" | "category" | "price" | "currencyAmount" | "seller" | "state" | "mode" | "placeId">;
export function quoteFor(category: string, items: PriceSource[], mode?: Experience, omit?: string): Quote {
  const bySeller = new Map<string, number[]>();
  let count = 0;
  for (const item of items) {
    if (item.id === omit || item.state !== "active" || item.category !== category || !isCurrencyKind(category, item.kind) || !item.currencyAmount) continue;
    if (mode && !sameMode(item, mode)) continue;
    const unitPrice = item.price / item.currencyAmount;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) continue;
    const prices = bySeller.get(item.seller) ?? [];
    prices.push(unitPrice);
    bySeller.set(item.seller, prices);
    count++;
  }
  const rates = Array.from(bySeller.values(), median);
  return { rate: rates.length ? median(rates) : currencyFor(category)?.reference ?? 0, sellers: rates.length, offers: count };
}

const formatRate = new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: 4 });
export function rateText(currency: Currency, rate: number) {
  const base = rate >= 0.01 ? 1 : rate >= 0.00001 ? 1000 : 1000000;
  return `${unitLabel(currency, base)} ≈ ${formatRate.format(rate * base)} ₽`;
}

export function estimateRubles(units: number, rate: number) {
  if (!units || !rate) return 0;
  const kopecks = units * rate * 100;
  return Math.round(kopecks + Number.EPSILON * kopecks) / 100;
}
export function unitsForRubles(rubles: number, rate: number) {
  if (!rubles || !rate) return 0;
  const units = rubles / rate;
  return Math.floor(units + Number.EPSILON * units * 2);
}
export function suggestedPrice(units: number, rate: number) {
  const value = Math.round(estimateRubles(units, rate));
  return value >= 10 && value <= 50000 ? value : undefined;
}
