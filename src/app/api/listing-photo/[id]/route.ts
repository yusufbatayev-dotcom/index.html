import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { listingImages, listings, orders } from "@/db/schema";
import { sessionMember } from "@/lib/session";
import { isMemberId } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isMemberId(id)) return new Response(null, { status: 404 });
  const viewer = await sessionMember();
  const [image] = await db.select({ encoded: listingImages.webp }).from(listingImages)
    .innerJoin(listings, eq(listings.id, listingImages.listing))
    .leftJoin(orders, and(eq(orders.product, id), eq(orders.buyer, viewer || "00000000-0000-0000-0000-000000000000")))
    .where(and(eq(listingImages.listing, id), or(eq(listings.state, "active"), viewer ? eq(listings.seller, viewer) : undefined, viewer ? eq(orders.buyer, viewer) : undefined)))
    .limit(1);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(image.encoded, "base64")), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
