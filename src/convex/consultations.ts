import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import {
  dateInDays,
  minutesToTime,
  notify,
  requireRole,
  requireUser,
  genBookingNumber,
  timeToMinutes,
} from "./lib/helpers";
import { createConsultationRoom } from "./video";
import { assertFeatureEnabled } from "./lib/features";
import {
  APPROVAL_STATUS,
  CONSULTATION_TYPE,
  NOTIFICATION_TYPE,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  ROLES,
} from "./schema";
import { paymentMethodValidator, paymentProviderValidator } from "./payments";

/**
 * Online consultations — booking + payment fully wired; the session itself is a
 * placeholder until a video provider is connected (src/convex/video.ts).
 *
 * Status flow: pending → confirmed → in_progress → completed
 *              ├─ cancelled (patient/doctor)      └─ no_show (doctor)
 * "scheduled" is the legacy value (pre-status-flow) — treated as pending.
 */

export const CONSULT_TYPES = [
  CONSULTATION_TYPE.VIDEO,
  CONSULTATION_TYPE.AUDIO,
  CONSULTATION_TYPE.CHAT,
] as const;

export type ConsultationView = {
  _id: Doc<"consultations">["_id"];
  bookingNumber: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  fee: number;
  type: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  paymentProvider?: string;
  paymentReference?: string;
  paidAt?: number;
  meetingUrl?: string;
  patientNote?: string;
  createdAt: number;
  doctorId: Doc<"doctors">["_id"];
  doctorName: string;
  doctorPhoto?: string;
  specialty: { ar: string; en: string; ku: string };
  clinicName: string;
  patientId: Doc<"users">["_id"];
  patientName: string;
  patientPhone?: string;
};

async function enrich(
  ctx: QueryCtx,
  c: Doc<"consultations">,
): Promise<ConsultationView> {
  const doctor = await ctx.db.get(c.doctorId);
  const clinic = await ctx.db.get(c.clinicId);
  const patient = await ctx.db.get(c.patientId);
  const specialty = doctor ? await ctx.db.get(doctor.specialtyId) : null;
  return {
    _id: c._id,
    bookingNumber: c.bookingNumber,
    date: c.date,
    startTime: c.startTime,
    endTime: c.endTime,
    durationMinutes: c.durationMinutes,
    fee: c.fee,
    type: c.type ?? CONSULTATION_TYPE.VIDEO,
    status: c.status === "scheduled" ? "pending" : c.status,
    paymentStatus: c.paymentStatus,
    paymentMethod: c.paymentMethod,
    paymentProvider: c.paymentProvider,
    paymentReference: c.paymentReference,
    paidAt: c.paidAt,
    meetingUrl: c.meetingUrl,
    patientNote: c.patientNote,
    createdAt: c.createdAt,
    doctorId: c.doctorId,
    doctorName: doctor?.fullName ?? "—",
    doctorPhoto: doctor?.photoUrl,
    specialty: specialty
      ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
      : { ar: "", en: "", ku: "" },
    clinicName: clinic?.name ?? "—",
    patientId: c.patientId,
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    patientPhone: patient?.phone,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

async function getSettingsFor(ctx: QueryCtx, doctorId: Doc<"doctors">["_id"]) {
  const row = await ctx.db
    .query("consultation_settings")
    .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
    .first();
  if (row !== null) return row;
  // Lazily-created default view (nothing persisted) so callers can render
  // before the doctor ever saved settings.
  return {
    doctorId,
    enabled: false,
    fee: 0,
    durationMinutes: 20,
    types: [CONSULTATION_TYPE.VIDEO] as Doc<"consultation_settings">["types"],
  };
}

// ---------------------------------------------------------------------------
// Doctor settings & availability
// ---------------------------------------------------------------------------

/** Consultation offering for a doctor. Public for approved doctors; owners
 *  always see their own settings (even when not approved yet). */
export const getSettings = query({
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, { doctorId }) => {
    assertFeatureEnabled("consultations");
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null) throw new ConvexError("not_found");
    const auth = await getAuthOrNull(ctx);
    const isOwner = auth !== null && doctor.userId === auth.userId;
    if (!isOwner && doctor.status !== APPROVAL_STATUS.APPROVED) {
      throw new ConvexError("not_found");
    }
    const s = await getSettingsFor(ctx, doctorId);
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .first();
    return {
      enabled: s.enabled,
      fee: s.fee,
      durationMinutes: s.durationMinutes,
      types: s.types,
      defaultFee: clinic?.consultationFee ?? 0,
      hasAvailability: (await ctx.db
        .query("consultation_availability")
        .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
        .collect()).length > 0,
    };
  },
});

