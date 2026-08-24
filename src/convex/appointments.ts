import { ConvexError, v } from "convex/values";
import { mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import {
  dateInDays,
  formatTime12,
  genBookingNumber,
  notify,
  nowMinutes,
  parseDateStr,
  requireRole,
  requireUser,
  timeToMinutes,
} from "./lib/helpers";
import {
  ensureCommissionForAppointment,
  setCommissionStatusForAppointment,
} from "./commissions";
import { paymentMethodValidator, paymentProviderValidator } from "./payments";
import {
  APPOINTMENT_STATUS,
  APPROVAL_STATUS,
  COMMISSION_STATUS,
  NOTIFICATION_TYPE,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  ROLES,
} from "./schema";

export type AppointmentView = {
  _id: Doc<"appointments">["_id"];
  bookingNumber: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  status: string;
  paymentStatus: string;
  paymentMethod?: "cash" | "zain_cash" | "card";
  paymentProvider?: "zaincash" | "mastercard" | "visa";
  paymentReference?: string;
  paidAt?: number;
  patientNote?: string;
  reviewed: boolean;
  createdAt: number;
  cancellationReason?: string;
  cancelledBy?: string;
  rescheduledFromId?: string;
  rescheduledToId?: string;
  slotId: Doc<"appointment_slots">["_id"];
  doctorId: Doc<"doctors">["_id"];
  doctorName: string;
  doctorPhoto?: string;
  specialty: { ar: string; en: string; ku: string };
  clinicId: Doc<"clinics">["_id"];
  clinicName: string;
  clinicAddress?: string;
  clinicPhone?: string;
  patientId: Doc<"users">["_id"];
  patientName: string;
  patientPhone?: string;
};

async function enrich(
  ctx: QueryCtx,
  appt: Doc<"appointments">,
): Promise<AppointmentView> {
  const doctor = await ctx.db.get(appt.doctorId);
  const clinic = await ctx.db.get(appt.clinicId);
  const patient = await ctx.db.get(appt.patientId);
  const specialty = doctor ? await ctx.db.get(doctor.specialtyId) : null;
  return {
    _id: appt._id,
    bookingNumber: appt.bookingNumber,
    date: appt.date,
    startTime: appt.startTime,
    endTime: appt.endTime,
    fee: appt.fee,
    status: appt.status,
    paymentStatus: appt.paymentStatus,
    paymentMethod: appt.paymentMethod,
    paymentProvider: appt.paymentProvider,
    paymentReference: appt.paymentReference,
    paidAt: appt.paidAt,
    patientNote: appt.patientNote,
    reviewed: appt.reviewed,
    createdAt: appt.createdAt,
    cancellationReason: appt.cancellationReason,
    cancelledBy: appt.cancelledBy,
    rescheduledFromId: appt.rescheduledFromId,
    rescheduledToId: appt.rescheduledToId,
    slotId: appt.slotId,
    doctorId: appt.doctorId,
    doctorName: doctor?.fullName ?? "—",
    doctorPhoto: doctor?.photoUrl,
    specialty: specialty
      ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
      : { ar: "", en: "", ku: "" },
    clinicId: appt.clinicId,
    clinicName: clinic?.name ?? "—",
    clinicAddress: clinic?.address,
    clinicPhone: clinic?.phone,
    patientId: appt.patientId,
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    patientPhone: patient?.phone,
  };
}

async function getCancelWindowMinutes(ctx: QueryCtx): Promise<number> {
  const setting = await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", "cancelWindowMinutes"))
    .first();
  return typeof setting?.value === "number" ? setting.value : 120;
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

/**
 * Book a slot. Atomic: the slot write serializes concurrent bookings.
 *
 * paymentMethod: cash (default) → unpaid until the clinic records it;
 * zain_cash / card → a `pending` payment record is created with a reference.
 * Online payment is NOT executed — the gateway (Zain Cash / Stripe) is not
 * connected yet, so the pending payment is settled by the clinic or admin, or
 * flipped to `paid` once a gateway is wired up.
 */
export const book = mutation({
  args: {
    slotId: v.id("appointment_slots"),
    patientNote: v.optional(v.string()),
    paymentMethod: v.optional(paymentMethodValidator),
    paymentProvider: v.optional(paymentProviderValidator),
  },
  handler: async (ctx, { slotId, patientNote, paymentMethod, paymentProvider }) => {
    const auth = await requireRole(ctx, [ROLES.PATIENT]);

    const slot = await ctx.db.get(slotId);
    if (slot === null) throw new ConvexError("not_found");
    if (slot.status === "blocked") throw new ConvexError("slot_taken");
    if (slot.bookedCount >= slot.maxBookings) throw new ConvexError("slot_taken");
    if (slot.date < dateInDays(0)) throw new ConvexError("past_date");
    if (slot.date === dateInDays(0) && timeToMinutes(slot.endTime) <= nowMinutes()) {
      throw new ConvexError("past_date");
    }

    const clinic = await ctx.db.get(slot.clinicId);
    if (clinic === null) throw new ConvexError("not_found");
    if (clinic.status !== APPROVAL_STATUS.APPROVED)
      throw new ConvexError("doctor_pending");
    const doctor = await ctx.db.get(clinic.doctorId);
    if (doctor === null || doctor.status !== APPROVAL_STATUS.APPROVED)
      throw new ConvexError("doctor_pending");

    // Daily cap.
    if (clinic.maxPerDay > 0) {
      const dayBookings = await ctx.db
        .query("appointments")
        .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
        .filter((q) =>
          q.and(
            q.eq(q.field("date"), slot.date),
            q.neq(q.field("status"), APPOINTMENT_STATUS.CANCELLED),
          ),
        )
        .collect();
      if (dayBookings.length >= clinic.maxPerDay) {
        throw new ConvexError("day_full");
      }
    }

    const bookingNumber = await genBookingNumber(ctx);
    const now = Date.now();
    const method = paymentMethod ?? PAYMENT_METHOD.CASH;
    const isOnline = method === PAYMENT_METHOD.ZAIN_CASH || method === PAYMENT_METHOD.CARD;
    const paymentReference = isOnline ? genPaymentReference() : undefined;

    const appointmentId = await ctx.db.insert("appointments", {
      bookingNumber,
      patientId: auth.user._id,
      doctorId: doctor._id,
      clinicId: clinic._id,
      slotId,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      fee: clinic.consultationFee,
      status: APPOINTMENT_STATUS.CONFIRMED,
      paymentStatus: isOnline ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.UNPAID,
      paymentMethod: method,
      paymentProvider: isOnline ? paymentProvider : undefined,
      paymentReference,
      patientNote: patientNote?.trim() || undefined,
      reviewed: false,
      createdAt: now,
    });

    // Create the pending payment record for online methods. This row is the
    // seam where a real gateway (Zain Cash API / Stripe) will later update the
    // status to paid/failed — until then it stays pending.
    if (isOnline) {
      await ctx.db.insert("payments", {
        appointmentId,
        userId: auth.user._id,
        patientId: auth.user._id,
        doctorId: doctor._id,
        amount: clinic.consultationFee,
        currency: "IQD",
        method,
        provider: paymentProvider,
        status: "pending",
        reference: paymentReference,
        createdAt: now,
      });
    }

    // Claim the slot (the only writer of this doc — safe against double booking).
    const bookedCount = slot.bookedCount + 1;
    await ctx.db.patch(slot._id, {
      bookedCount,
      status: bookedCount >= slot.maxBookings ? "booked" : slot.status,
    });

    await notify(
      ctx,
      auth.user._id,
      NOTIFICATION_TYPE.BOOKING_CREATED,
      {
        ar: `تم إنشاء حجزك بنجاح 🎉 (${bookingNumber})`,
        en: `Your booking was created 🎉 (${bookingNumber})`,
        ku: `ڕاهێنانەکەت بە سەرکەوتوویی دروستکرا 🎉 (${bookingNumber})`,
      },
      `/appointments/${appointmentId}`,
      appointmentId,
    );
    await notify(
      ctx,
      doctor.userId,
      NOTIFICATION_TYPE.NEW_BOOKING,
      {
        ar: `حجز جديد من ${auth.user.fullName ?? "مريض"}`,
        en: `New booking from ${auth.user.fullName ?? "a patient"}`,
        ku: `ڕاهێنانی نوێ لە ${auth.user.fullName ?? "نەخۆش"}`,
      },
      `/doctor/appointments/${appointmentId}`,
      appointmentId,
    );

    // In-app reminder for bookings happening today or tomorrow (the scheduled
    // reminder job can extend this to all appointments before production).
    const today = dateInDays(0);
    const tomorrow = dateInDays(1);
    if (slot.date === today || slot.date === tomorrow) {
      await notify(
        ctx,
        auth.user._id,
        NOTIFICATION_TYPE.REMINDER,
        {
          ar: `تذكير: موعدك ${slot.date} الساعة ${formatTime12(slot.startTime, "ar")}`,
          en: `Reminder: your appointment is at ${formatTime12(slot.startTime, "en")}`,
          ku: `بیرخستنەوە: ڕاهێنانەکەت کاتژمێر ${formatTime12(slot.startTime, "ku")}`,
        },
        `/appointments/${appointmentId}`,
        appointmentId,
      );
      // Marked so the 24h cron job does not send a duplicate reminder.
      await ctx.db.patch(appointmentId, { reminderSent: true });
    }

    return { appointmentId, bookingNumber };
  },
});

/** Enriched appointment, only for the patient, the doctor, or an admin. */
export const getById = query({
  args: { id: v.id("appointments") },
  handler: async (ctx, { id }) => {
    const appt = await ctx.db.get(id);
    if (appt === null) throw new ConvexError("not_found");
    const auth = await requireUser(ctx);
    const doctor = await ctx.db.get(appt.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    const isAdmin =
      auth.user.role === ROLES.ADMIN &&
      (await ctx.db
        .query("admin_users")
        .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
        .first()) !== null;
    if (appt.patientId !== auth.user._id && !isDoctorOwner && !isAdmin) {
      throw new ConvexError("not_authorized");
    }
    return await enrich(ctx, appt);
  },
});

/** Patient's own appointments. */
export const listMine = query({
  args: {
    scope: v.optional(
      v.union(
        v.literal("upcoming"),
        v.literal("past"),
        v.literal("completed"),
        v.literal("cancelled"),
        v.literal("all"),
      ),
    ),
  },
  handler: async (ctx, { scope = "upcoming" }) => {
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const rows = await ctx.db
      .query("appointments")
      .withIndex("by_patient", (q) => q.eq("patientId", auth.user._id))
      .collect();
    const today = dateInDays(0);
    const now = nowMinutes();
    const filtered = rows.filter((a) => {
      if (scope === "completed") return a.status === APPOINTMENT_STATUS.COMPLETED;
      if (scope === "cancelled") return a.status === APPOINTMENT_STATUS.CANCELLED;
      const active = a.status === APPOINTMENT_STATUS.CONFIRMED || a.status === APPOINTMENT_STATUS.PENDING;
      if (scope === "upcoming") {
        if (!active) return false;
        if (a.date > today) return true;
        if (a.date === today) return timeToMinutes(a.endTime) > now;
        return false;
      }
      if (scope === "past") {
        if (active) return false;
        if (a.date < today) return true;
        if (a.date === today) return timeToMinutes(a.endTime) <= now;
        return true; // future dates but cancelled/noshow land in past too
      }
      return true;
    });
    const sorted = filtered.sort((a, b) => {
      const ka = `${a.date} ${a.startTime}`;
      const kb = `${b.date} ${b.startTime}`;
      return scope === "upcoming" ? ka.localeCompare(kb) : kb.localeCompare(ka);
    });
    return await Promise.all(sorted.map((a) => enrich(ctx, a)));
  },
});

/** Appointments for the signed-in doctor's clinic. */
export const listForDoctor = query({
  args: {
    scope: v.optional(
      v.union(
        v.literal("today"),
        v.literal("upcoming"),
        v.literal("past"),
        v.literal("all"),
      ),
    ),
    status: v.optional(v.string()),
  },
  handler: async (ctx, { scope = "all", status }) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null) return [];

    const rows = await ctx.db
      .query("appointments")
      .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
      .collect();
    const today = dateInDays(0);
    const now = nowMinutes();
    const filtered = rows.filter((a) => {
      if (status && a.status !== status) return false;
      if (scope === "today") return a.date === today && a.status !== APPOINTMENT_STATUS.CANCELLED;
      if (scope === "upcoming") {
        const active = a.status === APPOINTMENT_STATUS.CONFIRMED || a.status === APPOINTMENT_STATUS.PENDING;
        if (!active) return false;
        if (a.date > today) return true;
        return a.date === today && timeToMinutes(a.endTime) > now;
      }
      if (scope === "past") {
        if (a.status === APPOINTMENT_STATUS.COMPLETED || a.status === APPOINTMENT_STATUS.NO_SHOW) return true;
        if (a.status === APPOINTMENT_STATUS.CANCELLED) return true;
        if (a.date < today) return true;
        return a.date === today && timeToMinutes(a.endTime) <= now;
      }
      return true;
    });
    const sorted = filtered.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    return await Promise.all(sorted.map((a) => enrich(ctx, a)));
  },
});

/** Today + upcoming counts and today's list for the doctor dashboard. */
export const doctorDashboard = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null) {
      return { today: [], todayCount: 0, upcomingCount: 0, totalCount: 0, completedCount: 0, cancelledCount: 0, clinicStatus: null };
    }

    const rows = await ctx.db
      .query("appointments")
      .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
      .collect();
    const today = dateInDays(0);
    const now = nowMinutes();

    const todayRows = rows
      .filter(
        (a) =>
          a.date === today &&
          a.status !== APPOINTMENT_STATUS.CANCELLED &&
          timeToMinutes(a.endTime) > now,
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const upcomingRows = rows.filter((a) => {
      const active = a.status === APPOINTMENT_STATUS.CONFIRMED || a.status === APPOINTMENT_STATUS.PENDING;
      if (!active) return false;
      if (a.date > today) return true;
      return a.date === today && timeToMinutes(a.endTime) > now;
    });

    return {
      today: await Promise.all(todayRows.map((a) => enrich(ctx, a))),
      todayCount: todayRows.length,
      upcomingCount: upcomingRows.length,
      totalCount: rows.length,
      completedCount: rows.filter((a) => a.status === APPOINTMENT_STATUS.COMPLETED).length,
      cancelledCount: rows.filter((a) => a.status === APPOINTMENT_STATUS.CANCELLED).length,
      clinicStatus: clinic.status,
    };
  },
});

