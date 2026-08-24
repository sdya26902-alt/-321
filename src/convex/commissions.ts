import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { requireRole } from "./lib/helpers";
import { COMMISSION_STATUS, ROLES, SETTLEMENT_METHOD, SETTLEMENT_STATUS } from "./schema";

const DEFAULT_COMMISSION = 1000; // IQD per completed booking
const COMMISSION_SETTING_KEY = "commissionPerBooking";

// ---------------------------------------------------------------------------
// Internal helpers (used by appointments.ts / payments.ts and the queries here)
// ---------------------------------------------------------------------------

/** Current platform commission per completed booking (admin-configurable). */
export async function getCommissionPerBooking(
  ctx: QueryCtx | MutationCtx,
): Promise<number> {
  const setting = await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", COMMISSION_SETTING_KEY))
    .first();
  return typeof setting?.value === "number" && setting.value >= 0
    ? setting.value
    : DEFAULT_COMMISSION;
}

function isPaid(paymentStatus: string | undefined): boolean {
  return (
    paymentStatus === "paid" ||
    paymentStatus === "paid_at_clinic" ||
    paymentStatus === "paid_online"
  );
}

/**
 * Idempotent: creates the commission row for a completed appointment exactly
 * once (appointmentId is the unique reference). pending when the fee is not
 * collected yet, earned when it is. Never creates duplicates.
 */
export async function ensureCommissionForAppointment(
  ctx: MutationCtx,
  appointmentId: Doc<"appointments">["_id"],
) {
  const existing = await ctx.db
    .query("commissions")
    .withIndex("by_appointment", (q) => q.eq("appointmentId", appointmentId))
    .first();
  if (existing !== null) return existing;

  const appt = await ctx.db.get(appointmentId);
  if (appt === null) return null;

  const amount = await getCommissionPerBooking(ctx);
  const commissionId = await ctx.db.insert("commissions", {
    appointmentId,
    doctorId: appt.doctorId,
    clinicId: appt.clinicId,
    patientId: appt.patientId,
    fee: appt.fee,
    amount,
    status: isPaid(appt.paymentStatus)
      ? COMMISSION_STATUS.EARNED
      : COMMISSION_STATUS.PENDING,
    appointmentStatus: appt.status,
    createdAt: Date.now(),
  });
  return await ctx.db.get(commissionId);
}

/** Flip the status of the commission belonging to an appointment (if any). */
export async function setCommissionStatusForAppointment(
  ctx: MutationCtx,
  appointmentId: Doc<"appointments">["_id"],
  status: (typeof COMMISSION_STATUS)[keyof typeof COMMISSION_STATUS],
  extra?: { settlementId?: Doc<"settlements">["_id"]; settledById?: Doc<"users">["_id"] },
) {
  const commission = await ctx.db
    .query("commissions")
    .withIndex("by_appointment", (q) => q.eq("appointmentId", appointmentId))
    .first();
  if (commission === null) return null;
  const now = Date.now();
  await ctx.db.patch(commission._id, {
    status,
    settlementId: extra?.settlementId ?? commission.settlementId,
    settledById: extra?.settledById ?? commission.settledById,
    settledAt: status === COMMISSION_STATUS.SETTLED ? now : commission.settledAt,
  });
  return await ctx.db.get(commission._id);
}

// ---------------------------------------------------------------------------
// RBAC helpers
// ---------------------------------------------------------------------------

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

async function audit(
  ctx: MutationCtx,
  adminId: Doc<"users">["_id"],
  action: string,
  targetType: string,
  targetId: string,
  details?: string,
) {
  await ctx.db.insert("audit_logs", {
    adminId,
    action,
    targetType,
    targetId,
    details,
    createdAt: Date.now(),
  });
}

// ---------------------------------------------------------------------------
// Admin dashboard — earnings & commissions
// ---------------------------------------------------------------------------

function sum(list: { amount: number }[]): number {
  return list.reduce((s, x) => s + x.amount, 0);
}

