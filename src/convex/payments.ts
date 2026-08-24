import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  MutationCtx,
  QueryCtx,
} from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { setCommissionStatusForAppointment } from "./commissions";
import { getProviderConfig, PROVIDERS, type ProviderId } from "./payment";
import { notify, requireRole } from "./lib/helpers";
import {
  COMMISSION_STATUS,
  NOTIFICATION_TYPE,
  PAYMENT_METHOD,
  PAYMENT_PROVIDER,
  PAYMENT_STATUS,
  ROLES,
} from "./schema";

export const paymentMethodValidator = v.union(
  v.literal(PAYMENT_METHOD.CASH),
  v.literal(PAYMENT_METHOD.ZAIN_CASH),
  v.literal(PAYMENT_METHOD.CARD),
);
export const paymentProviderValidator = v.union(
  v.literal(PAYMENT_PROVIDER.ZAINCASH),
  v.literal(PAYMENT_PROVIDER.MASTERCARD),
  v.literal(PAYMENT_PROVIDER.VISA),
);

/** True when the signed-in user is a verified platform admin. */
async function isAdmin(ctx: QueryCtx | MutationCtx): Promise<boolean> {
  const id = await getAuthUserId(ctx);
  if (id === null) return false;
  const user = await ctx.db.get(id);
  if (user === null || user.role !== ROLES.ADMIN) return false;
  const adminUser = await ctx.db
    .query("admin_users")
    .withIndex("by_user", (q) => q.eq("userId", id))
    .first();
  return adminUser !== null;
}

const PAYMENT_REFERENCE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Unique payment reference like PAY-7F3K2A. */
function genPaymentReference(): string {
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += PAYMENT_REFERENCE_ALPHABET[Math.floor(Math.random() * PAYMENT_REFERENCE_ALPHABET.length)];
  }
  return `PAY-${suffix}`;
}

function isPaidStatus(status: string | undefined): boolean {
  return status === "paid" || status === "paid_at_clinic" || status === "paid_online";
}

/**
 * Patient starts an online payment for one of their appointments.
 *
 * - Only works when the provider is available (mock mode for testing; real
 *   gateways later). Otherwise throws provider_not_connected and the UI shows
 *   "غير متاح حاليًا".
 * - Idempotent: reusing the same appointment+provider returns the existing
 *   pending payment instead of creating a duplicate.
 * - NEVER trusts the client: success is only applied by `verifyPayment` /
 *   the provider webhook, both of which run server-side.
 */
export const initiateOnlinePayment = mutation({
  args: {
    appointmentId: v.id("appointments"),
    provider: v.union(
      v.literal("zaincash"),
      v.literal("mastercard"),
      v.literal("visa"),
    ),
  },
  handler: async (ctx, { appointmentId, provider }) => {
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const appt = await ctx.db.get(appointmentId);
    if (appt === null) throw new ConvexError("not_found");
    if (appt.patientId !== auth.user._id) throw new ConvexError("not_authorized");
    if (
      appt.status === "completed" ||
      appt.status === "cancelled" ||
      appt.status === "no_show"
    ) {
      throw new ConvexError("invalid_input");
    }

    const config = await getProviderConfig(ctx);
    if (config[provider] !== "mock") throw new ConvexError("provider_not_connected");

    // Idempotency — reuse an existing pending payment for this appointment.
    const existing = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .collect();
    const pending = existing.find((p) => p.status === "pending" && p.provider === provider);
    if (pending !== undefined) {
      return {
        paymentId: pending._id,
        reference: pending.reference ?? null,
        transactionId: pending.transactionId ?? null,
        mock: true,
        existing: true,
      };
    }

    const reference = genPaymentReference();
    const created = await PROVIDERS[provider].createPayment({
      amount: appt.fee,
      currency: "IQD",
      reference,
      description: `Appointment ${appt.bookingNumber}`,
      userId: auth.user._id,
      appointmentId,
    });

    const now = Date.now();
    const paymentId = await ctx.db.insert("payments", {
      appointmentId,
      userId: auth.user._id,
      patientId: auth.user._id,
      doctorId: appt.doctorId,
      amount: appt.fee,
      currency: "IQD",
      method: provider === "zaincash" ? PAYMENT_METHOD.ZAIN_CASH : PAYMENT_METHOD.CARD,
      provider,
      status: "pending",
      reference,
      transactionId: created.transactionId ?? undefined,
      metadata: { mock: created.mock },
      createdAt: now,
    });

    await ctx.db.patch(appt._id, {
      paymentStatus: PAYMENT_STATUS.PENDING,
      paymentMethod: provider === "zaincash" ? PAYMENT_METHOD.ZAIN_CASH : PAYMENT_METHOD.CARD,
      paymentProvider: provider,
      paymentReference: reference,
      updatedAt: now,
    });

    return {
      paymentId,
      reference,
      transactionId: created.transactionId,
      mock: created.mock,
      existing: false,
    };
  },
});