async function getAuthOrNull(ctx: QueryCtx) {
  try {
    return await requireUser(ctx);
  } catch {
    return null;
  }
}

/** The signed-in doctor's own consultation settings (no id needed). */
export const getSettingsForOwner = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const s = await getSettingsFor(ctx, doctor._id);
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    return {
      enabled: s.enabled,
      fee: s.fee,
      durationMinutes: s.durationMinutes,
      types: s.types,
      defaultFee: clinic?.consultationFee ?? 0,
      hasAvailability:
        (await ctx.db
          .query("consultation_availability")
          .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
          .collect()).length > 0,
    };
  },
});

export const saveSettings = mutation({
  args: {
    enabled: v.boolean(),
    fee: v.number(),
    durationMinutes: v.number(),
    types: v.array(
      v.union(
        v.literal(CONSULTATION_TYPE.VIDEO),
        v.literal(CONSULTATION_TYPE.AUDIO),
        v.literal(CONSULTATION_TYPE.CHAT),
      ),
    ),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    if (args.fee < 0 || args.durationMinutes < 5 || args.durationMinutes > 240) {
      throw new ConvexError("invalid_input");
    }
    if (args.types.length === 0) throw new ConvexError("invalid_input");
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const existing = await ctx.db
      .query("consultation_settings")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (existing === null) {
      await ctx.db.insert("consultation_settings", {
        doctorId: doctor._id,
        enabled: args.enabled,
        fee: args.fee,
        durationMinutes: args.durationMinutes,
        types: args.types,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.patch(existing._id, {
        enabled: args.enabled,
        fee: args.fee,
        durationMinutes: args.durationMinutes,
        types: args.types,
        updatedAt: Date.now(),
      });
    }
    return { ok: true };
  },
});

export const getAvailability = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    return ctx.db
      .query("consultation_availability")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
  },
});

