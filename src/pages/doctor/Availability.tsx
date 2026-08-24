import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { CalendarClock, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

type DayConfig = {
  dayOfWeek: number;
  isActive: boolean;
  startTime: string;
  endTime: string;
};

export default function DoctorAvailability() {
  const { t } = useI18n();
  const profile = useQuery(api.doctors.myProfile);
  const save = useMutation(api.doctors.updateAvailability);
  const updateClinic = useMutation(api.doctors.updateClinic);

  const [configs, setConfigs] = useState<DayConfig[]>([]);
  const [duration, setDuration] = useState("20");
  const [maxPerSlot, setMaxPerSlot] = useState("1");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile || profile.clinic === null) return;
    const clinic = profile.clinic;
    const rows = profile.availability;
    const initial: DayConfig[] = DAY_KEYS.map((_, day) => {
      const row = rows.find((r) => r.dayOfWeek === day);
      const isWorking = clinic.workingDays.includes(day);
      return {
        dayOfWeek: day,
        isActive: row ? row.isActive : isWorking,
        startTime: row?.startTime ?? clinic.workStart,
        endTime: row?.endTime ?? clinic.workEnd,
      };
    });
    setConfigs(initial);
    setDuration(String(clinic.slotDurationMinutes));
    setMaxPerSlot(String(clinic.maxPerSlot));
  }, [profile]);

  if (profile === undefined || profile === null || profile.clinic === null) {
    return <Skeleton className="h-96 rounded-3xl" />;
  }

  const updateDay = (index: number, patch: Partial<DayConfig>) =>
    setConfigs((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const handleSave = async () => {
    setSaving(true);
    try {
      await save({
        rows: configs.map((c) => ({
          dayOfWeek: c.dayOfWeek,
          startTime: c.startTime,
          endTime: c.endTime,
          isActive: c.isActive,
        })),
      });
      await updateClinic({
        slotDurationMinutes: Number(duration) || 20,
        maxPerSlot: Number(maxPerSlot) || 1,
      });
      toast.success(t("doctorApp.availability.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const anyActive = configs.some((c) => c.isActive);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <CalendarClock className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-black">{t("doctorApp.availability.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("doctorApp.availability.sub")}</p>
        </div>
      </div>

      <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
        <div className="space-y-3">
          {configs.map((c, i) => (
            <div
              key={c.dayOfWeek}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 transition-colors",
                c.isActive ? "border-primary/30 bg-primary/[0.03]" : "border-border bg-background opacity-60",
              )}
            >
              <button
                type="button"
                onClick={() => updateDay(i, { isActive: !c.isActive })}
                className={cn(
                  "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                  c.isActive ? "bg-primary" : "bg-muted",
                )}
                aria-label={t(`day.${DAY_KEYS[i]}`)}
              >
                <span
                  className={cn(
                    "absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all",
                    c.isActive ? "start-6" : "start-1",
                  )}
                />
              </button>
              <span className="w-24 shrink-0 text-sm font-black">{t(`day.${DAY_KEYS[i]}`)}</span>
              {c.isActive && (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <Input
                    type="time"
                    value={c.startTime}
                    onChange={(e) => updateDay(i, { startTime: e.target.value })}
                    className="w-28 rounded-lg"
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <Input
                    type="time"
                    value={c.endTime}
                    onChange={(e) => updateDay(i, { endTime: e.target.value })}
                    className="w-28 rounded-lg"
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 border-t border-border/60 pt-5 sm:grid-cols-2">
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctorApp.availability.duration")}</Label>
            <Input type="number" min={10} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} className="rounded-xl" />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctorApp.availability.maxPerSlot")}</Label>
            <Input type="number" min={1} value={maxPerSlot} onChange={(e) => setMaxPerSlot(e.target.value)} className="rounded-xl" />
          </label>
        </div>

        <Button onClick={handleSave} size="lg" className="mt-6 w-full rounded-full" disabled={saving || !anyActive}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("doctorApp.availability.save")}
        </Button>
        {!anyActive && (
          <p className="mt-2 text-center text-xs text-destructive">{t("error.invalid_input")}</p>
        )}
      </Card>
    </div>
  );
}
