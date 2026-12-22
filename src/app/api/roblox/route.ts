import { searchModes } from "@/lib/roblox";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const term = (params.get("q") ?? "").trim().slice(0, 180);
  const offset = Math.min(100000, Math.max(0, parseInt(params.get("offset") || "0", 10) || 0));
  const page = params.get("page")?.slice(0, 2048) || "";
  const result = await searchModes(term, offset, params.get("source") === "roblox", page);
  return Response.json(result, { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=900" } });
}