/**
 * Server-side payment verification (patient or admin). Calls the provider to
 * confirm the payment — the frontend result is never trusted on its own.
 * Idempotent: an already-paid payment is returned as-is.
 */
export const verifyPayment = mutation({
  args: { paymentId: v.id("payments") },
  handler: async (ctx, { paymentId }) => {
    const auth = await requireRole(ctx, [ROLES.PATIENT, ROLES.ADMIN]);
    const payment = await ctx.db.get(paymentId);
    if (payment === null) throw new ConvexError("not_found");
    const appt = await ctx.db.get(payment.appointmentId);
    if (appt === null) throw new ConvexError("not_found");

    const isPatientOwner = payment.patientId === auth.user._id;
    const isAdmin =
      auth.user.role === ROLES.ADMIN &&
      (await ctx.db
        .query("admin_users")
        .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
        .first()) !== null;
    if (!isPatientOwner && !isAdmin) throw new ConvexError("not_authorized");

    // Idempotency: never process the same payment twice.
    if (payment.status === "paid") return { status: "paid", idempotent: true };
    // A dead payment (voided by cancellation, failed, refunded, admin-cancelled)
    // must never be resurrected to paid by a later verification call.
    if (
      payment.status === "failed" ||
      payment.status === "cancelled" ||
      payment.status === "refunded"
    ) {
      throw new ConvexError("invalid_input");
    }
    // A cancelled / no-show appointment can never be paid.
    if (appt.status === "cancelled" || appt.status === "no_show") {
      throw new ConvexError("invalid_input");
    }

    const providerId = (payment.provider ?? "zaincash") as ProviderId;
    const config = await getProviderConfig(ctx);
    if (config[providerId] !== "mock") throw new ConvexError("provider_not_connected");

    const verified = await PROVIDERS[providerId].verifyPayment({
      reference: payment.reference ?? "",
      transactionId: payment.transactionId,
    });

    if (verified.status === "paid") {
      const now = Date.now();
      await ctx.db.patch(payment._id, {
        status: "paid",
        transactionId: verified.transactionId ?? payment.transactionId,
        paidAt: now,
        metadata: { ...(payment.metadata as Record<string, unknown> | undefined), verifiedMock: true },
      });
      await ctx.db.patch(appt._id, {
        paymentStatus: PAYMENT_STATUS.PAID,
        paidAt: now,
        paymentReference: payment.reference ?? undefined,
        updatedAt: now,
      });
      if (appt.status === "completed") {
        await setCommissionStatusForAppointment(ctx, appt._id, COMMISSION_STATUS.EARNED);
      }
      await notify(
        ctx,
        appt.patientId,
        NOTIFICATION_TYPE.PAYMENT_RECORDED,
        {
          ar: "تم تأكيد دفع موعدك إلكترونيًا ✅",
          en: "Your online payment was confirmed ✅",
          ku: "پارەدانی ئۆنلاینی ڕاهێنانەکەت پشتڕاستکرایەوە ✅",
        },
        `/appointments/${appt._id}`,
        appt._id,
      );
      return { status: "paid", idempotent: false };
    }

    if (verified.status === "failed") {
      await ctx.db.patch(payment._id, { status: "failed" });
      await ctx.db.patch(appt._id, {
        paymentStatus: PAYMENT_STATUS.FAILED,
        updatedAt: Date.now(),
      });
      return { status: "failed", idempotent: false };
    }

    return { status: "pending", idempotent: false };
  },
});

