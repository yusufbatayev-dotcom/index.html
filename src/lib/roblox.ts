import "server-only";
import index from "./mode-index.json";
import { normalizeMode, placeNumber, popularModes } from "./modes";
import type { Experience } from "./types";

// Public title/place pairs from Roblox Charts and the public Rolimon's games directory.
// The local snapshot remains usable during Roblox outages and does not ship in the client bundle.
const all: Experience[] = [...popularModes, ...index];
const byPlace = new Map(all.map((m) => [m.id, m]));
const searchable = all.map((item) => ({ item, name: normalizeMode(item.name), aliases: normalizeMode(item.aliases || ""), keywords: (item.aliases || "").split(" ").map(normalizeMode) }));
export function lookupPlace(id?: string | null) { return id ? byPlace.get(id) : undefined; }
function present(game: Experience) {
  const { name, id, image } = game;
  if (!image || image.startsWith("/roblox/")) return { name, id, image };
  return { name, id, image: /^(?:\d+DAY-)?[a-f\d]+$/i.test(image) ? `https://tr.rbxcdn.com/${image}/150/150/Image/Webp/noFilter` : undefined };
}

interface RobloxGame { name?: string; rootPlaceId?: number; isSponsored?: boolean; contentMaturity?: string }
function normalizeGame(row: RobloxGame): Experience[] {
  if (!row?.rootPlaceId || !row.name || row.isSponsored || row.contentMaturity === "restricted") return [];
  const id = String(row.rootPlaceId);
  if (!/^\d{1,18}$/.test(id)) return [];
  const name = Array.from(row.name.replace(/[\u0000-\u001f\u202a-\u202e]/g, " ").trim()).slice(0, 90).join("");
  return name ? [byPlace.get(id) ?? { id, name }] : [];
}
async function readJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(2800), redirect: "error", next: { revalidate: 1800 } });
  if (!res.ok) throw new Error("Roblox unavailable");
  return res.json();
}

async function discover(q: string, placeId: string | undefined, page: string) {
  if (placeId) {
    const result = await readJson<{ universeId?: number }>(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
    if (!result.universeId || !/^\d+$/.test(String(result.universeId))) return { items: [], next: "" };
    const games = await readJson<{ data: RobloxGame[] }>(`https://games.roblox.com/v1/games?universeIds=${result.universeId}`);
    return { items: games.data.flatMap(normalizeGame), next: "" };
  }
  const base = `https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&sessionId=0`;
  type Results = { searchResults?: { contentGroupType: string; contents: RobloxGame[] }[]; nextPageToken?: string };
  const response = await readJson<Results>(base + (page ? `&pageToken=${encodeURIComponent(page)}` : ""));
  const items = (response.searchResults ?? []).filter((group) => group.contentGroupType === "Game").flatMap((item) => item.contents.flatMap(normalizeGame));
  return { items, next: response.nextPageToken?.slice(0, 2048) || "" };
}

export async function searchModes(q: string, offset: number, remote: boolean, page: string) {
  const key = normalizeMode(q);
  const id = placeNumber(q);
  const known = lookupPlace(id);
  if (known) return { items: [present(known)], total: 1, next: "", more: false };
  if (remote && key.length >= 2) {
    try {
      const found = await discover(q, id, page);
      return { items: found.items.map(present), next: found.next, more: false, total: found.items.length };
    } catch { return { items: [], next: "", more: false, total: 0, unavailable: true }; }
  }
  const hits = key ? searchable.filter((m) => m.name.includes(key) || m.aliases.includes(key))
    .sort((a, b) => Number(b.name === key) - Number(a.name === key) || Number(b.keywords.includes(key)) - Number(a.keywords.includes(key)) || Number(b.name.startsWith(key)) - Number(a.name.startsWith(key))) : searchable;
  const chunk = hits.slice(offset, offset + 30);
  return { items: chunk.map((m) => present(m.item)), total: hits.length, more: offset + chunk.length < hits.length, next: "" };
}
