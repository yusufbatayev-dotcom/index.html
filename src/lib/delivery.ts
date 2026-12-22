import "server-only";
import { z } from "zod";
import { MarketError } from "./session";

export type Channel = "email" | "phone";
type Delivery = { channel: Channel; destination: string; code: string; requestId: string; ip: string };

// These values are server-side only. Return just the selected transport names to the manager.
function transportConfig() {
  const from = (process.env.LOOTIX_FROM_EMAIL || process.env.SMTP_FROM || "").trim();
  const port = Number(process.env.SMTP_PORT || "587");
  const smtp = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && Number.isInteger(port) && port > 0 && port < 65536);
  const smtpFrom = from || (z.string().email().safeParse(process.env.SMTP_USER).success ? process.env.SMTP_USER! : "");
  const twilio = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_FROM_NUMBER));
  return {
    from,
    port,
    smtpFrom,
    email: process.env.RESEND_API_KEY && from ? "Resend" : smtp && smtpFrom ? "SMTP" : null,
    phone: process.env.SMSRU_API_ID ? "SMS.RU" : twilio ? "Twilio" : null,
  };
}

export function transportNames() {
  const { email, phone } = transportConfig();
  return { email, phone };
}

export function deliveryOptions() {
  const config = transportNames();
  return { email: !!config.email, phone: !!config.phone };
}

export function checkDelivery(channel: Channel) {
  if (!deliveryOptions()[channel]) {
    throw new MarketError(channel === "email" ? "Отправка писем пока недоступна. Попробуйте другой способ входа или повторите позже." : "Отправка SMS пока недоступна. Попробуйте другой способ входа или повторите позже.");
  }
}

function letter(code: string) {
  const subject = "Ваш код подтверждения Lootix";
  const text = `Код подтверждения Lootix: ${code}.\n\nВведите его на сайте в течение 5 минут. Не передавайте код другим людям, в том числе поддержке. Если вы не запрашивали код, просто проигнорируйте письмо.`;
  // No user input, tracking scripts or remote images in authentication mail.
  const html = `<!doctype html><html lang="ru"><body style="margin:0;background:#101117;font:16px Arial,sans-serif;color:#fafaff"><div style="max-width:450px;margin:0 auto;padding:34px 20px"><div style="font-size:26px;font-weight:800;color:#bb9aff;letter-spacing:-1px">Lootix</div><div style="background:#1c1d29;border-radius:20px;padding:25px;margin-top:20px"><h1 style="font-size:22px;margin:0 0 16px;color:#fff">Код подтверждения</h1><p style="line-height:1.55;color:#d5d5e2">Введите код на сайте Lootix в течение 5 минут.</p><div dir="ltr" style="border-radius:12px;background:#382960;color:#fff;font-weight:bold;font-size:32px;text-align:center;letter-spacing:7px;padding:18px 8px">${code}</div><p style="line-height:1.5;color:#d5d5e2;font-size:14px;margin-bottom:0">Не сообщайте код никому, даже сотруднику поддержки.</p></div><p style="font-size:13px;color:#aaaabd;line-height:1.5">Если вы не запрашивали код, просто проигнорируйте это письмо.</p></div></body></html>`;
  return { subject, text, html };
}

async function post(url: string, body: BodyInit, headers?: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000), headers, body,
  });
  if (!response.ok) throw new Error("Delivery gateway did not accept the request");
  return response.json();
}

async function sendMail({ destination, code, requestId }: Delivery) {
  const config = transportConfig();
  const message = letter(code);
  if (config.email === "Resend") {
    const accepted = await post("https://api.resend.com/emails", JSON.stringify({
      from: config.from, to: [destination], ...message,
    }), {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json", "Idempotency-Key": `lootix/${requestId}`,
    });
    if (!accepted?.id) throw new Error("No email receipt");
    return;
  }
  if (config.email !== "SMTP") throw new Error("Missing email configuration");
  const { default: nodemailer } = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: config.port, secure: config.port === 465, requireTLS: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 6000, greetingTimeout: 5000, socketTimeout: 9000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const result = await transport.sendMail({ from: config.smtpFrom, to: destination, ...message });
    if (!result.accepted.length) throw new Error("SMTP recipient not accepted");
  } finally { transport.close(); }
}

async function sendSms({ destination, code, ip }: Delivery) {
  // Keep the Cyrillic body within a single Unicode SMS segment.
  const body = `${code} — код Lootix. Действует 5 минут. Никому не сообщайте.`;
  const { phone } = transportNames();
  if (phone === "SMS.RU") {
    const to = destination.slice(1);
    const result = await post("https://sms.ru/sms/send", new URLSearchParams({
      api_id: process.env.SMSRU_API_ID!, to, json: "1", msg: body,
      ...(ip ? { ip } : {}), ...(process.env.SMSRU_SENDER ? { from: process.env.SMSRU_SENDER } : {}),
    }));
    if (result?.status !== "OK" || result?.sms?.[to]?.status !== "OK") throw new Error("No SMS receipt");
    return;
  }
  if (phone !== "Twilio") throw new Error("Missing SMS configuration");
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID;
  const data = new URLSearchParams({ To: destination, Body: body });
  if (service) data.set("MessagingServiceSid", service);
  else data.set("From", process.env.TWILIO_FROM_NUMBER!);
  const response = await post(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, data, {
    Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
  });
  if (!response?.sid || !["accepted", "queued", "sending", "sent", "delivered"].includes(response.status)) throw new Error("SMS rejected");
}

export async function deliverCode(delivery: Delivery) {
  checkDelivery(delivery.channel);
  try {
    if (delivery.channel === "email") await sendMail(delivery);
    else await sendSms(delivery);
  } catch {
    // Never surface provider response bodies, credentials, recipients or raw codes.
    throw new MarketError(delivery.channel === "email" ? "Не удалось отправить письмо. Проверьте адрес и повторите позже." : "Не удалось отправить SMS. Проверьте номер и повторите позже.");
  }
}
