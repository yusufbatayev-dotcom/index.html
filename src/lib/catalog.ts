import type { Category, Person, Offer } from "./types";

type Definition = [id: string, name: string, aliases: string];
const gameData: Definition[] = [
  ["minecraft","Minecraft","майнкрафт майн бедрок"],
  ["cs2","Counter-Strike 2","кс кс2 ксго cs2 csgo контра контр страйк"],
  ["genshin","Genshin Impact","геншин импакт примогемы луна"],
  ["fortnite","Fortnite","фортнайт фортнит форт вбаксы v bucks"],
  ["dota","Dota 2","дота дота2 дотка dota2"],
  ["gta","GTA V","гта гта5 gta5 grand theft auto online"],
  ["valorant","Valorant","валорант вало риот vp"],
  ["roblox","Roblox","роблокс робуксы робакс робукс робуксов robux рб"],
  ["rust","Rust","раст руст"],
  ["pubg","PUBG Mobile","пубг пабг мобайл юси uc"],
  ["royale","Clash Royale","клеш клэш рояль роял"],
  ["standoff","Standoff 2","стендофф стандофф стэндофф стандоф стендоф стенд со2 голда голды"],
  ["lol","League of Legends","лига легенд лол lol риот"],
  ["brawl","Brawl Stars","бравл старс браво бравлстарс гемы бс"],
  ["wot","World of Tanks","мир танков танки вот wot блиц blitz"],
  ["freefire","Free Fire","фри фаер гарена алмазы"],
  ["cod","Call of Duty","колл оф дьюти мобайл codm mobile"],
  ["honkai","Honkai: Star Rail","хонкай стар рейл хср hsr"],
  ["apex","Apex Legends","апекс легендс"],
  ["clash","Clash of Clans","клэш клеш оф кланс кок coc"],
  ["delta","Delta Force","дельта форс"],
  ["zzz","Zenless Zone Zero","зенлесс зон зеро ззз"],
  ["warthunder","War Thunder","вар тандер тундра"],
  ["hearthstone","Hearthstone","хартстоун хс карты"],
  ["albion","Albion Online","альбион онлайн"],
  ["fc","EA Sports FC","фифа футбол fc фифа fifa"],
  ["arena","Arena Breakout","арена брейкаут"],
  ["rift","Wild Rift","лига легенд вайлд рифт"],
  ["among","Among Us","амонг ас"],
  ["hay","Hay Day","хей дей ферма"],
  ["tft","Teamfight Tactics","тимфайт тактикс тфт tft"],
  ["subway","Subway Surfers","сабвей серферс"],
];

const appData: Definition[] = [
  ["telegram","Telegram","телеграмм телега тг tg stars звезды премиум"],
  ["steam","Steam","стим пополнить баланс кошелек"],
  ["discord","Discord","дискорд дс нитро дискорд нитро"],
  ["tiktok","TikTok","тикток тик ток монеты"],
  ["chatgpt","ChatGPT","чат джипити чатгпт гпт нейросеть openai плюс"],
  ["spotify","Spotify","спотифай музыка споти"],
  ["youtube","YouTube","ютуб ютюб музыка премиум"],
  ["googleplay","Google Play","гугл плей маркет плеймаркет гуглплей"],
  ["appstore","App Store","эпл апп стор айтюнс айфон apple itunes"],
  ["netflix","Netflix","нетфликс кино"],
  ["ps","PlayStation","плейстейшн плейстейшен ps psn пс сони"],
  ["xbox","Xbox","иксбокс гейм пасс microsoft майкрософт"],
  ["twitch","Twitch","твич"],
  ["gemini","Gemini","гугл гемини джемини ии нейросеть"],
  ["claude","Claude","антропик клод клауд ии нейросеть"],
  ["battlenet","Battle.net","бателнет батлнет близзард blizzard"],
  ["capcut","CapCut","капкат видео"],
  ["canva","Canva","канва дизайн"],
  ["vk","VK","вк вконтакте музыка"],
  ["applemusic","Apple Music","эпл мьюзик музыка"],
  ["epic","Epic Games","эпик геймс egs"],
  ["duolingo","Duolingo","дуолинго дуо"],
  ["figma","Figma","фигма дизайн"],
  ["soundcloud","SoundCloud","саундклауд музыка"],
];

const directory = (rows: Definition[], group: Category["group"]): Category[] =>
  rows.map(([id, name, aliases]) => ({ id, name, aliases, group }));
export const games = directory(gameData, "games");
export const apps = directory(appData, "apps");
export const categories = [...games, ...apps];
export const categoryMap = new Map(categories.map((c) => [c.id, c]));
export const categoryName = (id: string) => categoryMap.get(id)?.name || id;
export const popular = ["roblox", "standoff", "telegram", "steam", "brawl", "pubg", "fortnite", "discord", "genshin", "tiktok", "spotify", "minecraft", "valorant", "cs2", "chatgpt", "dota", "gta", "royale", "youtube", "honkai", "netflix", "clash"].map((id) => categoryMap.get(id)!);

export const support: Person = { id: "support", name: "Поддержка Lootix", avatar: -1, rating: null, sales: 0 };
export const storefront = "lootix";

const norm = (text: string) => text.toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, "");
function matches(text: string, query: string) {
  const words = query.trim().split(/\s+/).map(norm).filter(Boolean);
  if (!words.length) return !query.trim();
  const value = norm(text);
  return words.every((word) => value.includes(word));
}
export function searchCategories(query: string) {
  if (!query.trim()) return categories;
  return categories.filter((c) => matches(`${c.name} ${c.aliases}`, query)).sort((a, b) => Number(norm(b.name).startsWith(norm(query))) - Number(norm(a.name).startsWith(norm(query))));
}
export function searchOffers(list: Offer[], query: string) {
  return list.filter((p) => {
    const c = categoryMap.get(p.category)!;
    return !!c && matches(`${c.name} ${c.aliases} ${p.kind} ${p.mode || ""} ${p.placeId || ""} ${p.title}`, query);
  });
}
