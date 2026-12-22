import { verifyGatewayPayment } from "@/lib/funding";

// A notification only triggers an authenticated status lookup. Its amount, metadata
// and claimed result are never used for settlement.
export async function POST(request: Request) {
  if (!process.env.YOOKASSA_SHOP_ID || !process.env.YOOKASSA_SECRET_KEY) return new Response(null, { status: 404 });
  const payload = await request.json().catch(() => null);
  if (payload?.type !== "notification" || !["payment.succeeded", "payment.canceled"].includes(payload.event) ||
      typeof payload.object?.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(payload.object.id)) {
    return new Response(null, { status: 400 });
  }
  try {
    await verifyGatewayPayment(payload.object.id);
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
