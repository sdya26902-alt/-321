import { internalMutation, mutation, MutationCtx } from "./_generated/server";
import { dateInDays, formatTime12, notify, nowMinutes, timeToMinutes } from "./lib/helpers";
import { APPOINTMENT_STATUS, NOTIFICATION_TYPE } from "./schema";

/**
 * Reminder job — runs hourly via the built-in Convex cron (crons.ts, free —
 * no external scheduler). Sends two in-app reminders per confirmed appointment:
 *   - ~24h before (appointment today or tomorrow)
 *   - ~1h before (appointment starting within the next 60 minutes)
 * Each fires once per appointment (`reminderSent` / `reminder1hSent`).
 * The same hook can later mirror the reminder through SMS/WhatsApp via the
 * messaging service without touching the auth flow.
 */
async function runReminders(ctx: MutationCtx) {
    const today = dateInDays(0);
    const tomorrow = dateInDays(1);
    const now = nowMinutes();
    const rows = await ctx.db
      .query("appointments")
      .withIndex("by_status", (q) => q.eq("status", APPOINTMENT_STATUS.CONFIRMED))
      .collect();
    let sent = 0;

    for (const appt of rows) {
      // --- 24h reminder (once) ---
      if (!appt.reminderSent && (appt.date === today || appt.date === tomorrow)) {
        await ctx.db.patch(appt._id, { reminderSent: true });
        await notify(
          ctx,
          appt.patientId,
          NOTIFICATION_TYPE.REMINDER,
          {
            ar: `تذكير: موعدك يوم ${appt.date} الساعة ${formatTime12(appt.startTime, "ar")}`,
            en: `Reminder: your appointment is on ${appt.date} at ${formatTime12(appt.startTime, "en")}`,
            ku: `بیرخستنەوە: ڕاهێنانەکەت لە ڕۆژی ${appt.date} کاتژمێر ${formatTime12(appt.startTime, "ku")}`,
          },
          `/appointments/${appt._id}`,
          appt._id,
        );
        sent++;
      }

      // --- 1h reminder (once) ---
      if (!appt.reminder1hSent && appt.date === today) {
        const startMin = timeToMinutes(appt.startTime);
        if (startMin > now && startMin - now <= 60) {
          await ctx.db.patch(appt._id, { reminder1hSent: true });
          await notify(
            ctx,
            appt.patientId,
            NOTIFICATION_TYPE.REMINDER,
            {
              ar: `تذكير أخير: موعدك بعد ساعة تقريبًا — ${formatTime12(appt.startTime, "ar")}`,
              en: `Last reminder: your appointment is in about an hour — ${formatTime12(appt.startTime, "en")}`,
              ku: `بیرخستنەوەی کۆتایی: ڕاهێنانەکەت نزیکەی کاتژمێرێکی ترە — ${formatTime12(appt.startTime, "ku")}`,
            },
            `/appointments/${appt._id}`,
            appt._id,
          );
          sent++;
        }
      }
    }
    return { sent };
}

/** Hourly cron entrypoint (crons.ts) — runs the same job as checkNow. */
export const sendAppointmentReminders = internalMutation({
  args: {},
  handler: async (ctx) => runReminders(ctx),
});

/**
 * On-demand fallback for environments where the built-in cron scheduler is not
 * available (e.g. some dev backends): the app shells call this on load so the
 * 24h/1h reminders still fire. Fully idempotent (reminderSent flags).
 */
export const checkNow = mutation({
  args: {},
  handler: async (ctx) => runReminders(ctx),
});