export const saveAvailability = mutation({
  args: {
    rows: v.array(
      v.object({
        dayOfWeek: v.number(),
        startTime: v.string(),
        endTime: v.string(),
        isActive: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, { rows }) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    for (const r of rows) {
      if (r.dayOfWeek < 0 || r.dayOfWeek > 6) throw new ConvexError("invalid_input");
      if (!TIME_RE.test(r.startTime) || !TIME_RE.test(r.endTime)) {
        throw new ConvexError("invalid_input");
      }
      if (timeToMinutes(r.startTime) >= timeToMinutes(r.endTime)) {
        throw new ConvexError("invalid_input");
      }
    }
    const existing = await ctx.db
      .query("consultation_availability")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    for (const e of existing) await ctx.db.delete(e._id);
    const now = Date.now();
    for (const r of rows) {
      await ctx.db.insert("consultation_availability", {
        doctorId: doctor._id,
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        isActive: r.isActive,
        createdAt: now,
      });
    }
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Public discovery & slots
// ---------------------------------------------------------------------------

export type ConsultDoctorResult = {
  doctorId: Doc<"doctors">["_id"];
  fullName: string;
  photoUrl?: string;
  specialty: { ar: string; en: string; ku: string };
  clinicName: string;
  fee: number;
  durationMinutes: number;
  types: string[];
  rating: number;
  ratingCount: number;
};

/** Search doctors that offer online consultations. Only approved doctors
 *  with consultations enabled are listed. */
export const listDoctors = query({
  args: {
    query: v.optional(v.string()),
    specialtyId: v.optional(v.id("specialties")),
  },
  handler: async (ctx, { query: q, specialtyId }) => {
    assertFeatureEnabled("consultations");
    const doctors = await ctx.db
      .query("doctors")
      .withIndex("by_status", (qq) => qq.eq("status", APPROVAL_STATUS.APPROVED))
      .collect();
    const out: ConsultDoctorResult[] = [];
    for (const d of doctors) {
      if (specialtyId && d.specialtyId !== specialtyId) continue;
      if (q) {
        const needle = q.trim().toLowerCase();
        if (!d.fullName.toLowerCase().includes(needle)) continue;
      }
      const settings = await getSettingsFor(ctx, d._id);
      if (!settings.enabled) continue;
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (qq) => qq.eq("doctorId", d._id))
        .first();
      if (clinic === null || clinic.status !== APPROVAL_STATUS.APPROVED) continue;
      const specialty = await ctx.db.get(d.specialtyId);
      out.push({
        doctorId: d._id,
        fullName: d.fullName,
        photoUrl: d.photoUrl,
        specialty: specialty
          ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
          : { ar: "", en: "", ku: "" },
        clinicName: clinic.name,
        fee: settings.fee,
        durationMinutes: settings.durationMinutes,
        types: settings.types as string[],
        rating: d.rating,
        ratingCount: d.ratingCount,
      });
    }
    out.sort((a, b) => b.rating - a.rating);
    return out;
  },
});

/** Available start times for a doctor on a given date (per the doctor's
 *  consultation availability, minus already-booked consultations). */
export const availableSlots = query({
  args: { doctorId: v.id("doctors"), date: v.string() },
  handler: async (ctx, { doctorId, date }) => {
    assertFeatureEnabled("consultations");
    if (!DATE_RE.test(date)) throw new ConvexError("invalid_input");
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null || doctor.status !== APPROVAL_STATUS.APPROVED) {
      throw new ConvexError("not_found");
    }
    const settings = await getSettingsFor(ctx, doctorId);
    if (!settings.enabled) return [];
    const weekday = new Date(`${date}T00:00:00`).getDay();
    const avail = await ctx.db
      .query("consultation_availability")
      .withIndex("by_doctor_day", (qq) =>
        qq.eq("doctorId", doctorId).eq("dayOfWeek", weekday),
      )
      .filter((qq) => qq.eq(qq.field("isActive"), true))
      .collect();
    if (avail.length === 0) return [];

    const duration = settings.durationMinutes;
    const booked = await ctx.db
      .query("consultations")
      .withIndex("by_doctor", (qq) => qq.eq("doctorId", doctorId))
      .collect();
    const busy: { start: number; end: number }[] = booked
      .filter(
        (c) =>
          c.date === date &&
          (c.status === "pending" ||
            c.status === "confirmed" ||
            c.status === "in_progress" ||
            c.status === "scheduled"),
      )
      .map((c) => ({ start: timeToMinutes(c.startTime), end: timeToMinutes(c.endTime) }));

    const slots: string[] = [];
    const today = dateInDays(0);
    const nowMin = today === date ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
    for (const a of avail) {
      let min = timeToMinutes(a.startTime);
      const last = timeToMinutes(a.endTime);
      while (min + duration <= last) {
        const overlaps = busy.some(
          (b) => min < b.end && min + duration > b.start,
        );
        if (!overlaps && min > nowMin) {
          slots.push(minutesToTime(min));
        }
        min += 10; // 10-minute granularity
      }
    }
    return slots;
  },
});

// ---------------------------------------------------------------------------
// Booking & status flow
// ---------------------------------------------------------------------------

/** Patient books an online consultation with an approved, enabled doctor. */
export const book = mutation({
  args: {
    doctorId: v.id("doctors"),
    date: v.string(), // "yyyy-mm-dd"
    startTime: v.string(), // "HH:MM"
    type: v.optional(
      v.union(
        v.literal(CONSULTATION_TYPE.VIDEO),
        v.literal(CONSULTATION_TYPE.AUDIO),
        v.literal(CONSULTATION_TYPE.CHAT),
      ),
    ),
    patientNote: v.optional(v.string()),
    paymentMethod: v.optional(paymentMethodValidator),
    paymentProvider: v.optional(paymentProviderValidator),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    if (!DATE_RE.test(args.date) || !TIME_RE.test(args.startTime)) {
      throw new ConvexError("invalid_input");
    }
    if (args.date < dateInDays(0)) throw new ConvexError("past_date");
    const doctor = await ctx.db.get(args.doctorId);
    if (doctor === null || doctor.status !== APPROVAL_STATUS.APPROVED) {
      throw new ConvexError("not_found");
    }
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null || clinic.status !== APPROVAL_STATUS.APPROVED) {
      throw new ConvexError("not_found");
    }
    const settings = await getSettingsFor(ctx, doctor._id);
    if (!settings.enabled) throw new ConvexError("consult_disabled");
    const type = args.type ?? (settings.types[0] ?? CONSULTATION_TYPE.VIDEO);
    if (!settings.types.includes(type)) throw new ConvexError("invalid_input");
    const duration = settings.durationMinutes;

    // Re-check availability server-side (never trust the frontend): the date
    // must be an active consultation day and the start time must be a free slot.
    const weekday = new Date(`${args.date}T00:00:00`).getDay();
    const avail = await ctx.db
      .query("consultation_availability")
      .withIndex("by_doctor_day", (qq) =>
        qq.eq("doctorId", doctor._id).eq("dayOfWeek", weekday),
      )
      .filter((qq) => qq.eq(qq.field("isActive"), true))
      .collect();
    const inWindow = avail.some(
      (a) =>
        timeToMinutes(args.startTime) >= timeToMinutes(a.startTime) &&
        timeToMinutes(args.startTime) + duration <= timeToMinutes(a.endTime),
    );
    if (!inWindow) throw new ConvexError("slot_taken");
    const startMin = timeToMinutes(args.startTime);
    const booked = await ctx.db
      .query("consultations")
      .withIndex("by_doctor", (qq) => qq.eq("doctorId", doctor._id))
      .collect();
    const overlaps = booked.some(
      (c) =>
        c.date === args.date &&
        ACTIVE.includes(c.status) &&
        startMin < timeToMinutes(c.endTime) &&
        startMin + duration > timeToMinutes(c.startTime),
    );
    if (overlaps) throw new ConvexError("slot_taken");

    const endTime = minutesToTime(startMin + duration);
    const method = args.paymentMethod ?? PAYMENT_METHOD.CASH;
    const isOnline =
      method === PAYMENT_METHOD.ZAIN_CASH || method === PAYMENT_METHOD.CARD;
    const now = Date.now();

    const consultationId = await ctx.db.insert("consultations", {
      bookingNumber: await genBookingNumber(ctx),
      patientId: auth.user._id,
      doctorId: doctor._id,
      clinicId: clinic._id,
      date: args.date,
      startTime: args.startTime,
      endTime,
      durationMinutes: duration,
      fee: settings.fee,
      type,
      status: "pending",
      paymentStatus: isOnline ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.UNPAID,
      paymentMethod: method,
      paymentProvider: isOnline ? args.paymentProvider : undefined,
      paymentReference: isOnline ? `PAY-CON${now}` : undefined,
      patientNote: args.patientNote?.trim() || undefined,
      createdAt: now,
    });

    await notify(
      ctx,
      auth.user._id,
      NOTIFICATION_TYPE.BOOKING_CREATED,
      {
        ar: "تم تسجيل طلب استشارتك أونلاين ✅",
        en: "Your online consultation request was received ✅",
        ku: "داواکاری ڕاوێژکاری ئۆنلاینەکەت تۆمارکرا ✅",
      },
      "/consultations",
      consultationId,
    );
    await notify(
      ctx,
      doctor.userId,
      NOTIFICATION_TYPE.NEW_BOOKING,
      {
        ar: `استشارة أونلاين جديدة من ${auth.user.fullName ?? "مريض"}`,
        en: `New online consultation from ${auth.user.fullName ?? "a patient"}`,
        ku: `ڕاوێژکاری ئۆنلاینی نوێ لە ${auth.user.fullName ?? "نەخۆش"}`,
      },
      "/doctor/consultations",
      consultationId,
    );
    return { consultationId };
  },
});

export const getById = query({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const c = await ctx.db.get(id);
    if (c === null) throw new ConvexError("not_found");
    const auth = await requireUser(ctx);
    const doctor = await ctx.db.get(c.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    if (c.patientId !== auth.user._id && !isDoctorOwner) {
      throw new ConvexError("not_authorized");
    }
    return await enrich(ctx, c);
  },
});

export const listForPatient = query({
  args: { scope: v.optional(v.union(v.literal("upcoming"), v.literal("past"))) },
  handler: async (ctx, { scope = "upcoming" }) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const rows = await ctx.db
      .query("consultations")
      .withIndex("by_patient", (q) => q.eq("patientId", auth.user._id))
      .collect();
    const today = dateInDays(0);
    const active = ["pending", "confirmed", "in_progress", "scheduled"];
    const filtered = rows.filter((c) => {
      if (scope === "past") return c.date < today || !active.includes(c.status);
      return c.date >= today && active.includes(c.status);
    });
    filtered.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    return await Promise.all(filtered.map((c) => enrich(ctx, c)));
  },
});

export const listForDoctor = query({
  args: {
    scope: v.optional(v.union(v.literal("upcoming"), v.literal("past"))),
  },
  handler: async (ctx, { scope = "upcoming" }) => {
    assertFeatureEnabled("consultations");
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("consultations")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    const today = dateInDays(0);
    const active = ["pending", "confirmed", "in_progress", "scheduled"];
    const filtered = rows.filter((c) => {
      if (scope === "past") return c.date < today || !active.includes(c.status);
      return c.date >= today && active.includes(c.status);
    });
    filtered.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    return await Promise.all(filtered.map((c) => enrich(ctx, c)));
  },
});

async function ensureDoctorOwns(ctx: QueryCtx, id: Doc<"consultations">["_id"]) {
  const auth = await requireRole(ctx, [ROLES.DOCTOR]);
  const c = await ctx.db.get(id);
  if (c === null) throw new ConvexError("not_found");
  const doctor = await ctx.db.get(c.doctorId);
  if (doctor === null || doctor.userId !== auth.user._id) {
    throw new ConvexError("not_authorized");
  }
  return { auth, c, doctor };
}

const ACTIVE = ["pending", "confirmed", "in_progress", "scheduled"];

export const confirm = mutation({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const { c } = await ensureDoctorOwns(ctx, id);
    if (!["pending", "scheduled"].includes(c.status)) {
      throw new ConvexError("cannot_confirm");
    }
    await ctx.db.patch(c._id, { status: "confirmed", updatedAt: Date.now() });
    await notify(
      ctx,
      c.patientId,
      NOTIFICATION_TYPE.BOOKING_CONFIRMED,
      {
        ar: "تم تأكيد استشارتك أونلاين 🎉",
        en: "Your online consultation was confirmed 🎉",
        ku: "ڕاوێژکاری ئۆنلاینەکەت پشتڕاستکرایەوە 🎉",
      },
      "/consultations",
      id,
    );
    return { ok: true };
  },
});