export const adminDashboard = query({
  args: {},
  handler: async (ctx) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");

    const appointments = await ctx.db.query("appointments").collect();
    const commissions = await ctx.db.query("commissions").collect();
    const settlements = await ctx.db.query("settlements").collect();

    const completed = appointments.filter((a) => a.status === "completed");
    const earned = commissions.filter((c) => c.status === COMMISSION_STATUS.EARNED);
    const settled = commissions.filter((c) => c.status === COMMISSION_STATUS.SETTLED);
    const pending = commissions.filter((c) => c.status === COMMISSION_STATUS.PENDING);
    const cancelled = commissions.filter((c) => c.status === COMMISSION_STATUS.CANCELLED);
    const refunded = commissions.filter((c) => c.status === COMMISSION_STATUS.REFUNDED);

    // Commissions that count as Maw3idi income (excludes cancelled/refunded).
    const totalCommission = sum([...earned, ...settled, ...pending]);

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = (() => {
      const d = new Date(now);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday-based week
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    })();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const inPeriod = (c: Doc<"commissions">, from: number) =>
      c.createdAt >= from &&
      (c.status === COMMISSION_STATUS.EARNED || c.status === COMMISSION_STATUS.SETTLED);

    return {
      totalBookings: appointments.length,
      completedBookings: completed.length,
      totalBookingsValue: sum(completed.map((a) => ({ amount: a.fee }))),
      totalCommission,
      pendingCommission: sum(pending),
      earnedCommission: sum(earned),
      settledCommission: sum(settled),
      cancelledCommission: sum(cancelled),
      refundedCommission: sum(refunded),
      todayEarnings: sum(commissions.filter((c) => inPeriod(c, startOfDay))),
      weekEarnings: sum(commissions.filter((c) => inPeriod(c, startOfWeek))),
      monthEarnings: sum(commissions.filter((c) => inPeriod(c, startOfMonth))),
      commissionPerBooking: await getCommissionPerBooking(ctx),
      pendingSettlements: settlements.filter(
        (s) => s.status === SETTLEMENT_STATUS.PENDING,
      ).length,
    };
  },
});

/** All commissions (admin). */
export const listCommissions = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("earned"),
        v.literal("cancelled"),
        v.literal("refunded"),
        v.literal("settled"),
      ),
    ),
    doctorId: v.optional(v.id("doctors")),
  },
  handler: async (ctx, { status, doctorId }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const rows = await ctx.db.query("commissions").collect();
    const filtered = rows.filter(
      (c) => (!status || c.status === status) && (!doctorId || c.doctorId === doctorId),
    );
    filtered.sort((a, b) => b.createdAt - a.createdAt);
    const out = [];
    for (const c of filtered) {
      const doctor = await ctx.db.get(c.doctorId);
      const appt = await ctx.db.get(c.appointmentId);
      const clinic = await ctx.db.get(c.clinicId);
      out.push({
        _id: c._id,
        appointmentId: c.appointmentId,
        bookingNumber: appt?.bookingNumber ?? null,
        appointmentDate: appt?.date ?? null,
        appointmentTime: appt?.startTime ?? null,
        doctorId: c.doctorId,
        doctorName: doctor?.fullName ?? "—",
        clinicName: clinic?.name ?? null,
        fee: c.fee,
        amount: c.amount,
        status: c.status,
        appointmentStatus: c.appointmentStatus,
        settledAt: c.settledAt ?? null,
        createdAt: c.createdAt,
      });
    }
    return out;
  },
});

// ---------------------------------------------------------------------------
// Settlements (manual, admin-only)
// ---------------------------------------------------------------------------

/** All settlements (admin). */
export const listSettlements = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("completed"),
        v.literal("cancelled"),
      ),
    ),
  },
  handler: async (ctx, { status }) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    const rows = await ctx.db.query("settlements").collect();
    const filtered = status ? rows.filter((s) => s.status === status) : rows;
    filtered.sort((a, b) => b.createdAt - a.createdAt);
    const out = [];
    for (const s of filtered) {
      const doctor = await ctx.db.get(s.doctorId);
      const admin = await ctx.db.get(s.adminId);
      out.push({
        _id: s._id,
        doctorId: s.doctorId,
        doctorName: doctor?.fullName ?? "—",
        amount: s.amount,
        date: s.date,
        paymentMethod: s.paymentMethod,
        reference: s.reference ?? null,
        notes: s.notes ?? null,
        adminName: admin?.fullName ?? admin?.name ?? "—",
        status: s.status,
        createdAt: s.createdAt,
        completedAt: s.completedAt ?? null,
        cancelledAt: s.cancelledAt ?? null,
      });
    }
    return out;
  },
});

