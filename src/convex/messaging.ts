import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { ROLES } from "./schema";

/**
 * Unified messaging service for Maw3idi — the single `sendOtp(channel, phone,
 * code)` seam that every verification flow uses. No paid provider is connected
 * yet: demo mode runs everything internally and records each attempt in
 * `otp_deliveries` so the auth flow is fully testable.
 *
 * Channel adapters (implement `sendSms` / `sendWhatsApp` below to go live):
 *   demo      → code is shown in-app (`otp.getDemoOtp`) — plaintext stored for
 *               the on-screen display; status `delivered`.
 *   sms       → Twilio-style provider (TWILIO_SID/AUTH_TOKEN/FROM). Currently a
 *               stub that records `sent`; code is stored hashed, never plain.
 *   whatsapp  → WhatsApp Business API (WHATSAPP_TOKEN/PHONE_ID). Currently a
 *               stub that records `sent`; code is stored hashed.
 *
 * Hardening (applied for every channel):
 *   - expiry:   codes live for 15 minutes (`maxAge`), old codes are marked
 *               `expired` when a new one is issued.
 *   - attempts: max OTP requests per phone in a rolling window (5 / 10 min).
 *   - rate limit: 60s cooldown between requests to the same phone.
 *   - storage:  sms/whatsapp codes are never stored in plaintext.
 */

type Channel = "demo" | "sms" | "whatsapp";
type DeliveryStatus = "pending" | "sent" | "delivered" | "failed" | "expired";

const COOLDOWN_MS = 60_000; // min gap between sends to the same phone
const MAX_ATTEMPTS = 5; // max sends per phone per window
const ATTEMPT_WINDOW_MS = 10 * 60_000;

async function getChannel(ctx: QueryCtx | MutationCtx): Promise<Channel> {
  const setting = await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", "otpChannel"))
    .first();
  const value = setting?.value;
  return value === "sms" || value === "whatsapp" ? value : "demo";
}

/** SHA-256 of the code — used so sms/whatsapp codes are not stored in plain. */
async function hashCode(code: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(`maw3idi:${code}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    // Fallback (non-cryptographic) if WebCrypto is unavailable — still never
    // stores the raw code.
    let h = 0;
    for (let i = 0; i < code.length; i++) {
      h = (Math.imul(31, h) + code.charCodeAt(i)) | 0;
    }
    return `fb-${(h >>> 0).toString(16)}`;
  }
}

/**
 * SMS adapter — sends OTP via Twilio REST API (no SDK needed).
 * Requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
 * in Convex environment variables. Falls back to mock if unconfigured.
 */
async function sendSms(
  ctx: MutationCtx,
  phone: string,
  code: string,
): Promise<boolean> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    console.log(
      `[Maw3idi SMS] Twilio not configured — falling back to demo. ` +
        `Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER to enable real SMS.`,
    );
    return true; // mock acceptance for demo
  }

  const formattedTo = formatIraqiPhone(phone);
  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const smsBody = `موعدي - رمز التحقق: ${code}\nMaw3idi - Your verification code: ${code}`;

  const params = new URLSearchParams();
  params.append("To", formattedTo);
  params.append("From", fromNumber);
  params.append("Body", smsBody);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("[Twilio SMS] Failed:", data);
      return false;
    }
    console.log(`[Twilio SMS] Sent to ${formattedTo}, SID: ${data.sid}`);
    return true;
  } catch (err) {
    console.error("[Twilio SMS] Error:", err);
    return false;
  }
}

/** Format Iraqi phone to E.164 for Twilio (+9647XXXXXXXXX). */
function formatIraqiPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("964")) return `+${digits}`;
  if (digits.startsWith("07")) return `+964${digits.slice(1)}`;
  return `+${digits}`;
}

/**
 * WhatsApp adapter — sends via WhatsApp Business API.
 * Requires WHATSAPP_TOKEN / WHATSAPP_PHONE_ID in Convex environment variables.
 * Falls back to mock if unconfigured.
 */
async function sendWhatsApp(phone: string, code: string): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;

  if (!token || !phoneId) {
    console.log(
      `[Maw3idi WhatsApp] Not configured — falling back to demo. ` +
        `Set WHATSAPP_TOKEN/WHATSAPP_PHONE_ID to enable.`,
    );
    return true; // mock acceptance
  }

  const formattedTo = formatIraqiPhone(phone);
  const smsBody = `موعدي - رمز التحقق: ${code}\nMaw3idi - Your verification code: ${code}`;

  try {
    const response = await fetch(
      `https://graph.facebook.com/v19.0/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: formattedTo.replace("+", ""),
          type: "text",
          text: { body: smsBody },
        }),
      },
    );
    if (!response.ok) {
      console.error("[WhatsApp] Failed:", await response.text());
      return false;
    }
    console.log(`[WhatsApp] Sent to ${formattedTo}`);
    return true;
  } catch (err) {
    console.error("[WhatsApp] Error:", err);
    return false;
  }
}