export const start = mutation({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const { c } = await ensureDoctorOwns(ctx, id);
    if (!["confirmed", "pending", "scheduled"].includes(c.status)) {
      throw new ConvexError("cannot_start");
    }
    await ctx.db.patch(c._id, { status: "in_progress", updatedAt: Date.now() });
    return { ok: true };
  },
});

export const complete = mutation({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const { c } = await ensureDoctorOwns(ctx, id);
    if (!["in_progress", "confirmed", "pending", "scheduled"].includes(c.status)) {
      throw new ConvexError("cannot_complete");
    }
    await ctx.db.patch(c._id, { status: "completed", updatedAt: Date.now() });
    return { ok: true };
  },
});

export const noShow = mutation({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const { c } = await ensureDoctorOwns(ctx, id);
    if (!["confirmed", "pending", "scheduled", "in_progress"].includes(c.status)) {
      throw new ConvexError("cannot_no_show");
    }
    await ctx.db.patch(c._id, { status: "no_show", updatedAt: Date.now() });
    return { ok: true };
  },
});

export const cancel = mutation({
  args: { id: v.id("consultations"), reason: v.optional(v.string()) },
  handler: async (ctx, { id, reason }) => {
    assertFeatureEnabled("consultations");
    const auth = await requireUser(ctx);
    const c = await ctx.db.get(id);
    if (c === null) throw new ConvexError("not_found");
    if (!ACTIVE.includes(c.status)) throw new ConvexError("cannot_cancel");
    const doctor = await ctx.db.get(c.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    if (c.patientId !== auth.user._id && !isDoctorOwner) {
      throw new ConvexError("not_authorized");
    }
    await ctx.db.patch(c._id, {
      status: "cancelled",
      updatedAt: Date.now(),
      ...(reason?.trim() ? { patientNote: reason.trim() } : {}),
    });
    const other = c.patientId === auth.user._id ? doctor?.userId : c.patientId;
    if (other !== undefined && other !== null) {
      await notify(
        ctx,
        other,
        NOTIFICATION_TYPE.CANCELLED,
        {
          ar: "تم إلغاء الاستشارة أونلاين",
          en: "The online consultation was cancelled",
          ku: "ڕاوێژکاری ئۆنلاینەکە هەڵوەشێنرایەوە",
        },
        isDoctorOwner ? "/consultations" : "/doctor/consultations",
        id,
      );
    }
    return { ok: true };
  },
});

/**
 * Generate the meeting room link. Uses the VideoProvider abstraction — a
 * placeholder today (never claims a real call); the frontend shows it as such.
 */
export const generateMeetingUrl = mutation({
  args: { id: v.id("consultations") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("consultations");
    const auth = await requireUser(ctx);
    const c = await ctx.db.get(id);
    if (c === null) throw new ConvexError("not_found");
    const doctor = await ctx.db.get(c.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    if (c.patientId !== auth.user._id && !isDoctorOwner && auth.user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const room = await createConsultationRoom(c.bookingNumber);
    await ctx.db.patch(c._id, { meetingUrl: room.url, updatedAt: Date.now() });
    return { url: room.url, mock: room.mock, provider: room.provider };
  },
});
