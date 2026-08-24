import type { Lang } from "./i18n";

const WEEKDAYS_AR = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

export function weekdayIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function weekdayLabel(index: number, lang: Lang, t: (k: string) => string): string {
  const key = ["day.sunday", "day.monday", "day.tuesday", "day.wednesday", "day.thursday", "day.friday", "day.saturday"][index];
  return key ? t(key) : WEEKDAYS_AR[index] ?? "";
}

export function formatPrice(n: number, lang: Lang, t: (k: string) => string): string {
  const currency = t("common.currency");
  const digits = formatNumber(n, lang);
  return `${digits} ${currency}`;
}

export function formatNumber(n: number, lang: Lang): string {
  const locale = lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb" : "en-US";
  try {
    return new Intl.NumberFormat(locale).format(n);
  } catch {
    return new Intl.NumberFormat("en-US").format(n);
  }
}

/** "الاثنين 14 أغسطس" / "Monday, Aug 14" */
export function formatDate(dateStr: string, lang: Lang): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const locale = lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb" : "en-US";
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatDateShort(dateStr: string, lang: Lang): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const locale = lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb" : "en-US";
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(date);
  } catch {
    return date.toDateString();
  }
}

/** "9:00 صباحًا" / "1:00 مساءً" / "5:30 مساءً" from "HH:MM" (12-hour always). */
export function formatTime(time: string, lang: Lang, t?: (k: string) => string): string {
  const [h, m] = time.split(":").map(Number);
  const minutes = h * 60 + m;
  const isPM = minutes >= 720;
  let hour12 = h % 12;
  if (hour12 === 0) hour12 = 12;
  const mm = String(m).padStart(2, "0");
  const am = t ? t("time.am") : lang === "ar" ? "صباحًا" : lang === "ku" ? "بەرەبەیانی" : "AM";
  const pm = t ? t("time.pm") : lang === "ar" ? "مساءً" : lang === "ku" ? "پاشنیوەڕۆ" : "PM";
  return `${hour12}:${mm} ${isPM ? pm : am}`;
}

/** Relative time like "قبل 5 دقائق" */
export function relativeTime(ts: number, lang: Lang): string {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return lang === "ar" ? "الآن" : lang === "ku" ? "ئێستا" : "now";
  if (minutes < 60) {
    if (lang === "ar") return `قبل ${minutes} دقيقة`;
    if (lang === "ku") return `پێش ${minutes} خولەک`;
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    if (lang === "ar") return `قبل ${hours} ساعة`;
    if (lang === "ku") return `پێش ${hours} کاتژمێر`;
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (lang === "ar") return `قبل ${days} يوم`;
  if (lang === "ku") return `پێش ${days} ڕۆژ`;
  return `${days}d ago`;
}

/** 0=Sun..6=Sat for a given Date */
export function dayOfWeekFromDate(date: Date): number {
  return date.getDay();
}

/** Today as "yyyy-mm-dd" in the user's local timezone (not UTC). */
export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
