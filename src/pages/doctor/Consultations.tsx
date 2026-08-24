import { InitialsAvatar, StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  AudioLines,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  PhoneCall,
  Play,
  Settings2,
  Video,
  XCircle,
  UserX,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

type DayConfig = {
  dayOfWeek: number;
  isActive: boolean;
  startTime: string;
  endTime: string;
};

const TYPE_ICON: Record<string, typeof Video> = {
  video: Video,
  audio: AudioLines,
  chat: MessageSquareText,
};

const ACTIONS = ["confirm", "start", "complete", "noShow", "cancel"] as const;

export default function DoctorConsultations() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"list" | "settings">("list");

  // List state
  const list = useQuery(api.consultations.listForDoctor, { scope: "upcoming" });
  const confirm = useMutation(api.consultations.confirm);
  const start = useMutation(api.consultations.start);
  const complete = useMutation(api.consultations.complete);
  const noShow = useMutation(api.consultations.noShow);
  const cancel = useMutation(api.consultations.cancel);
  const [busy, setBusy] = useState<Id<"consultations"> | null>(null);
  const [cancelling, setCancelling] = useState<Id<"consultations"> | null>(null);

  // Settings state
  const settings = useQuery(api.consultations.getSettingsForOwner);
  const availability = useQuery(api.consultations.getAvailability);
  const saveSettings = useMutation(api.consultations.saveSettings);
  const saveAvailability = useMutation(api.consultations.saveAvailability);

  const [enabled, setEnabled] = useState(false);
  const [fee, setFee] = useState("0");
  const [duration, setDuration] = useState("20");
  const [types, setTypes] = useState<string[]>(["video"]);
  const [days, setDays] = useState<DayConfig[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setEnabled(settings.enabled);
    setFee(String(settings.fee));
    setDuration(String(settings.durationMinutes));
    setTypes(settings.types);
  }, [settings]);

  useEffect(() => {
    if (!availability) return;
    const initial: DayConfig[] = DAY_KEYS.map((_, day) => {
      const row = availability.find((r) => r.dayOfWeek === day);
      return {
        dayOfWeek: day,
        isActive: row ? row.isActive : false,
        startTime: row?.startTime ?? "09:00",
        endTime: row?.endTime ?? "14:00",
      };
    });
    setDays(initial);
  }, [availability]);

  const doAction = async (action: (typeof ACTIONS)[number], id: Id<"consultations">) => {
    setBusy(id);
    try {
      await ({ confirm, start, complete, noShow, cancel }[action])({ id } as never);
      toast.success(t("common.save"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
      setCancelling(null);
    }
  };

  const toggleType = (ty: string) =>
    setTypes((prev) => (prev.includes(ty) ? prev.filter((x) => x !== ty) : [...prev, ty]));

  const updateDay = (index: number, patch: Partial<DayConfig>) =>
    setDays((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const saveAll = async () => {
    if (Number(fee) < 0 || Number(duration) < 5 || types.length === 0) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSaving(true);
    try {
      await saveSettings({
        enabled,
        fee: Number(fee) || 0,
        durationMinutes: Number(duration) || 20,
        types: types as ("video" | "audio" | "chat")[],
      });
      await saveAvailability({ rows: days });
      toast.success(t("doctorApp.availability.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const statusOf = (s: string) => (s === "scheduled" ? "pending" : s);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Video className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-black">{t("consult.doctor.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("consult.doctor.sub")}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex w-fit gap-1 rounded-2xl border border-border/70 bg-card p-1">
        <button
          type="button"
          onClick={() => setTab("list")}
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
            tab === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Video className="h-4 w-4" />
          {t("consult.doctor.list")}
        </button>
        <button
          type="button"
          onClick={() => setTab("settings")}
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
            tab === "settings" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Settings2 className="h-4 w-4" />
          {t("consult.doctor.settings")}
        </button>
      </div>

      {tab === "list" ? (
        <div className="mt-6 space-y-3">
          {list === undefined ? (
            <Skeleton className="h-32 rounded-3xl" />
          ) : list.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
              {t("consult.doctor.empty")}
            </p>
          ) : (
            list.map((c) => {
              const st = statusOf(c.status);
              const TypeIcon = TYPE_ICON[c.type] ?? Video;
              return (
                <Card key={c._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <InitialsAvatar name={c.patientName} className="h-12 w-12 rounded-2xl" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-black">{c.patientName}</p>
                          <StatusBadge status={st} />
                          <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">
                            <TypeIcon className="h-3 w-3" />
                            {t(`consult.type.${c.type}`)}
                          </span>
                        </div>
                        <p dir="ltr" className="mt-0.5 text-end text-xs font-semibold text-muted-foreground">
                          {c.patientPhone ?? ""} · {c.bookingNumber}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-black text-primary">
                      {formatPrice(c.fee, lang, t)}
                    </p>
                  </div>

                  <div className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
                    <p className="font-bold">
                      {formatDate(c.date, lang)} · {formatTime(c.startTime, lang, t)} — {formatTime(c.endTime, lang, t)}
                    </p>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {c.paymentStatus === "paid"
                        ? t("appt.paid")
                        : c.paymentStatus === "pending"
                          ? t("pay.status.pending")
                          : c.paymentStatus === "refunded"
                            ? t("pay.status.refunded")
                            : t("appt.unpaid")}
                      {c.patientNote ? ` · ${c.patientNote}` : ""}
                    </p>
                  </div>

                  {["pending", "confirmed", "in_progress"].includes(st) && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                      {st === "pending" && (
                        <Button size="sm" className="rounded-full" onClick={() => doAction("confirm", c._id)} disabled={busy === c._id}>
                          {busy === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          {t("consult.doctor.confirm")}
                        </Button>
                      )}
                      {st === "confirmed" && (
                        <Button size="sm" className="rounded-full" onClick={() => doAction("start", c._id)} disabled={busy === c._id}>
                          {busy === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                          {t("consult.doctor.start")}
                        </Button>
                      )}
                      {st === "in_progress" && (
                        <Button size="sm" variant="secondary" className="rounded-full" onClick={() => doAction("complete", c._id)} disabled={busy === c._id}>
                          {busy === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          {t("consult.doctor.complete")}
                        </Button>
                      )}
                      {st === "confirmed" && (
                        <Button size="sm" variant="outline" className="rounded-full" onClick={() => doAction("noShow", c._id)} disabled={busy === c._id}>
                          <UserX className="h-4 w-4" />
                          {t("appt.noShow")}
                        </Button>
                      )}
                      <AlertDialog open={cancelling === c._id} onOpenChange={(open) => !open && setCancelling(null)}>
                        <AlertDialogTrigger asChild>
                          <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => setCancelling(c._id)}>
                            <XCircle className="h-4 w-4" />
                            {t("appt.cancel")}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("appt.cancel.confirm")}</AlertDialogTitle>
                            <AlertDialogDescription>{t("consult.cancelNote")}</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                            <AlertDialogAction className="rounded-full bg-destructive text-white" onClick={(e) => { e.preventDefault(); doAction("cancel", c._id); }}>
                              {cancelling === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.cancel")}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      ) : (
        /* Settings */
        <div className="mt-6 space-y-4">
          <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
            <h2 className="text-lg font-black">{t("consult.settings.title")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("consult.settings.sub")}</p>

            {settings === undefined ? (
              <Skeleton className="mt-4 h-40 rounded-2xl" />
            ) : (
              <div className="mt-5 space-y-5">
                {/* Enable toggle */}
                <button
                  type="button"
                  onClick={() => setEnabled((v) => !v)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-2xl border p-4 text-start transition-colors",
                    enabled ? "border-primary/40 bg-primary/[0.04]" : "border-border",
                  )}
                >
                  <span>
                    <span className="block font-black">{t("consult.settings.enable")}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t("consult.settings.enable.sub")}</span>
                  </span>
                  <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", enabled ? "bg-primary" : "bg-muted")}>
                    <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", enabled ? "start-6" : "start-1")} />
                  </span>
                </button>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("consult.settings.fee")}</Label>
                    <Input type="number" min={0} step={1000} value={fee} onChange={(e) => setFee(e.target.value)} className="rounded-xl" />
                  </label>
                  <label className="block">
                    <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("consult.settings.duration")}</Label>
                    <Input type="number" min={5} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} className="rounded-xl" />
                  </label>
                </div>

                <div>
                  <Label className="mb-1.5 block text-xs font-bold text-muted-foreground">{t("consult.settings.types")}</Label>
                  <div className="flex flex-wrap gap-2">
                    {(["video", "audio", "chat"] as const).map((ty) => {
                      const Icon = TYPE_ICON[ty];
                      return (
                        <button
                          key={ty}
                          type="button"
                          onClick={() => toggleType(ty)}
                          className={cn(
                            "flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition-colors",
                            types.includes(ty)
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/70 text-muted-foreground hover:border-primary/40",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          {t(`consult.type.${ty}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </Card>

          <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
            <h2 className="text-lg font-black">{t("consult.settings.hours")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("consult.settings.hours.sub")}</p>
            {availability === undefined ? (
              <Skeleton className="mt-4 h-40 rounded-2xl" />
            ) : (
              <div className="mt-4 space-y-3">
                {days.map((c, i) => (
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
                      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", c.isActive ? "bg-primary" : "bg-muted")}
                      aria-label={t(`day.${DAY_KEYS[i]}`)}
                    >
                      <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", c.isActive ? "start-6" : "start-1")} />
                    </button>
                    <span className="w-24 shrink-0 text-sm font-black">{t(`day.${DAY_KEYS[i]}`)}</span>
                    {c.isActive && (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <Input type="time" value={c.startTime} onChange={(e) => updateDay(i, { startTime: e.target.value })} className="w-28 rounded-lg" />
                        <span className="text-xs text-muted-foreground">—</span>
                        <Input type="time" value={c.endTime} onChange={(e) => updateDay(i, { endTime: e.target.value })} className="w-28 rounded-lg" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Button onClick={saveAll} size="lg" className="w-full rounded-full" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("common.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
