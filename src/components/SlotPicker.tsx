import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatNumber, formatTime, weekdayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { CalendarDays, Clock, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export type PickedSlot = {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
};

function nextDates(count: number): { date: string; day: number; month: number; weekday: number }[] {
  const out: { date: string; day: number; month: number; weekday: number }[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    out.push({
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      day: d.getDate(),
      month: d.getMonth() + 1,
      weekday: d.getDay(),
    });
  }
  return out;
}

export function SlotPicker({
  clinicId,
  workingWeekdays,
  onPick,
  picked,
}: {
  clinicId: string;
  workingWeekdays: number[];
  onPick: (slot: PickedSlot) => void;
  picked?: PickedSlot | null;
}) {
  const { t, lang } = useI18n();
  const dates = useMemo(() => nextDates(14), []);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const availableDates = dates.filter((d) => workingWeekdays.includes(d.weekday));

  const ensureSlots = useMutation(api.slots.ensureSlotsForDate);
  const slots = useQuery(
    api.slots.listForDate,
    selectedDate && clinicId
      ? { clinicId: clinicId as Id<"clinics">, date: selectedDate }
      : "skip",
  );

  useEffect(() => {
    if (!selectedDate) {
      setSelectedDate(availableDates[0]?.date ?? null);
      return;
    }
    if (clinicId) {
      ensureSlots({ clinicId: clinicId as Id<"clinics">, date: selectedDate }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, clinicId]);

  if (availableDates.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-muted/40 px-6 py-10 text-center">
        <CalendarDays className="h-8 w-8 text-muted-foreground/60" />
        <p className="text-sm font-medium text-muted-foreground">{t("doctor.noSlots")}</p>
      </div>
    );
  }

  const active = selectedDate ?? availableDates[0].date;

  return (
    <div className="flex flex-col gap-4">
      {/* Date strip */}
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {availableDates.map((d) => {
          const isSelected = d.date === active;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelectedDate(d.date)}
              className={cn(
                "flex min-w-[76px] shrink-0 flex-col items-center gap-0.5 rounded-2xl border px-3 py-2.5 transition-all",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-foreground hover:border-primary/50 hover:bg-secondary",
              )}
            >
              <span className={cn("text-xs font-semibold", isSelected ? "text-primary-foreground/90" : "text-muted-foreground")}>
                {d.day === dates[0].day ? t("day.today") : weekdayLabel(d.weekday, lang, t)}
              </span>
              <span className="text-xl font-extrabold leading-tight">{formatNumber(d.day, lang)}</span>
              <span className={cn("text-[11px]", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                {formatNumber(d.month, lang)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Time grid */}
      <div>
        {slots === undefined ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("common.loading")}
          </div>
        ) : slots.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-border bg-muted/40 px-6 py-8 text-center">
            <Clock className="h-7 w-7 text-muted-foreground/60" />
            <p className="text-sm font-medium text-muted-foreground">{t("doctor.noSlots")}</p>
            <p className="text-xs text-muted-foreground/80">{t("doctor.noSlots.sub")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {slots.map((slot) => {
              const available = slot.status === "available";
              const isPicked = picked?.slotId === slot._id;
              return (
                <button
                  key={slot._id}
                  type="button"
                  disabled={!available}
                  onClick={() =>
                    onPick({
                      slotId: slot._id,
                      date: active,
                      startTime: slot.startTime,
                      endTime: slot.endTime,
                    })
                  }
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-sm font-semibold transition-all",
                    isPicked
                      ? "border-accent bg-accent text-accent-foreground shadow-soft"
                      : available
                        ? "border-border bg-card text-foreground hover:border-primary hover:bg-primary hover:text-primary-foreground"
                        : "cursor-not-allowed border-border/60 bg-muted/50 text-muted-foreground/50 line-through",
                  )}
                >
                  {formatTime(slot.startTime, lang, t)}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