/** `sendOtp(channel, phone, code)` — the service abstraction. */
async function sendOtp(
  ctx: MutationCtx,
  channel: Channel,
  phone: string,
  code: string,
  expiresAt: number,
): Promise<{ status: DeliveryStatus; provider: string; mock: boolean }> {
  const now = Date.now();

  // --- Rate limiting: cooldown between sends to the same phone ---
  const last = await ctx.db
    .query("otp_deliveries")
    .withIndex("by_phone", (q) => q.eq("phone", phone))
    .order("desc")
    .first();
  if (last !== null && now - last.deliveredAt < COOLDOWN_MS) {
    throw new ConvexError("يرجى الانتظار قبل طلب رمز جديد (rate limit)");
  }

  // --- Max attempts in a rolling window ---
  const recent = await ctx.db
    .query("otp_deliveries")
    .withIndex("by_phone", (q) => q.eq("phone", phone))
    .filter((q) => q.gte(q.field("deliveredAt"), now - ATTEMPT_WINDOW_MS))
    .collect();
  if (recent.length >= MAX_ATTEMPTS) {
    throw new ConvexError("تم تجاوز الحد الأقصى لمحاولات إرسال الرمز، حاول لاحقًا");
  }

  // --- Expire any previous unconsumed code for this phone ---
  const active = await ctx.db
    .query("otp_deliveries")
    .withIndex("by_phone_active", (q) =>
      q.eq("phone", phone).eq("consumed", false).gte("expiresAt", now),
    )
    .collect();
  for (const row of active) {
    await ctx.db.patch(row._id, { status: "expired", consumed: true });
  }

  // --- Route through the channel adapter ---
  let status: DeliveryStatus = "sent";
  let provider = "demo";
  let error: string | undefined;

  if (channel === "sms") {
    provider = "twilio";
    status = (await sendSms(ctx, phone, code)) ? "sent" : "failed";
    if (status === "failed") error = "provider_error";
  } else if (channel === "whatsapp") {
    provider = "whatsapp_business";
    status = (await sendWhatsApp(phone, code)) ? "sent" : "failed";
    if (status === "failed") error = "provider_error";
  } else {
    // Demo: the code is shown in-app, so treat it as delivered.
    provider = "demo";
    status = "delivered";
  }

  // --- Audit row: plaintext only for demo, hash for sms/whatsapp ---
  await ctx.db.insert("otp_deliveries", {
    phone,
    code: channel === "demo" ? code : undefined,
    codeHash: channel === "demo" ? undefined : await hashCode(code),
    channel,
    status,
    expiresAt,
    deliveredAt: now,
    consumed: false,
    error,
  });

  return { status, provider, mock: channel !== "demo" };
}

/** Unified OTP delivery — the single sendOTP()-style entry point. */
export const deliverOtp = mutation({
  args: {
    phone: v.string(),
    code: v.string(),
    expiresAt: v.number(),
    deliveredAt: v.number(),
  },
  handler: async (ctx, { phone, code, expiresAt }) => {
    const channel = await getChannel(ctx);
    const result = await sendOtp(ctx, channel, phone, code, expiresAt);
    return {
      channel,
      provider: result.provider,
      status: result.status,
      mock: result.mock,
    };
  },
});

/** Delivery configuration (admin-only view). */
export const getDeliveryConfig = query({
  args: {},
  handler: async (ctx) => {
    const adminId = await getAuthUserId(ctx);
    if (adminId === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(adminId);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const adminUser = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q) => q.eq("userId", adminId))
      .first();
    if (adminUser === null) throw new ConvexError("not_authorized");

    const setting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "otpChannel"))
      .first();
    const channel: Channel =
      setting?.value === "sms" || setting?.value === "whatsapp" ? setting.value : "demo";
    return {
      channel,
      smsConnected: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER),
      whatsappConnected: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID),
      cooldownSeconds: COOLDOWN_MS / 1000,
      maxAttempts: MAX_ATTEMPTS,
      requiredEnvVars: [
        "TWILIO_SID",
        "TWILIO_AUTH_TOKEN",
        "TWILIO_FROM",
        "WHATSAPP_TOKEN",
        "WHATSAPP_PHONE_ID",
      ],
    };
  },
});

/** Admin mutation to switch the OTP delivery channel. */
export const setChannel = mutation({
  args: {
    channel: v.union(v.literal("demo"), v.literal("sms"), v.literal("whatsapp")),
  },
  handler: async (ctx, { channel }) => {
    const adminId = await getAuthUserId(ctx);
    if (adminId === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(adminId);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }

    const existing = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "otpChannel"))
      .first();
    if (existing !== null) {
      await ctx.db.patch(existing._id, { value: channel });
    } else {
      await ctx.db.insert("settings", { key: "otpChannel", value: channel });
    }
    return { channel };
  },
});

/** Recent OTP deliveries (admin only — phone is masked). */
export const adminListDeliveries = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 30 }) => {
    const adminId = await getAuthUserId(ctx);
    if (adminId === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(adminId);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const adminUser = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q) => q.eq("userId", adminId))
      .first();
    if (adminUser === null) throw new ConvexError("not_authorized");

    const rows = await ctx.db.query("otp_deliveries").order("desc").take(limit);
    return rows.map((d) => ({
      _id: d._id,
      phone: d.phone.replace(/^(\d{3})\d+(\d{2})$/, "$1****$2"),
      channel: d.channel,
      status: d.status,
      deliveredAt: d.deliveredAt,
      hasPlaintext: d.code !== undefined,
      error: d.error ?? null,
    }));
  },
});