/** Create a manual settlement for a doctor (admin only — doctors cannot). */
export const createSettlement = mutation({
  args: {
    doctorId: v.id("doctors"),
    amount: v.number(),
    date: v.string(),
    paymentMethod: v.union(
      v.literal(SETTLEMENT_METHOD.CASH),
      v.literal(SETTLEMENT_METHOD.BANK_TRANSFER),
      v.literal(SETTLEMENT_METHOD.ZAIN_CASH),
      v.literal(SETTLEMENT_METHOD.OTHER),
    ),
    reference: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await getAuthUserId(ctx);
    if (id === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(id);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const adminUser = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q) => q.eq("userId", id))
      .first();
    if (adminUser === null) throw new ConvexError("not_authorized");

    if (args.amount <= 0) throw new ConvexError("invalid_input");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date)) throw new ConvexError("invalid_input");
    const doctor = await ctx.db.get(args.doctorId);
    if (doctor === null) throw new ConvexError("not_found");

    const settlementId = await ctx.db.insert("settlements", {
      doctorId: args.doctorId,
      amount: args.amount,
      date: args.date,
      paymentMethod: args.paymentMethod,
      reference: args.reference?.trim() || undefined,
      notes: args.notes?.trim() || undefined,
      adminId: id,
      status: SETTLEMENT_STATUS.PENDING,
      createdAt: Date.now(),
    });
    await audit(
      ctx,
      id,
      "createSettlement",
      "settlements",
      settlementId,
      `doctor=${args.doctorId} amount=${args.amount} method=${args.paymentMethod}`,
    );
    return { settlementId };
  },
});

/**
 * Admin completes or cancels a pending settlement.
 * Completing marks the doctor's `earned` commissions as `settled` (oldest
 * first) until the settlement amount is covered — no real transfer happens.
 */
export const updateSettlementStatus = mutation({
  args: {
    id: v.id("settlements"),
    status: v.union(
      v.literal(SETTLEMENT_STATUS.COMPLETED),
      v.literal(SETTLEMENT_STATUS.CANCELLED),
    ),
  },
  handler: async (ctx, { id, status }) => {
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

    const settlement = await ctx.db.get(id);
    if (settlement === null) throw new ConvexError("not_found");
    if (settlement.status !== SETTLEMENT_STATUS.PENDING) {
      throw new ConvexError("invalid_input");
    }
    const now = Date.now();
    await ctx.db.patch(id, {
      status,
      completedAt: status === SETTLEMENT_STATUS.COMPLETED ? now : settlement.completedAt,
      cancelledAt: status === SETTLEMENT_STATUS.CANCELLED ? now : settlement.cancelledAt,
    });

    if (status === SETTLEMENT_STATUS.COMPLETED) {
      // Settle this doctor's earned commissions (oldest first) up to the amount.
      const earned = await ctx.db
        .query("commissions")
        .withIndex("by_doctor", (q) => q.eq("doctorId", settlement.doctorId))
        .filter((q) => q.eq(q.field("status"), COMMISSION_STATUS.EARNED))
        .collect();
      earned.sort((a, b) => a.createdAt - b.createdAt);
      let remaining = settlement.amount;
      for (const commission of earned) {
        if (remaining <= 0) break;
        await ctx.db.patch(commission._id, {
          status: COMMISSION_STATUS.SETTLED,
          settlementId: id,
          settledById: adminId,
          settledAt: now,
        });
        remaining -= commission.amount;
      }
    }

    await audit(
      ctx,
      adminId,
      "updateSettlementStatus",
      "settlements",
      id,
      status,
    );
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Settings (admin)
// ---------------------------------------------------------------------------

/** Commission settings for the admin panel. */
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    if (!(await isAdmin(ctx))) throw new ConvexError("not_authorized");
    return { commissionPerBooking: await getCommissionPerBooking(ctx) };
  },
});

