"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { support } from "@/lib/catalog";
import type { Action } from "@/lib/requests";
import type { MarketData, MarketResult, Offer, Person, Experience } from "@/lib/types";

const views = ["home", "creator", "games", "apps", "mode", "category", "browse", "find", "offer", "favorites", "orders", "chats", "listings"] as const;
export type View = (typeof views)[number];
export type Checkout = { type: "checkout"; product: string; quantity: number; wallet?: boolean; bonus?: boolean };
export type CalculatedLot = { units: number };
export type Modal =
  | { type: "profile" | "achievements" | "escrow" | "help" | "rules" | "login" | "register" | "logout" }
  | { type: "wallet"; back?: Checkout }
  | { type: "sell"; category?: string; experience?: Experience; edit?: Offer; calculated?: CalculatedLot }
  | Checkout
  | { type: "order"; orderId: number; success?: boolean };

type Market = {
  view: View;
  value: string;
  navigate: (page: View, value?: string, units?: number) => void;
  data: MarketData;
  people: Map<string, Person>;
  products: Offer[];
  modal: Modal | null;
  show: (value: Modal | null) => void;
  notify: (message: string, error?: boolean) => void;
  send: (input: Action) => Promise<MarketResult | null>;
  pending: boolean;
};

const Context = createContext<Market | null>(null);
export function useMarket() {
  const market = useContext(Context);
  if (!market) throw new Error("MarketProvider missing");
  return market;
}

function destination(view: View, value?: string, units?: number) {
  if (view === "home") return "/";
  const query = new URLSearchParams({ view });
  if (value) query.set("id", value);
  if (units && units > 0) query.set("units", String(units));
  return `/?${query}`;
}

type MarketLinkProps = Omit<ComponentPropsWithoutRef<"a">, "href"> & { to: View; value?: string };
export function MarketLink({ to, value, onClick, children, ...props }: MarketLinkProps) {
  const { navigate } = useMarket();
  return <a {...props} href={destination(to, value)} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to, value);
  }}>{children}</a>;
}

export function MarketProvider({ initial, children }: { initial: MarketData; children: ReactNode }) {
  const search = useSearchParams();
  const view = views.find((v) => v === search.get("view")) ?? "home";
  const value = (search.get("id") ?? "").slice(0, 150);
  const [data, setData] = useState(initial);
  const [modal, setModal] = useState<Modal | null>(() => search.has("wallet") ? { type: "wallet" } : null);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const show = useCallback((next: Modal | null) => {
    setToast(null);
    if (!next && window.location.search.includes("wallet=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("wallet");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    setModal(next);
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writing = useRef(false);
  const storageBlocked = useRef(false);
  const version = useRef(0);

  const notify = useCallback((message: string, error = false) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, error });
    timer.current = setTimeout(() => setToast(null), error ? 5000 : 3000);
  }, []);
  const navigate = useCallback((target: View, value?: string, units?: number) => {
    const url = destination(target, value, units);
    show(null);
    if (window.location.pathname + window.location.search !== url) window.history.pushState(null, "", url);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [show]);

  const send = useCallback(async (input: Action) => {
    if (writing.current) return null;
    if (storageBlocked.current && (input.action === "read" || (input.action === "message" && input.recipient === support.id))) return null;
    writing.current = true;
    version.current++;
    setPending(true);
    try {
      const post = async (sessionCheck: "required" | "start") => {
        const silent = input.action === "read" || input.action === "message";
        const response = await fetch("/api/market", {
          method: "POST", credentials: "same-origin", cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...input, sessionCheck }),
          signal: AbortSignal.timeout(silent ? 6500 : 24000),
        });
        return { response, result: await response.json() };
      };
      let { response, result } = await post(data.me.id ? "required" : "start");
      if (result.sessionStarted) ({ response, result } = await post("required"));
      if (result.sessionUnavailable) storageBlocked.current = true;
      if (!response.ok || !result.data) {
        if (input.action !== "read" && !(input.action === "message" && input.recipient === support.id)) notify(result.error || "Не удалось выполнить операцию", true);
        return null;
      }
      storageBlocked.current = false;
      setData(result.data);
      return result as MarketResult;
    } catch {
      if (input.action !== "read" && !(input.action === "message" && input.recipient === support.id)) notify("Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.", true);
      return null;
    } finally {
      setPending(false);
      writing.current = false;
    }
  }, [notify, data.me.id]);

  useEffect(() => {
    const pop = () => show(null);
    const refresh = async () => {
      if (writing.current || document.hidden) return;
      const current = ++version.current;
      try {
        const response = await fetch("/api/market", { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json();
        if (current !== version.current || !result.data) return;
        if (result.data.me.id) storageBlocked.current = false;
        if (!storageBlocked.current || data.me.id) setData(result.data);
      } catch { /* Keep the last valid view during a transient disconnect. */ }
    };
    const interval = window.setInterval(refresh, view === "chats" || view === "orders" || view === "listings" || (modal?.type === "order" || modal?.type === "wallet") ? 4500 : 40000);
    window.addEventListener("popstate", pop);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("focus", refresh);
      clearInterval(interval);
    };
  }, [view, show, modal?.type, data.me.id]);

  const products = useMemo(() => data.listings.filter((l) => l.state === "active"), [data.listings]);
  const people = useMemo(() => new Map([support, ...data.members].map((s) => [s.id, s])), [data.members]);
  return <Context.Provider value={{ view, value, navigate, data, products, people, modal, show, notify, pending, send }}>
    {children}
    {toast && <div role={toast.error ? "alert" : "status"} className={`notice ${toast.error ? "warning" : ""}`}>
      {toast.error ? <CircleAlert size={21} /> : <CheckCircle2 size={21} />}
      <span>{toast.message}</span><button aria-label="Закрыть уведомление" onClick={() => setToast(null)}><X size={17} /></button>
    </div>}
  </Context.Provider>;
}