/** Doctor sets appointment outcome (completed / no_show / cancelled). */
export const setStatus = mutation({
  args: {
    id: v.id("appointments"),
    status: v.union(
      v.literal(APPOINTMENT_STATUS.COMPLETED),
      v.literal(APPOINTMENT_STATUS.NO_SHOW),
      v.literal(APPOINTMENT_STATUS.CANCELLED),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { id, status, reason }) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const appt = await ctx.db.get(id);
    if (appt === null) throw new ConvexError("not_found");
    const doctor = await ctx.db.get(appt.doctorId);
    if (doctor === null || doctor.userId !== auth.user._id)
      throw new ConvexError("not_authorized");
    if (appt.status === APPOINTMENT_STATUS.COMPLETED)
      throw new ConvexError("already_completed");

    if (status === APPOINTMENT_STATUS.COMPLETED || status === APPOINTMENT_STATUS.NO_SHOW) {
      const today = dateInDays(0);
      const startMin = timeToMinutes(appt.startTime);
      const canClose = appt.date < today || (appt.date === today && startMin <= nowMinutes());
      if (!canClose) throw new ConvexError("too_early");
    }

    await ctx.db.patch(appt._id, {
      status,
      cancellationReason: reason?.trim() || appt.cancellationReason,
      cancelledBy: status === APPOINTMENT_STATUS.CANCELLED ? "doctor" : appt.cancelledBy,
      updatedAt: Date.now(),
    });

    if (status === APPOINTMENT_STATUS.CANCELLED) {
      await releaseSlot(ctx, appt.slotId);
      await setCommissionStatusForAppointment(
        ctx,
        appt._id,
        COMMISSION_STATUS.CANCELLED,
      );
      await notify(
        ctx,
        appt.patientId,
        NOTIFICATION_TYPE.CANCELLED,
        {
          ar: "تم إلغاء موعدك من قبل العيادة",
          en: "Your appointment was cancelled by the clinic",
          ku: "ڕاهێنانەکەت لەلایەن کلینیکەکەوە هەڵوەشایەوە",
        },
        `/appointments/${appt._id}`,
      );
    }

    // Completed visit → Maw3idi commission is created (earned if the fee is
    // already collected, pending otherwise — flips to earned on recordPayment).
    if (status === APPOINTMENT_STATUS.COMPLETED) {
      await ensureCommissionForAppointment(ctx, appt._id);
    }
    return { ok: true };
  },
});


