import type { Metadata } from "next";
import { ManagerConsole } from "./panel";
import "./manager.css";

export const metadata: Metadata = { title: "Кабинет менеджера · Lootix", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ManagerPage() {
  return <ManagerConsole configured={!!process.env.LOOTIX_MANAGER_PASSWORD} />;
}
