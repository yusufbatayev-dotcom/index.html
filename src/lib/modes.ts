import type { Experience, ModeData } from "./types";
import featured from "./featured-modes.json";

export const popularModes: Experience[] = featured;
export const GENERAL_MODE: Experience = { name: "Весь Roblox" };
export const normalizeMode = (s: string) => s.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}0-9]/gu, "");
export const placeNumber = (s: string) => s.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?roblox\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/)?(\d{1,18})(?:[/?#].*)?$/i)?.[1];
export const modeKey = (game: Experience) => `${game.id || "custom"}:${game.name}`;
export function modeFromKey(value: string): Experience {
  const [id, ...name] = value.split(":");
  const found = popularModes.find((game) => game.id === id);
  if (found) return found;
  return { id: /^\d{1,18}$/.test(id) ? id : undefined, name: (name.join(":") || value).slice(0, 96) };
}
export function sameMode(listing: ModeData, game: Experience) {
  return game.id && listing.placeId ? game.id === listing.placeId : normalizeMode(listing.mode || "") === normalizeMode(game.name);
}
export function findFeatured(value: string) {
  const q = normalizeMode(value);
  const id = placeNumber(value);
  return popularModes.filter((entry) => entry.id === id || normalizeMode(entry.name + " " + (entry.aliases || "")).includes(q));
}
export const gameLabel = (item: ModeData) => item.mode && item.mode !== GENERAL_MODE.name ? item.mode : "Roblox";