async function releaseSlot(ctx: MutationCtx, slotId: Doc<"appointment_slots">["_id"]) {
  const slot = await ctx.db.get(slotId);
  if (slot === null) return;
  await ctx.db.patch(slot._id, {
    bookedCount: Math.max(0, slot.bookedCount - 1),
    status: "available",
  });
}

/** Cancel an appointment (patient within the cancel window, doctor anytime). */
export const cancel = mutation({
  args: {
    id: v.id("appointments"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { id, reason }) => {
    const auth = await requireUser(ctx);
    const appt = await ctx.db.get(id);
    if (appt === null) throw new ConvexError("not_found");
    if (
      appt.status === APPOINTMENT_STATUS.COMPLETED ||
      appt.status === APPOINTMENT_STATUS.CANCELLED ||
      appt.status === APPOINTMENT_STATUS.NO_SHOW
    ) {
      throw new ConvexError("cannot_cancel");
    }
    const doctor = await ctx.db.get(appt.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    const isPatientOwner = appt.patientId === auth.user._id;
    if (!isDoctorOwner && !isPatientOwner) throw new ConvexError("not_authorized");

    if (isPatientOwner) {
      const windowMin = await getCancelWindowMinutes(ctx);
      const [h, m] = appt.startTime.split(":").map(Number);
      const startDate = parseDateStr(appt.date);
      startDate.setHours(h, m, 0, 0);
      const minutesUntil = (startDate.getTime() - Date.now()) / 60000;
      if (minutesUntil < windowMin) {
        throw new ConvexError("cannot_cancel");
      }
    }

    await ctx.db.patch(appt._id, {
      status: APPOINTMENT_STATUS.CANCELLED,
      cancellationReason: reason?.trim() || undefined,
      cancelledBy: isPatientOwner ? "patient" : "doctor",
      updatedAt: Date.now(),
    });
    await releaseSlot(ctx, appt.slotId);
    // Defensive: void any commission tied to this appointment.
    await setCommissionStatusForAppointment(
      ctx,
      appt._id,
      COMMISSION_STATUS.CANCELLED,
    );

    // A cancelled booking voids any pending online payment attempt.
    const cancelledPayment = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .first();
    if (cancelledPayment !== null && cancelledPayment.status === "pending") {
      await ctx.db.patch(cancelledPayment._id, { status: "failed" });
    }

    if (isPatientOwner) {
      await notify(
        ctx,
        doctor!.userId,
        NOTIFICATION_TYPE.CANCELLED,
        {
          ar: "ألغى المريض موعده",
          en: "A patient cancelled their appointment",
          ku: "نەخۆشەکە ڕاهێنانەکەی هەڵوەشاندەوە",
        },
        `/doctor/appointments/${appt._id}`,
      );
    } else {
      await notify(
        ctx,
        appt.patientId,
        NOTIFICATION_TYPE.CANCELLED,
        {
          ar: "تم إلغاء موعدك من قبل العيادة",
          en: "Your appointment was cancelled by the clinic",
          ku: "ڕاهێنانەکەت لەلایەن کلینیکەکەوە هەڵوەشایەوە",
        },
        `/appointments/${appt._id}`,
      );
    }
    return { ok: true };
  },
});

/** Reschedule to a new slot of the same clinic (patient or doctor). */
export const reschedule = mutation({
  args: {
    id: v.id("appointments"),
    newSlotId: v.id("appointment_slots"),
  },
  handler: async (ctx, { id, newSlotId }) => {
    const auth = await requireUser(ctx);
    const appt = await ctx.db.get(id);
    if (appt === null) throw new ConvexError("not_found");
    if (
      appt.status === APPOINTMENT_STATUS.COMPLETED ||
      appt.status === APPOINTMENT_STATUS.CANCELLED ||
      appt.status === APPOINTMENT_STATUS.NO_SHOW
    ) {
      throw new ConvexError("cannot_reschedule");
    }
    const doctor = await ctx.db.get(appt.doctorId);
    const isDoctorOwner = doctor?.userId === auth.user._id;
    const isPatientOwner = appt.patientId === auth.user._id;
    if (!isDoctorOwner && !isPatientOwner) throw new ConvexError("not_authorized");

    const slot = await ctx.db.get(newSlotId);
    if (slot === null) throw new ConvexError("not_found");
    if (slot.clinicId !== appt.clinicId) throw new ConvexError("invalid_input");
    if (slot.status === "blocked" || slot.bookedCount >= slot.maxBookings)
      throw new ConvexError("slot_taken");
    if (slot.date < dateInDays(0)) throw new ConvexError("past_date");
    if (slot.date === dateInDays(0) && timeToMinutes(slot.endTime) <= nowMinutes()) {
      throw new ConvexError("past_date");
    }

    const newApptId = await ctx.db.insert("appointments", {
      bookingNumber: await genBookingNumber(ctx),
      patientId: appt.patientId,
      doctorId: appt.doctorId,
      clinicId: appt.clinicId,
      slotId: slot._id,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      fee: appt.fee,
      status: APPOINTMENT_STATUS.CONFIRMED,
      paymentStatus: appt.paymentStatus,
      paymentMethod: appt.paymentMethod,
      paymentProvider: appt.paymentProvider,
      paymentReference: appt.paymentReference,
      patientNote: appt.patientNote,
      reviewed: false,
      rescheduledFromId: appt._id,
      createdAt: Date.now(),
    });

    await ctx.db.patch(appt._id, {
      status: APPOINTMENT_STATUS.CANCELLED,
      rescheduledToId: newApptId,
      cancelledBy: isPatientOwner ? "patient" : "doctor",
      updatedAt: Date.now(),
    });
    await releaseSlot(ctx, appt.slotId);
    // Carry the payment record over to the rescheduled appointment.
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appt._id))
      .first();
    if (payment !== null && payment.status !== "paid") {
      await ctx.db.patch(payment._id, { appointmentId: newApptId });
    }

    const bookedCount = slot.bookedCount + 1;
    await ctx.db.patch(slot._id, {
      bookedCount,
      status: bookedCount >= slot.maxBookings ? "booked" : slot.status,
    });

    await notify(
      ctx,
      appt.patientId,
      NOTIFICATION_TYPE.RESCHEDULED,
      {
        ar: `تم إعادة جدولة موعدك إلى ${slot.date} ${formatTime12(slot.startTime, "ar")}`,
        en: `Your appointment was rescheduled to ${slot.date} ${formatTime12(slot.startTime, "en")}`,
        ku: `ڕاهێنانەکەت گۆڕدرا بۆ ${slot.date} ${formatTime12(slot.startTime, "ku")}`,
      },
      `/appointments/${newApptId}`,
    );
    await notify(
      ctx,
      doctor!.userId,
      NOTIFICATION_TYPE.RESCHEDULED,
      {
        ar: "تمت إعادة جدولة حجز",
        en: "An appointment was rescheduled",
        ku: "ڕاهێنانێک گۆڕدرا",
      },
      `/doctor/appointments/${newApptId}`,
    );
    return { appointmentId: newApptId };
  },
});
