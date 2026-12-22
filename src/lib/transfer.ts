import "server-only";
import { eq, sql } from "drizzle-orm";
import type { db } from "@/db";
import { escrows, topups } from "@/db/schema";
import { MarketError } from "./session";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Both manual funding paths reconcile against the same bank statement. Serialize
// just the given reference so a concurrent top-up and order cannot share a receipt.
export async function bankReference(tx: Tx, reference?: string) {
  const id = reference?.normalize("NFKC").trim().toUpperCase().replace(/\s/g, "");
  if (!id || id.length < 5 || id.length > 128) throw new MarketError("Введите номер банковской операции из выписки.");
  const key = `bank:${id}`;
  await tx.execute(sql`select pg_advisory_xact_lock(13, hashtext(${key}))`);
  const [deposit] = await tx.select({ id: topups.id }).from(topups).where(eq(topups.transactionRef, key));
  const [sale] = await tx.select({ id: escrows.orderId }).from(escrows).where(eq(escrows.transactionRef, key));
  if (deposit || sale) throw new MarketError("Эта банковская операция уже учтена в заказе или пополнении.");
  return key;
}
