import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/onest";
import "./globals.css";
import "./directory.css";
import "./products.css";
import "./activity.css";
import "./dialogs.css";
import "./storefront.css";
import "./contact.css";
import "./wallet.css";
import "./community.css";
import "./identity.css";
import "./creator.css";
import "./escrow.css";
import "./currency.css";
import "./controls.css";

export const metadata: Metadata = {
  title: "Lootix — маркетплейс цифровых товаров",
  description: "Игровая валюта, подписки, ключи и подарочные карты для любимых игр и приложений. Покупайте и продавайте на Lootix.",
  icons: { icon: "/brand.svg" },
};
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#111218" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
