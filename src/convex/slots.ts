import { v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import {
  dateInDays,
  minutesToTime,
  nowMinutes,
  timeToMinutes,
  weekdayOf,
} from "./lib/helpers";
import { APPROVAL_STATUS } from "./schema";

const MAX_SLOTS_PER_DAY = 60;

/**
 * Materialize the day's appointment slots for a clinic based on its weekly
 * schedule (doctor_availability rows override the clinic defaults). Slots are
 * only created for the future; already-generated slots are left untouched so
 * booked slots are never duplicated or moved. Idempotent.
 */
export const ensureSlotsForDate = mutation({
  args: { clinicId: v.id("clinics"), date: v.string() },
  handler: async (ctx, { clinicId, date }) => {
    const clinic = await ctx.db.get(clinicId);
    if (clinic === null) return { created: 0 };
    if (clinic.status !== APPROVAL_STATUS.APPROVED) return { created: 0 };

    const wd = weekdayOf(date);
    const rows = await ctx.db
      .query("doctor_availability")
      .withIndex("by_clinic_day", (q) =>
        q.eq("clinicId", clinicId).eq("dayOfWeek", wd),
      )
      .collect();
    const activeRows = rows.filter((r) => r.isActive);

    // Effective sessions for this weekday.
    const sessions: { start: string; end: string }[] = [];
    if (activeRows.length > 0) {
      for (const r of activeRows) sessions.push({ start: r.startTime, end: r.endTime });
    } else if (clinic.workingDays.includes(wd)) {
      sessions.push({ start: clinic.workStart, end: clinic.workEnd });
    }
    if (sessions.length === 0) return { created: 0 };

    // Existing slots for the day (skip regeneration of anything present).
    const existing = await ctx.db
      .query("appointment_slots")
      .withIndex("by_clinic_date", (q) =>
        q.eq("clinicId", clinicId).eq("date", date),
      )
      .collect();
    const existingByStart = new Map(existing.map((s) => [s.startTime, s]));

    const today = dateInDays(0);
    const startMin = nowMinutes();
    let created = 0;
    for (const session of sessions) {
      let t = timeToMinutes(session.start);
      const end = timeToMinutes(session.end);
      while (t < end && created < MAX_SLOTS_PER_DAY) {
        const startTime = minutesToTime(t);
        let endTime = minutesToTime(Math.min(t + clinic.slotDurationMinutes, end));
        if (endTime <= startTime) break;
        // Only materialize future slots: everything on later days, and for
        // today only the ones that have not ended yet. (Past dates never get
        // new slots.)
        const isFutureSlot =
          date > today || (date === today && timeToMinutes(endTime) > startMin);
        if (isFutureSlot && !existingByStart.has(startTime)) {
          await ctx.db.insert("appointment_slots", {
            clinicId,
            doctorId: clinic.doctorId,
            date,
            startTime,
            endTime,
            status: "available",
            maxBookings: clinic.maxPerSlot,
            bookedCount: 0,
            createdAt: Date.now(),
          });
          created++;
          if (clinic.maxPerDay > 0 && created >= clinic.maxPerDay) break;
        }
        t += clinic.slotDurationMinutes;
      }
    }
    return { created };
  },
});

export type SlotView = {
  _id: Doc<"appointment_slots">["_id"];
  startTime: string;
  endTime: string;
  status: "available" | "booked" | "blocked" | "past" | "full";
};

/** Slots for one clinic+date, with a computed patient-facing status. */
export const listForDate = query({
  args: { clinicId: v.id("clinics"), date: v.string() },
  handler: async (ctx, { clinicId, date }) => {
    const slots = await ctx.db
      .query("appointment_slots")
      .withIndex("by_clinic_date", (q) =>
        q.eq("clinicId", clinicId).eq("date", date),
      )
      .collect();

    const now = nowMinutes();
    const views: SlotView[] = slots
      .filter((s) => {
        // Only show future slots for today; all slots for later dates.
        if (date === dateInDays(0)) {
          return timeToMinutes(s.endTime) > now;
        }
        return true;
      })
      .map((s) => {
        let status: SlotView["status"] = s.status;
        if (s.status === "available" && s.bookedCount >= s.maxBookings) {
          status = "full";
        }
        return {
          _id: s._id,
          startTime: s.startTime,
          endTime: s.endTime,
          status,
        };
      });
    views.sort((a, b) => a.startTime.localeCompare(b.startTime));
    return views;
  },
});

/**
 * Effective working weekdays for a clinic: doctor_availability rows override
 * the clinic's default schedule (inactive rows turn a default day off, active
 * rows add a day). Shared by the public queries and the doctor search filter.
 */
export async function getEffectiveWorkingDays(
  ctx: QueryCtx,
  clinicId: Doc<"clinics">["_id"],
): Promise<number[]> {
  const clinic = await ctx.db.get(clinicId);
  if (clinic === null) return [];
  const rows = await ctx.db
    .query("doctor_availability")
    .withIndex("by_clinic", (q) => q.eq("clinicId", clinicId))
    .collect();
  const active = new Set(rows.filter((r) => r.isActive).map((r) => r.dayOfWeek));
  const inactive = new Set(rows.filter((r) => !r.isActive).map((r) => r.dayOfWeek));
  const days = new Set<number>();
  for (const d of clinic.workingDays) {
    if (!inactive.has(d)) days.add(d);
  }
  for (const d of active) days.add(d);
  return [...days].sort((a, b) => a - b);
}

/** Effective working weekdays for a clinic (availability rows override defaults). */
export const effectiveWorkingDays = query({
  args: { clinicId: v.id("clinics") },
  handler: async (ctx, { clinicId }) => getEffectiveWorkingDays(ctx, clinicId),
});
