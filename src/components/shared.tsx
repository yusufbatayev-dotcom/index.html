import Image from "next/image";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Heart, Star, type LucideIcon } from "lucide-react";
import { popularModes } from "@/lib/modes";
import { avatarPath, iconPath, productPath, type ModeData } from "@/lib/types";
import { MarketLink, useMarket } from "./market-context";

export function Brand() {
  return <MarketLink to="home" className="brand" aria-label="Lootix — Главная">
    <Image src="/brand.svg" alt="" width={42} height={44} unoptimized />Lootix
  </MarketLink>;
}
export function Avatar({ index, size = 40, online = false }: { index: number; size?: number; online?: boolean }) {
  return <span className={`avatar ${online ? "online" : ""} ${index === -1 ? "staff" : ""}`} style={{ width: size, height: size }}>
    <Image src={index === -1 ? "/images/bot.webp" : avatarPath(index)} width={size} height={size} alt="" unoptimized />
  </span>;
}
export function AppIcon({ id, size = 88, priority = false }: { id: string; size?: number; priority?: boolean }) {
  return <Image className="app-icon" src={iconPath(id)} width={size} height={size} alt="" loading={priority ? "eager" : "lazy"} unoptimized />;
}
export function Cover({ item }: { item: { category: string; art: number; id?: number | string; product?: string } & ModeData }) {
  if (item.art === -1 && (item.product || typeof item.id === "string")) return <div className="cover"><Image src={`/api/listing-photo/${item.product || item.id}`} alt="" className="cover-image" width={840} height={525} unoptimized /></div>;
  const game = item.category === "roblox" && item.art === 9 && item.placeId ? popularModes.find(m => m.id === item.placeId) : null;
  if (game?.cover) return <div className="cover"><Image src={game.cover} alt="" className="cover-image" width={498} height={280} unoptimized /></div>;
  return <div className={`cover ${item.art === 9 ? "icon-cover" : ""}`}>
    {item.art === 9 ? <>
      <span className="cover-back" style={{ backgroundImage: `url(${iconPath(item.category)})` }} />
      <Image src={iconPath(item.category)} width={220} height={220} alt="" className="cover-logo" unoptimized />
    </> : <Image src={productPath(item.art)} alt="" className="cover-image" width={407} height={266} unoptimized />}
  </div>;
}

export function SectionIcon({ type }: { type: "games" | "apps" | "popular" }) {
  if (type === "popular") return <svg className="title-icon fire" width="25" height="28" viewBox="0 0 25 28" fill="none" aria-hidden="true">
    <defs><linearGradient id="heat" x1="14" y1="1" x2="12" y2="27" gradientUnits="userSpaceOnUse"><stop stopColor="#FFAC45"/><stop offset=".58" stopColor="#FF673D"/><stop offset="1" stopColor="#FF4148"/></linearGradient></defs>
    <path fill="url(#heat)" d="M12.87.94c.02-.54.58-.85 1.02-.56 4.74 2.95 6.5 7.25 6.28 12.56 1.12-.55 1.99-1.65 2.16-2.61.05-.31.49-.49.66-.12 3.34 7.29.1 16.9-10.47 16.9-6.34 0-11.46-4.4-11.46-10.72 0-4.28 2.1-7.57 5.45-9.88.33-.22.74-.01.73.4-.08 1.96.88 3.77 1.69 4.58C12.71 8.01 12.72 3.6 12.87.94Z"/>
    <path fill="#FFD355" d="M13.05 12.87c.08-.4.56-.54.86-.23 2.46 2.57 4.14 5.77 4.14 8.5a5.64 5.64 0 0 1-5.59 5.97c-3.29 0-5.8-2.38-5.8-5.8 0-1.25.52-2.87 1.54-4.03.18-.21.48-.11.55.15.25.99.66 1.66 1.12 2.11a13.09 13.09 0 0 0 3.18-6.67Z"/>
  </svg>;
  if (type === "games") return <svg className="title-icon controller" width="28" height="24" viewBox="0 0 30 24" aria-hidden="true" fill="currentColor">
    <path fillRule="evenodd" d="M8.8 2.82c2.16 0 4.16.88 6.2.88s4.04-.88 6.2-.88c4.39 0 6.05 4.48 7.36 10.06 1.26 5.31.45 8.67-2.93 8.67-2.6 0-4.12-2.1-5.92-4.02h-9.42c-1.8 1.92-3.32 4.02-5.92 4.02-3.38 0-4.19-3.36-2.93-8.67C2.75 7.3 4.41 2.82 8.8 2.82ZM8.7 7.48c-.68 0-1.12.48-1.12 1.12v1.79H5.8a1.11 1.11 0 0 0 0 2.22h1.78v1.78c0 .63.44 1.12 1.12 1.12.66 0 1.13-.49 1.13-1.12v-1.78h1.77a1.11 1.11 0 1 0 0-2.22H9.83V8.6c0-.64-.47-1.12-1.13-1.12Zm11 3.91a1.64 1.64 0 1 0 0 3.28 1.64 1.64 0 0 0 0-3.28Zm3.62-3.27a1.64 1.64 0 1 0 0 3.28 1.64 1.64 0 1 0 0-3.28Z"/>
  </svg>;
  return <svg className="title-icon blocks" width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x=".8" y=".8" width="9.7" height="9.7" rx="2.6"/><rect x="13.5" y=".8" width="9.7" height="9.7" rx="2.6"/><rect x=".8" y="13.5" width="9.7" height="9.7" rx="2.6"/><rect x="13.5" y="13.5" width="9.7" height="9.7" rx="2.6"/>
  </svg>;
}

export function Arrows({ change, title }: { change: (direction: -1 | 1) => void; title: string }) {
  return <div className="arrow-pair">
    <button type="button" aria-label={`${title}: назад`} onClick={() => change(-1)}><ChevronLeft size={20} strokeWidth={2.15} /></button>
    <button type="button" aria-label={`${title}: вперёд`} onClick={() => change(1)}><ChevronRight size={20} strokeWidth={2.15} /></button>
  </div>;
}

export function Crumbs({ children }: { children: ReactNode }) {
  return <nav aria-label="Навигация" className="crumbs"><MarketLink to="home">Главная</MarketLink><ChevronRight size={15} />{children}</nav>;
}

export function Empty({ title, text, icon: Icon, children }: { title: string; text: string; icon: LucideIcon; children?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={33} strokeWidth={1.75} /></div>
    <h3>{title}</h3><p>{text}</p>{children}
  </div>;
}

export function Rating({ rating }: { rating: number | null }) {
  if (rating === null) return <span className="new-seller">Новичок</span>;
  return <span className="rating"><Star size={14} fill="currentColor" strokeWidth={0} />{rating.toFixed(1)}</span>;
}

export function Favorite({ id, label = false }: { id: string; label?: boolean }) {
  const { data, send, pending, notify } = useMarket();
  const saved = data.favorites.includes(id);
  const title = saved ? "Убрать из избранного" : "Добавить в избранное";
  return <button type="button" className={`favorite ${saved ? "is-saved" : ""} ${label ? "with-label" : ""}`} disabled={pending} aria-pressed={saved} aria-label={title} title={title}
    onClick={async () => {
      if (await send({ action: "favorite", key: id, save: !saved })) notify(saved ? "Удалено из избранного" : "Добавлено в избранное");
    }}>
    <Heart size={20} strokeWidth={2} fill={saved ? "currentColor" : "none"} />{label && <span>{saved ? "В избранном" : "В избранное"}</span>}
  </button>;
}
