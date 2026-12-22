import { isJsonRequest } from "@/lib/request-format";
import { requestSchema } from "@/lib/requests";
import { changeSession, createGuest, MarketError, sessionMember } from "@/lib/session";
import { checkDelivery } from "@/lib/delivery";
import { acceptChallenge, issueChallenge } from "@/lib/verification";
import { snapshot } from "@/lib/snapshot";
import { applyChange } from "@/lib/transactions";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  return json({ data: await snapshot(await sessionMember()) });
}

export async function POST(request: Request) {
  if (!isJsonRequest(request)) return json({ error: "Для этого действия требуется JSON." }, 415);
  try {
    const body = await request.text();
    if (body.length > 460000) return json({ error: "Запрос слишком большой." }, 413);
    const payload = JSON.parse(body);
    const result = requestSchema.safeParse(payload);
    if (!result.success) return json({ error: "Проверьте правильность заполнения полей." }, 400);
    const input = result.data;
    if (input.action === "requestCode") checkDelivery(input.channel);
    let viewer = await sessionMember();
    // For a new in-browser session set the HttpOnly cookie first. Do not perform
    // a customer action unless that browser sends it back, especially for payments.
    if (!viewer && payload.sessionCheck === "required" && input.action !== "logout") {
      return json({ sessionUnavailable: true, error: "Браузер не сохранил профиль. Откройте сайт в отдельной вкладке и разрешите cookies." }, 409);
    }
    if (!viewer && payload.sessionCheck === "start" && input.action !== "logout") {
      await changeSession(await createGuest(), request);
      return json({ sessionStarted: true });
    }
    let extra = {};
    if (input.action === "logout") {
      viewer = null;
      await changeSession(null, request);
    } else {
      if (!viewer) {
        viewer = await createGuest();
        await changeSession(viewer, request);
      }
      if (input.action === "requestCode") {
        extra = { challenge: await issueChallenge(viewer, input, request) };
      } else if (input.action === "verifyCode") {
        const verified = await acceptChallenge(viewer, input.challenge, input.code);
        viewer = verified.accountId;
        extra = { created: verified.created };
        await changeSession(viewer, request);
      } else {
        const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host") || new URL(request.url).host;
        const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" || request.url.startsWith("https:") ? "https" : "http";
        extra = await applyChange(viewer, input, `${protocol}://${host}`);
      }
    }
    return json({ data: await snapshot(viewer), ...extra });
  } catch (error) {
    if (error instanceof MarketError) return json({ error: error.message }, 400);
    if (error instanceof SyntaxError) return json({ error: "Неверный формат данных." }, 400);
    const cause = (error as { cause?: { code?: string } })?.cause;
    if (cause?.code === "23505") return json({ error: "Этот контакт уже зарегистрирован. Попробуйте войти." }, 409);
    console.error("Market request failed", cause?.code ?? "unknown error");
    return json({ error: "Не удалось выполнить операцию. Попробуйте ещё раз." }, 500);
  }
}