/** Admin cancels an abandoned pending payment (no charge happens). */
export const cancelPayment = mutation({
  args: { paymentId: v.id("payments") },
  handler: async (ctx, { paymentId }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const payment = await ctx.db.get(paymentId);
    if (payment === null) throw new ConvexError("not_found");
    if (payment.status !== "pending") throw new ConvexError("invalid_input");
    const appt = await ctx.db.get(payment.appointmentId);
    await ctx.db.patch(payment._id, { status: "cancelled" });
    if (appt !== null) {
      await ctx.db.patch(appt._id, {
        paymentStatus: PAYMENT_STATUS.UNPAID,
        updatedAt: Date.now(),
      });
    }
    return { ok: true };
  },
});

/**
 * Applies a verified webhook update. INTERNAL ONLY — called by the HTTP
 * webhook route after signature verification. Idempotent: a payment already
 * marked paid is never processed again (no duplicate payment/commission).
 */
export const applyWebhookPayment = internalMutation({
  args: {
    reference: v.string(),
    transactionId: v.optional(v.string()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, { reference, transactionId, status }) => {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_reference", (q) => q.eq("reference", reference))
      .first();
    if (payment === null) throw new ConvexError("not_found");
    if (payment.status === "paid") return { status: "already_processed" };
    const appt = await ctx.db.get(payment.appointmentId);
    if (appt === null) throw new ConvexError("not_found");

    const providerStatus = status ?? "paid";
    if (providerStatus === "paid") {
      const now = Date.now();
      await ctx.db.patch(payment._id, {
        status: "paid",
        transactionId: transactionId ?? payment.transactionId,
        paidAt: now,
        metadata: { ...(payment.metadata as Record<string, unknown> | undefined), webhookVerified: true },
      });
      await ctx.db.patch(appt._id, {
        paymentStatus: PAYMENT_STATUS.PAID,
        paidAt: now,
        paymentReference: payment.reference ?? undefined,
        updatedAt: now,
      });
      if (appt.status === "completed") {
        await setCommissionStatusForAppointment(ctx, appt._id, COMMISSION_STATUS.EARNED);
      }
      await notify(
        ctx,
        appt.patientId,
        NOTIFICATION_TYPE.PAYMENT_RECORDED,
        {
          ar: "تم تأكيد دفع موعدك إلكترونيًا ✅",
          en: "Your online payment was confirmed ✅",
          ku: "پارەدانی ئۆنلاینی ڕاهێنانەکەت پشتڕاستکرایەوە ✅",
        },
        `/appointments/${appt._id}`,
        appt._id,
      );
      return { status: "paid" };
    }
    if (providerStatus === "failed") {
      await ctx.db.patch(payment._id, { status: "failed" });
      await ctx.db.patch(appt._id, { paymentStatus: PAYMENT_STATUS.FAILED, updatedAt: Date.now() });
      return { status: "failed" };
    }
    return { status: "pending" };
  },
});

/**
 * Record a payment as received for an appointment.
 *
 * Allowed actors (RBAC): the doctor who owns the appointment, or an admin.
 * Sets the appointment to `paid`, stamps `paidAt` + `paidById`, and upserts a
 * row in the `payments` table with the method/provider/reference.
 *
 * When the appointment was booked with an online method (zain_cash / card) the
 * payment record already exists in `pending` — this flips it to `paid` once the
 * gateway confirms (or once the clinic confirms a manual settlement).
 */
export const recordPayment = mutation({
  args: {
    appointmentId: v.id("appointments"),
    method: v.optional(paymentMethodValidator),
    provider: v.optional(paymentProviderValidator),
    reference: v.optional(v.string()),
  },
  handler: async (ctx, { appointmentId, method, provider, reference }) => {
    const auth = await requireRole(ctx, [
      ROLES.DOCTOR,
      ROLES.ADMIN,
    ]);
    const appt = await ctx.db.get(appointmentId);
    if (appt === null) throw new ConvexError("not_found");
    // Edge case: a cancelled / no-show booking cannot receive payment — the
    // fee was voided, the slot released, and the commission cancelled.
    if (appt.status === "cancelled" || appt.status === "no_show") {
      throw new ConvexError("invalid_input");
    }

    const doctor = await ctx.db.get(appt.doctorId);
    const isDoctorOwner = doctor !== null && doctor.userId === auth.user._id;
    if (!isDoctorOwner && auth.user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }

    const now = Date.now();
    const paidMethod = method ?? appt.paymentMethod ?? PAYMENT_METHOD.CASH;
    const paidProvider = provider ?? appt.paymentProvider;

    await ctx.db.patch(appt._id, {
      paymentStatus: PAYMENT_STATUS.PAID,
      paymentMethod: paidMethod,
      paymentProvider: paidProvider,
      paymentReference: reference?.trim() || appt.paymentReference,
      paidAt: now,
      paidById: auth.user._id,
      updatedAt: now,
    });

    const existing = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .first();
    if (existing === null) {
      await ctx.db.insert("payments", {
        appointmentId: appt._id,
        userId: appt.patientId,
        patientId: appt.patientId,
        doctorId: appt.doctorId,
        amount: appt.fee,
        currency: "IQD",
        method: paidMethod,
        provider: paidProvider,
        status: "paid",
        reference: reference?.trim() || appt.paymentReference,
        paidById: auth.user._id,
        paidAt: now,
        createdAt: now,
      });
    } else {
      await ctx.db.patch(existing._id, {
        method: paidMethod,
        provider: paidProvider,
        status: "paid",
        reference: reference?.trim() || existing.reference,
        paidById: auth.user._id,
        paidAt: now,
      });
    }

    // Fee collected on a completed appointment → commission becomes earned.
    if (appt.status === "completed") {
      await setCommissionStatusForAppointment(
        ctx,
        appt._id,
        COMMISSION_STATUS.EARNED,
      );
    }

    await notify(
      ctx,
      appt.patientId,
      NOTIFICATION_TYPE.PAYMENT_RECORDED,
      {
        ar: "تم تسجيل دفع موعدك ✅",
        en: "Your appointment payment was recorded ✅",
        ku: "پارەدانی ڕاهێنانەکەت تۆمارکرا ✅",
      },
      `/appointments/${appt._id}`,
      appt._id,
    );
    return { ok: true };
  },
});

/** Admin marks a paid appointment's payment as refunded. */
export const refund = mutation({
  args: {
    appointmentId: v.id("appointments"),
    reference: v.optional(v.string()),
  },
  handler: async (ctx, { appointmentId, reference }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const appt = await ctx.db.get(appointmentId);
    if (appt === null) throw new ConvexError("not_found");
    if (appt.paymentStatus !== PAYMENT_STATUS.PAID) {
      throw new ConvexError("invalid_input");
    }
    const now = Date.now();
    const refundReference = reference?.trim() || `RF-${Date.now().toString(36).toUpperCase()}`;
    await ctx.db.patch(appt._id, {
      paymentStatus: PAYMENT_STATUS.REFUNDED,
      paymentReference: reference?.trim() || appt.paymentReference,
      updatedAt: now,
    });
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .first();
    if (payment !== null) {
      // Structure only: no real refund is executed without a provider API.
      // When a gateway is wired (mock or real), request the provider refund.
      let providerRef: string | null = null;
      const config = await getProviderConfig(ctx);
      const providerId = (payment.provider ?? null) as ProviderId | null;
      if (providerId !== null && config[providerId] === "mock") {
        const res = await PROVIDERS[providerId].refundPayment({
          reference: payment.reference ?? "",
          transactionId: payment.transactionId,
          amount: payment.amount,
        });
        providerRef = res.refundReference;
      }
      await ctx.db.patch(payment._id, {
        status: "refunded",
        reference: reference?.trim() || payment.reference,
        refundedAt: now,
        refundReference: providerRef ?? refundReference,
        metadata: {
          ...(payment.metadata as Record<string, unknown> | undefined),
          refund: { mock: providerRef !== null, localOnly: providerRef === null },
        },
      });
    }
    // A refunded fee voids the platform commission for this booking.
    await setCommissionStatusForAppointment(
      ctx,
      appt._id,
      COMMISSION_STATUS.REFUNDED,
    );
    return { ok: true };
  },
});

/** Admin marks a pending online payment as failed (gateway declined/timeout). */
export const markFailed = mutation({
  args: { appointmentId: v.id("appointments") },
  handler: async (ctx, { appointmentId }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const appt = await ctx.db.get(appointmentId);
    if (appt === null) throw new ConvexError("not_found");
    if (appt.paymentStatus !== PAYMENT_STATUS.PENDING) {
      throw new ConvexError("invalid_input");
    }
    await ctx.db.patch(appt._id, {
      paymentStatus: PAYMENT_STATUS.FAILED,
      updatedAt: Date.now(),
    });
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .first();
    if (payment !== null) {
      await ctx.db.patch(payment._id, { status: "failed" });
    }
    return { ok: true };
  },
});

async function enrichPayment(
  ctx: QueryCtx,
  payment: Doc<"payments">,
) {
  const appt = await ctx.db.get(payment.appointmentId);
  const doctor = await ctx.db.get(payment.doctorId);
  const patient = await ctx.db.get(payment.patientId);
  const clinic = appt ? await ctx.db.get(appt.clinicId) : null;
  return {
    _id: payment._id,
    appointmentId: payment.appointmentId,
    bookingNumber: appt?.bookingNumber ?? null,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method,
    provider: payment.provider ?? null,
    status: payment.status,
    reference: payment.reference ?? null,
    transactionId: payment.transactionId ?? null,
    refundReference: payment.refundReference ?? null,
    refundedAt: payment.refundedAt ?? null,
    paidAt: payment.paidAt ?? null,
    createdAt: payment.createdAt,
    doctorName: doctor?.fullName ?? "—",
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    patientPhone: patient?.phone ?? null,
    clinicName: clinic?.name ?? null,
    appointmentDate: appt?.date ?? null,
    appointmentTime: appt?.startTime ?? null,
  };
}

/** Payments for the signed-in doctor's clinic. */
export const listForDoctor = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("payments")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return await Promise.all(rows.map((p) => enrichPayment(ctx, p)));
  },
});

