import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

// Built-in Convex scheduler (free, no external cron service). Runs the
// appointment-reminder job hourly at minute 5 UTC; it sends the 24h and 1h
// in-app reminders. The job is an internalMutation so users cannot trigger
// it directly; SMS/WhatsApp mirroring can later hook into lib/helpers.notify
// without schema changes.
// (cron registration re-verified during interactive QA)

const crons = cronJobs();

crons.hourly(
  "send-appointment-reminders",
  { minuteUTC: 5 },
  internal.reminders.sendAppointmentReminders,
);

export default crons;
