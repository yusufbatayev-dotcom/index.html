"use client";

import { MarketProvider, useMarket } from "./market-context";
import { Header, Footer } from "./chrome";
import { Home, CatalogPage, ProductPage } from "./offers";
import { MyListings, MyOrders } from "./activity";
import { Chats } from "./chats";
import { AllCategories } from "./directory";
import { Dialogs } from "./dialogs";
import { CreatorPage } from "./creator-page";
import type { MarketData } from "@/lib/types";

function Screen() {
  const { view, value } = useMarket();
  function renderPage() {
    switch (view) {
      case "home": return <Home />;
      case "creator": return <CreatorPage />;
      case "apps": case "games": return <AllCategories />;
      case "mode": case "browse": case "find": case "category": case "favorites": return <CatalogPage />;
      case "offer": return <ProductPage />;
      case "orders": return <MyOrders />;
      case "listings": return <MyListings />;
      case "chats": return <Chats />;
    }
  }
  return <main className={`wrap main-content page-${view}`} key={`${view}/${value}`}>{renderPage()}</main>;
}

export function Marketplace({ initial }: { initial: MarketData }) {
  return <MarketProvider initial={initial}>
    <Header />
    <Screen />
    <Footer />
    <Dialogs />
  </MarketProvider>;
}