/** All payments across the platform (admin) with filters. */
export const listAll = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("unpaid"),
        v.literal("pending"),
        v.literal("paid"),
        v.literal("failed"),
        v.literal("refunded"),
        v.literal("cancelled"),
      ),
    ),
    provider: v.optional(
      v.union(
        v.literal("zaincash"),
        v.literal("mastercard"),
        v.literal("visa"),
      ),
    ),
    doctorId: v.optional(v.id("doctors")),
    from: v.optional(v.string()), // "yyyy-mm-dd"
    to: v.optional(v.string()), // "yyyy-mm-dd"
    query: v.optional(v.string()),
  },
  handler: async (ctx, { status, provider, doctorId, from, to, query: q }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const rows = await ctx.db.query("payments").collect();
    const fromMs = from ? new Date(from + "T00:00:00").getTime() : null;
    const toMs = to ? new Date(to + "T23:59:59").getTime() : null;
    const needle = q?.trim().toLowerCase();

    const enriched = [];
    for (const p of rows) {
      if (status && p.status !== status) continue;
      if (provider && p.provider !== provider) continue;
      if (doctorId && p.doctorId !== doctorId) continue;
      if (fromMs !== null && p.createdAt < fromMs) continue;
      if (toMs !== null && p.createdAt > toMs) continue;
      if (needle) {
        const row = await enrichPayment(ctx, p);
        const haystack = `${row.bookingNumber ?? ""} ${row.patientName} ${row.patientPhone ?? ""} ${row.reference ?? ""} ${row.transactionId ?? ""}`.toLowerCase();
        if (!haystack.includes(needle)) continue;
        enriched.push(row);
        continue;
      }
      enriched.push(await enrichPayment(ctx, p));
    }
    enriched.sort((a, b) => b.createdAt - a.createdAt);
    return enriched;
  },
});

/** Aggregate payment numbers for admin dashboards. */
export const stats = query({
  args: {},
  handler: async (ctx) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const rows = await ctx.db.query("payments").collect();
    const paid = rows.filter((p) => p.status === "paid");
    return {
      totalPayments: rows.length,
      paidCount: paid.length,
      paidRevenue: paid.reduce((s, p) => s + p.amount, 0),
      pendingCount: rows.filter((p) => p.status === "pending").length,
      refundedCount: rows.filter((p) => p.status === "refunded").length,
      failedCount: rows.filter((p) => p.status === "failed").length,
      cancelledCount: rows.filter((p) => p.status === "cancelled").length,
      unpaidCount: rows.filter((p) => p.status === "unpaid").length,
      byMethod: {
        cash: rows.filter((p) => p.method === "cash").length,
        zainCash: rows.filter((p) => p.method === "zain_cash").length,
        card: rows.filter((p) => p.method === "card").length,
      },
      byProvider: {
        zaincash: rows.filter((p) => p.provider === "zaincash").length,
        mastercard: rows.filter((p) => p.provider === "mastercard").length,
        visa: rows.filter((p) => p.provider === "visa").length,
      },
    };
  },
});

export type PaymentView = Awaited<ReturnType<typeof enrichPayment>>;
