import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import {
  internalQuery,
  mutation,
  query,
  MutationCtx,
  QueryCtx,
} from "./_generated/server";
import { ROLES } from "./schema";

/**
 * Payment Service abstraction for Maw3idi.
 *
 * A `PaymentProvider` implements a unified interface so new gateways (Zain
 * Cash, Mastercard/Visa via a card gateway, any other Iraqi-friendly provider)
 * can be plugged in without rebuilding the booking flow:
 *
 *   createPayment     → start a payment for an appointment
 *   verifyPayment     → confirm a payment server-side (never trust the client)
 *   refundPayment     → reverse a paid payment
 *   getPaymentStatus  → query current provider state
 *
 * IMPORTANT — nothing is wired to a real gateway yet:
 *  - Each provider has a mode: "off" (unavailable → UI shows "غير متاح حاليًا")
 *    or "mock" (an EXPLICITLY labeled test simulation, never a real charge).
 *  - Credentials are read from environment variables / the Keys tab (never
 *    hard-coded, never logged). No CVV / PIN / card numbers are ever collected
 *    or stored anywhere in this system.
 */

export type ProviderId = "zaincash" | "mastercard" | "visa";
export type ProviderMode = "off" | "mock";

export interface CreatePaymentInput {
  amount: number; // IQD
  currency: string; // "IQD"
  reference: string; // our reference (PAY-…)
  description: string;
  userId: string;
  appointmentId: string;
}
export interface CreatePaymentResult {
  transactionId: string | null;
  checkoutUrl: string | null; // provider-hosted checkout (real gateways)
  mock: boolean;
}

export interface VerifyPaymentInput {
  reference: string;
  transactionId?: string;
}
export interface VerifyPaymentResult {
  status: "paid" | "pending" | "failed";
  transactionId: string | null;
  mock: boolean;
}

export interface RefundPaymentInput {
  reference: string;
  transactionId?: string;
  amount?: number;
}
export interface RefundPaymentResult {
  refundReference: string | null;
  mock: boolean;
}

export interface GetPaymentStatusInput {
  reference: string;
  transactionId?: string;
}
export interface GetPaymentStatusResult {
  status: "unpaid" | "pending" | "paid" | "failed" | "refunded" | "cancelled";
  transactionId: string | null;
  mock: boolean;
}

export interface PaymentProvider {
  id: ProviderId;
  name: string;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult>;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
  getPaymentStatus(input: GetPaymentStatusInput): Promise<GetPaymentStatusResult>;
}

// ---------------------------------------------------------------------------
// Availability config — stored in `settings` (key "paymentProviders").
// Modes: "off" (default → UI disables the option) | "mock" (test simulation).
// Real-mode wiring happens in paymentAdapters.ts with credentials from env.
// ---------------------------------------------------------------------------

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  zaincash: "Zain Cash",
  mastercard: "Mastercard",
  visa: "Visa",
};

/** Env var names a real integration would need (Keys tab). */
export const PROVIDER_ENV_VARS: Record<ProviderId, string[]> = {
  zaincash: ["ZAINCASH_API_KEY", "ZAINCASH_MERCHANT_ID"],
  mastercard: ["CARD_GATEWAY_SECRET"],
  visa: ["CARD_GATEWAY_SECRET"],
};

export async function getProviderConfig(
  ctx: QueryCtx | MutationCtx,
): Promise<Record<ProviderId, ProviderMode>> {
  const setting = await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", "paymentProviders"))
    .first();
  const value = (setting?.value ?? {}) as Partial<Record<ProviderId, ProviderMode>>;
  return {
    zaincash: value.zaincash === "mock" ? "mock" : "off",
    mastercard: value.mastercard === "mock" ? "mock" : "off",
    visa: value.visa === "mock" ? "mock" : "off",
  };
}

// ---------------------------------------------------------------------------
// Mock provider — explicitly labeled test simulation. Never charges anything.
// Real providers replace these implementations in paymentAdapters.ts using
// credentials from environment variables only.
// ---------------------------------------------------------------------------

function mockTxnId(prefix: string): string {
  const suffix = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `MOCK-${prefix}-${suffix}`;
}

function makeMockProvider(id: ProviderId): PaymentProvider {
  return {
    id,
    name: PROVIDER_NAMES[id],
    async createPayment({ reference }) {
      // Simulate a checkout; a real gateway would return a redirect URL here.
      return { transactionId: mockTxnId(id.toUpperCase()), checkoutUrl: null, mock: true };
    },
    async verifyPayment() {
      return { status: "paid", transactionId: mockTxnId(id.toUpperCase()), mock: true };
    },
    async refundPayment() {
      return { refundReference: `REF-${mockTxnId(id.toUpperCase())}`, mock: true };
    },
    async getPaymentStatus() {
      return { status: "pending", transactionId: null, mock: true };
    },
  };
}

export const PROVIDERS: Record<ProviderId, PaymentProvider> = {
  zaincash: makeMockProvider("zaincash"),
  mastercard: makeMockProvider("mastercard"),
  visa: makeMockProvider("visa"),
};

// ---------------------------------------------------------------------------
// Public queries / admin mutations
// ---------------------------------------------------------------------------

/** Provider availability for the booking UI (public — no sensitive data). */
export const paymentProviders = query({
  args: {},
  handler: async (ctx) => {
    const config = await getProviderConfig(ctx);
    return (Object.keys(config) as ProviderId[]).map((id) => ({
      id,
      name: PROVIDER_NAMES[id],
      available: config[id] === "mock",
      mode: config[id],
      requiredEnvVars: PROVIDER_ENV_VARS[id],
    }));
  },
});

/**
 * Webhook shared-secret (admin-set in settings). null until a provider is
 * connected — the webhook route rejects requests with 401 while unset.
 */
export const getWebhookSecret = internalQuery({
  args: {},
  handler: async (ctx) => {
    const setting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "paymentWebhookSecret"))
      .first();
    return typeof setting?.value === "string" && setting.value.length > 0
      ? setting.value
      : null;
  },
});

/** Admin: switch a provider between off / mock (test). Real wiring later. */
export const adminSetProviderMode = mutation({
  args: {
    provider: v.union(
      v.literal("zaincash"),
      v.literal("mastercard"),
      v.literal("visa"),
    ),
    mode: v.union(v.literal("off"), v.literal("mock")),
  },
  handler: async (ctx, { provider, mode }) => {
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

    const config = await getProviderConfig(ctx);
    config[provider] = mode;
    const setting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "paymentProviders"))
      .first();
    if (setting === null) {
      await ctx.db.insert("settings", { key: "paymentProviders", value: config });
    } else {
      await ctx.db.patch(setting._id, { value: config });
    }
    await ctx.db.insert("audit_logs", {
      adminId,
      action: "setProviderMode",
      targetType: "payments",
      targetId: provider,
      details: `${provider}=${mode}`,
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});
