import type { Person } from "./types";

export const creatorName = "Создатель";
export const creatorAvatar = 5;

// The public identity exists even before its verified sign-in is connected.
// The alias is not a login, a real member ID or a grant of administrative privileges.
export const officialProfile: Person = {
  id: "creator", name: creatorName, avatar: creatorAvatar,
  developer: true, rating: null, sales: 0,
};

export function publicName(person: { name: string; id: string }, ownerId: string | null) {
  if (ownerId && person.id === ownerId) return creatorName;
  return person.name === creatorName ? "Игрок" : person.name;
}

export function isReservedName(name: string) {
  const key = name.normalize("NFKC").toLowerCase().replace(/[\s_.-]/g, "");
  return /создатель|lootix|cyborg[gd]+20|поддержка/.test(key) || /(?:^|[\s_.-])dev(?:$|[\s_.-])/i.test(name) || key === "dev";
}
