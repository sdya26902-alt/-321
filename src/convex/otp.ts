import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * DEMO MODE ONLY — returns the latest active OTP code for a phone so the flow
 * can be tested without an SMS gateway. Only demo-channel deliveries are
 * returned (sms/whatsapp codes are hashed and never readable). Gated by the
 * `demoMode` setting (enabled by the seed data). Remove this query entirely
 * once a real SMS/WhatsApp provider is connected.
 */
export const getDemoOtp = query({
  args: { phone: v.string() },
  handler: async (ctx, { phone }) => {
    const setting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "demoMode"))
      .first();
    if (setting?.value !== true) return null;
    const delivery = await ctx.db
      .query("otp_deliveries")
      .withIndex("by_phone", (q) => q.eq("phone", phone))
      .order("desc")
      .first();
    if (delivery === null) return null;
    if (delivery.channel !== "demo") return null; // hashed codes are not exposed
    if (delivery.consumed || delivery.expiresAt < Date.now()) return null;
    return { code: delivery.code ?? null, expiresAt: delivery.expiresAt };
  },
});

/**
 * Legacy OTP delivery recorder (kept for compatibility with older flows).
 * Prefer `messaging.deliverOtp`, which applies rate limiting + hashing.
 */
export const recordDelivery = mutation({
  args: {
    phone: v.string(),
    code: v.string(),
    channel: v.union(v.literal("demo"), v.literal("sms"), v.literal("whatsapp")),
    expiresAt: v.number(),
    deliveredAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("otp_deliveries", {
      phone: args.phone,
      code: args.channel === "demo" ? args.code : undefined,
      codeHash: args.channel === "demo" ? undefined : args.code,
      channel: args.channel,
      status: args.channel === "demo" ? "delivered" : "sent",
      expiresAt: args.expiresAt,
      deliveredAt: args.deliveredAt,
      consumed: false,
    });
  },
});
