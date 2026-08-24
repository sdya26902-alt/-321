import { DoctorApptCard } from "@/components/DoctorApptCard";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatNumber, weekdayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { CalendarDays, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";

export default function DoctorCalendar() {
  const { t, lang } = useI18n();
  const appointments = useQuery(api.appointments.listForDoctor, { scope: "all" });

  const days = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    }
    return out;
  }, []);

  const [selected, setSelected] = useState(days[0]);

  if (appointments === undefined) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-20 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        {t("common.loading")}
      </div>
    );
  }

  const byDay = (date: string) =>
    appointments
      .filter((a) => a.date === date && (a.status === "confirmed" || a.status === "pending"))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const dayList = byDay(selected);
  const activeIndex = days.indexOf(selected);

  return (
    <div>
      <h1 className="text-2xl font-black">{t("doctorApp.calendar")}</h1>

      {/* Day strip */}
      <div className="scrollbar-none -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {days.map((date, i) => {
          const count = byDay(date).length;
          const isSelected = date === selected;
          const isToday = i === 0;
          return (
            <button
              key={date}
              type="button"
              onClick={() => setSelected(date)}
              className={cn(
                "relative flex min-w-[76px] shrink-0 flex-col items-center gap-0.5 rounded-2xl border px-3 py-2.5 transition-all",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-foreground hover:border-primary/50",
              )}
            >
              <span className={cn("text-xs font-semibold", isSelected ? "text-primary-foreground/90" : "text-muted-foreground")}>
                {isToday ? t("day.today") : weekdayLabel(new Date(date + "T00:00:00").getDay(), lang, t)}
              </span>
              <span className="text-xl font-extrabold leading-tight">{formatNumber(Number(date.slice(8)), lang)}</span>
              {count > 0 && (
                <span
                  className={cn(
                    "absolute -top-1 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-black",
                    isSelected ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected day */}
      <h2 className="mt-6 text-base font-black">{formatDate(selected, lang)}</h2>
      {dayList.length === 0 ? (
        <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <CalendarDays className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-bold text-muted-foreground">{t("appt.empty.today")}</p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {dayList.map((a) => (
            <DoctorApptCard key={a._id} a={a} />
          ))}
        </div>
      )}

      {activeIndex === 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          {t("doctorApp.availability.sub")}
        </p>
      )}
    </div>
  );
}
