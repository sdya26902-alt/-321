import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, GenericId } from "convex/values";
import { Doc } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";
import { ACCOUNT_STATUS, NOTIFICATION_TYPE, ROLES } from "../schema";

export type AuthUser = Doc<"users"> | null;

/** Signed-in user + doc, or null. */
export async function getAuthUser(
  ctx: QueryCtx | MutationCtx,
): Promise<{ userId: GenericId<"users">; user: Doc<"users"> } | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  const user = await ctx.db.get(userId);
  if (user === null) return null;
  return { userId, user };
}

/** Throws unless signed in. */
export async function requireUser(ctx: QueryCtx | MutationCtx) {
  const auth = await getAuthUser(ctx);
  if (auth === null) throw new ConvexError("not_authenticated");
  if (auth.user.status === ACCOUNT_STATUS.SUSPENDED) {
    throw new ConvexError("suspended");
  }
  return auth;
}

/** Throws unless the signed-in user has one of the given roles. */
export async function requireRole(
  ctx: QueryCtx | MutationCtx,
  roles: string[],
) {
  const auth = await requireUser(ctx);
  if (!roles.includes(auth.user.role ?? ROLES.PATIENT)) {
    throw new ConvexError("not_authorized");
  }
  return auth;
}

export type LocalizedText = { ar: string; en: string; ku: string };

function pick(lang: string | undefined, text: LocalizedText) {
  if (lang === "en") return text.en;
  if (lang === "ku") return text.ku;
  return text.ar;
}

/**
 * Create an in-app notification for a user. relatedId ties the notification
 * to a domain row (appointment / settlement / doctor id) for future deep
 * links and SMS/WhatsApp mirroring.
 */
export async function notify(
  ctx: MutationCtx,
  userId: GenericId<"users">,
  type: (typeof NOTIFICATION_TYPE)[keyof typeof NOTIFICATION_TYPE],
  text: LocalizedText,
  link?: string,
  relatedId?: string,
) {
  const user = await ctx.db.get(userId);
  if (user === null) return;
  await ctx.db.insert("notifications", {
    userId,
    type,
    title: pick(user.language, text),
    body: pick(user.language, text),
    link,
    relatedId,
    isRead: false,
    createdAt: Date.now(),
  });
}

const BOOKING_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Unique booking number like MW-7F3K2A. */
export async function genBookingNumber(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 10; attempt++) {
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      suffix += BOOKING_ALPHABET[Math.floor(Math.random() * BOOKING_ALPHABET.length)];
    }
    const number = `MW-${suffix}`;
    const existing = await ctx.db
      .query("appointments")
      .withIndex("by_booking_number", (q) => q.eq("bookingNumber", number))
      .first();
    if (existing === null) return number;
  }
  throw new ConvexError("booking_number_failed");
}

// ---------------------------------------------------------------------------
// Date/time helpers — all local-time based ("yyyy-mm-dd", "HH:MM" 24h)
// ---------------------------------------------------------------------------

export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Local weekday 0=Sun .. 6=Sat for a date string. */
export function weekdayOf(dateStr: string): number {
  return parseDateStr(dateStr).getDay();
}

export function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * 12-hour display time for user-facing strings (notifications, reminders):
 * "09:00" → "9:00 صباحًا" (ar) / "9:00 AM" (en) / "9:00 بەرەبەیانی" (ku).
 * Never show raw 24h "17:30" to end users.
 */
export function formatTime12(
  time: string,
  lang: "ar" | "en" | "ku",
): string {
  const [h, m] = time.split(":").map(Number);
  const isPM = h >= 12;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(m).padStart(2, "0");
  if (lang === "ar") return `${hour12}:${mm} ${isPM ? "مساءً" : "صباحًا"}`;
  if (lang === "ku") return `${hour12}:${mm} ${isPM ? "پاشنیوەڕۆ" : "بەرەبەیانی"}`;
  return `${hour12}:${mm} ${isPM ? "PM" : "AM"}`;
}

/** "yyyy-mm-dd" for `daysFromNow` days from today (local). */
export function dateInDays(daysFromNow: number): string {
  return toDateStr(addDays(new Date(), daysFromNow));
}

export function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Next 14 calendar days starting today (local date strings). */
export function nextDates(count = 14): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(dateInDays(i));
  return out;
}
