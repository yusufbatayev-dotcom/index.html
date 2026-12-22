import { z } from "zod";
import { dealKinds } from "./types";

const id = z.string().regex(/^[a-z0-9:-]{1,64}$/);
const topupRef = z.string().regex(/^LT-[0-9A-F]{10}$/);
const mode = { mode: z.string().trim().min(1).max(96).regex(/^[^\u0000-\u001f\u202a-\u202e]+$/u).optional(), placeId: z.string().regex(/^\d{1,18}$/).optional() };
export const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("requestCode"), channel: z.enum(["phone", "email"]), contact: z.string().trim().min(3).max(254), intent: z.enum(["login", "register"]) }),
  z.object({ action: z.literal("verifyCode"), challenge: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("logout") }),
  z.object({ action: z.literal("profile"), name: z.string().trim().min(2).max(28).regex(/^[\p{L}\d ._-]+$/u), avatar: z.number().int().min(0).max(8) }),
  z.object({ action: z.literal("startTopup"), amount: z.number().int().min(10).max(50000) }),
  z.object({ action: z.literal("checkTopup"), ref: topupRef }),
  z.object({ action: z.literal("reportTopup"), ref: topupRef }),
  z.object({ action: z.literal("cancelTopup"), ref: topupRef }),
  z.object({ action: z.literal("favorite"), key: id, save: z.boolean() }),
  z.object({ action: z.literal("buy"), product: id, quantity: z.number().int().min(1).max(20), useBonus: z.boolean(), total: z.number().int().positive() }),
  z.object({ action: z.literal("telegramOrder"), product: id, quantity: z.number().int().min(1).max(20), total: z.number().int().positive() }),
  z.object({ action: z.literal("cancelOrder"), order: z.number().int().positive() }),
  z.object({ action: z.literal("confirmDelivery"), order: z.number().int().positive(), afterDispute: z.number().int().positive().optional() }),
  z.object({ action: z.literal("confirmReceipt"), order: z.number().int().positive(), afterDispute: z.number().int().positive().optional() }),
  z.object({ action: z.literal("openDispute"), order: z.number().int().positive(), reason: z.string().trim().min(5).max(1000) }),
  z.object({ action: z.literal("rate"), order: z.number().int().positive(), rating: z.number().int().min(1).max(5) }),
  z.object({ action: z.literal("create"), currencyAmount: z.number().int().min(1).max(99999999).optional(), editId: z.string().uuid().optional(), photo: z.string().max(440000).optional(), ...mode, category: id, kind: z.enum(dealKinds), title: z.string().trim().min(4).max(94), description: z.string().trim().min(10).max(1200), delivery: z.string().trim().max(1000).refine((s) => !s.length || s.length >= 3), price: z.number().int().min(10).max(50000), art: z.number().int().min(-1).max(9) }),
  z.object({ action: z.literal("deleteListing"), product: z.string().uuid() }),
  z.object({ action: z.literal("publish"), product: z.string().uuid(), publish: z.boolean() }),
  z.object({ action: z.literal("message"), recipient: id, body: z.string().trim().min(1).max(1500) }),
  z.object({ action: z.literal("read"), peer: id }),
]);

export type Action = z.infer<typeof requestSchema>;