/** Admin updates the per-booking commission (doctors cannot). */
export const updateSettings = mutation({
  args: { commissionPerBooking: v.number() },
  handler: async (ctx, { commissionPerBooking }) => {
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
    if (!Number.isFinite(commissionPerBooking) || commissionPerBooking < 0) {
      throw new ConvexError("invalid_input");
    }
    const setting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", COMMISSION_SETTING_KEY))
      .first();
    if (setting === null) {
      await ctx.db.insert("settings", {
        key: COMMISSION_SETTING_KEY,
        value: commissionPerBooking,
      });
    } else {
      await ctx.db.patch(setting._id, { value: commissionPerBooking });
    }
    await audit(
      ctx,
      adminId,
      "updateCommissionSetting",
      "settings",
      COMMISSION_SETTING_KEY,
      String(commissionPerBooking),
    );
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Doctor statement (own account only)
// ---------------------------------------------------------------------------

/** Doctor's financial statement — bookings, commissions, settlements. */
export const doctorStatement = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");

    const appointments = await ctx.db
      .query("appointments")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    const commissions = await ctx.db
      .query("commissions")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    const settlements = await ctx.db
      .query("settlements")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();

    const completed = appointments.filter((a) => a.status === "completed");
    const completedValue = sum(completed.map((a) => ({ amount: a.fee })));

    // Collected fees split: electronic (zain_cash/card) vs at-clinic (cash).
    const paidPayments = payments.filter((p) => isPaid(p.status));
    const onlinePaid = sum(
      paidPayments.filter((p) => p.method !== "cash").map((p) => ({ amount: p.amount })),
    );
    const clinicPaid = sum(
      paidPayments.filter((p) => p.method === "cash").map((p) => ({ amount: p.amount })),
    );

    const earned = commissions.filter((c) => c.status === COMMISSION_STATUS.EARNED);
    const settled = commissions.filter((c) => c.status === COMMISSION_STATUS.SETTLED);
    const pending = commissions.filter((c) => c.status === COMMISSION_STATUS.PENDING);
    const cancelled = commissions.filter((c) => c.status === COMMISSION_STATUS.CANCELLED);
    const refunded = commissions.filter((c) => c.status === COMMISSION_STATUS.REFUNDED);

    // Maw3idi commission on completed bookings (pending/earned/settled).
    const totalCommission = sum([...earned, ...settled, ...pending]);

    // What the doctor should receive: collected fees minus the commissions
    // that are actually due (earned/settled). Pending commissions are excluded
    // because their fees were not collected yet.
    const collectedCompleted = completed.filter((a) => isPaid(a.paymentStatus));
    const collectedCommission = sum([...earned, ...settled]);
    const doctorDue = sum(collectedCompleted.map((a) => ({ amount: a.fee }))) - collectedCommission;

    const paidToDoctor = sum(
      settlements
        .filter((s) => s.status === SETTLEMENT_STATUS.COMPLETED)
        .map((s) => ({ amount: s.amount })),
    );

    const sortedSettlements = [...settlements].sort((a, b) => b.createdAt - a.createdAt);
    const settlementRows = [];
    for (const s of sortedSettlements) {
      const admin = await ctx.db.get(s.adminId);
      settlementRows.push({
        _id: s._id,
        amount: s.amount,
        date: s.date,
        paymentMethod: s.paymentMethod,
        reference: s.reference ?? null,
        notes: s.notes ?? null,
        adminName: admin?.fullName ?? admin?.name ?? "—",
        status: s.status,
        createdAt: s.createdAt,
        completedAt: s.completedAt ?? null,
      });
    }

    const sortedCommissions = [...commissions].sort((a, b) => b.createdAt - a.createdAt);
    const commissionRows = [];
    for (const c of sortedCommissions) {
      const appt = await ctx.db.get(c.appointmentId);
      commissionRows.push({
        _id: c._id,
        bookingNumber: appt?.bookingNumber ?? null,
        appointmentDate: appt?.date ?? null,
        appointmentTime: appt?.startTime ?? null,
        fee: c.fee,
        amount: c.amount,
        status: c.status,
        createdAt: c.createdAt,
        settledAt: c.settledAt ?? null,
      });
    }

    return {
      totalBookings: appointments.length,
      completedBookings: completed.length,
      bookingsValue: completedValue,
      onlinePaid,
      clinicPaid,
      totalCommission,
      earnedCommission: sum(earned),
      settledCommission: sum(settled),
      pendingCommission: sum(pending),
      cancelledCommission: sum(cancelled),
      refundedCommission: sum(refunded),
      doctorDue: Math.max(0, doctorDue),
      paidToDoctor,
      remainingBalance: Math.max(0, doctorDue - paidToDoctor),
      commissionPerBooking: await getCommissionPerBooking(ctx),
      settlements: settlementRows,
      commissions: commissionRows,
    };
  },
});
