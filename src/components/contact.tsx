import Image from "next/image";
import type { ComponentPropsWithoutRef } from "react";
import { MessageCircleMore } from "lucide-react";
import { manager, telegramChat } from "@/lib/telegram";
import { MarketLink, useMarket } from "./market-context";
import { Avatar } from "./shared";
import { CreatorBadge } from "./creator-badge";

export function TelegramIcon({ size = 21 }: { size?: number }) {
  return <svg className="telegram-icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M2.17 10.36 20.5 3.22c1.24-.47 1.96.31 1.62 2.04l-3.13 14.73c-.24 1.09-.84 1.35-1.77.83l-4.9-3.62-2.37 2.28c-.26.26-.48.48-.98.48l.35-5.01 9.14-8.25c.4-.35-.09-.54-.61-.21L6.55 13.6 1.7 12.09c-1.05-.32-1.07-1.15.47-1.73Z" />
  </svg>;
}

export function ManagerLink({ message, className = "manager-inline", children = manager, ...rest }: Omit<ComponentPropsWithoutRef<"a">, "href" | "target"> & { message?: string }) {
  return <a {...rest} className={className} href={telegramChat(message)} rel="noreferrer noopener" target="_blank">{children}</a>;
}

export function HelpPanel() {
  return <aside className="contact-panel" aria-label="Поддержка магазина">
    <div className="contact-art">
      <div className="bot-orbit" />
      <Image alt="" src="/images/help.webp" width={520} height={560} loading="eager" unoptimized />
      <i /><i /><i />
    </div>
    <div className="contact-intro">
      <h2>Нужна помощь?</h2>
      <p><i />Поддержка 24/7</p>
      <MarketLink to="chats" value="support" className="help-chat"><MessageCircleMore size={19} />Чат поддержки</MarketLink>
    </div>
    <ManagerRow />
  </aside>;
}

export function ManagerRow() {
  const { data: { creator } } = useMarket();
  return <div className="creator-contact">
    <MarketLink to="creator" className="creator-link" aria-label="Создатель — официальный профиль Lootix">
      <Avatar size={39} index={creator.avatar} />
      <span className="official-author">{creator.name}<CreatorBadge /></span>
    </MarketLink>
    <ManagerLink className="creator-telegram" aria-label={`Написать ${manager} в Telegram`}>
      <span className="creator-handle">{manager}</span>
      <span className="manager-symbol"><TelegramIcon size={18} /></span>
    </ManagerLink>
  </div>;
}
