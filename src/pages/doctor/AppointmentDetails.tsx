import { SlotPicker, type PickedSlot } from "@/components/SlotPicker";
import { InitialsAvatar, StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime, todayLocal } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { BadgeCheck, CalendarDays, Clock, Landmark, Loader2, Phone, StickyNote, UserX, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

export default function DoctorAppointmentDetails() {
  const { id = "" } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const appointment = useQuery(api.appointments.getById, {
    id: id as Id<"appointments">,
  });

  const setStatus = useMutation(api.appointments.setStatus);
  const recordPayment = useMutation(api.payments.recordPayment);
  const reschedule = useMutation(api.appointments.reschedule);

  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [picked, setPicked] = useState<PickedSlot | null>(null);

  const workingDays = useQuery(api.slots.effectiveWorkingDays, {
    clinicId: (appointment?.clinicId ?? "") as Id<"clinics">,
  });

  const handleError = (err: unknown) => {
    const code = errorCode(err);
    toast.error(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
  };

  const act = async (action: string, fn: () => Promise<unknown>) => {
    setBusy(action);
    try {
      await fn();
      toast.success(t("common.save"));
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  if (appointment === undefined || appointment === null) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  const a = appointment;
  const today = todayLocal();
  const nowHM = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;
  const canClose = a.date < today || (a.date === today && a.startTime <= nowHM);
  const active = a.status === "confirmed" || a.status === "pending";

  return (
    <div>
      <Link to="/doctor/appointments" className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary">
        ← {t("doctorApp.appointments")}
      </Link>

      <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <InitialsAvatar name={a.patientName} className="h-16 w-16 rounded-2xl" textClassName="text-xl" />
            <div>
              <p className="text-lg font-black">{a.patientName}</p>
              {a.patientPhone && (
                <p dir="ltr" className="mt-0.5 flex items-center justify-end gap-1.5 text-sm font-semibold text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" />
                  {a.patientPhone}
                </p>
              )}
            </div>
          </div>
          <StatusBadge status={a.status} />
        </div>

        <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <Info icon={CalendarDays} label={t("booking.date")} value={formatDate(a.date, lang)} />
          <Info icon={Clock} label={t("booking.time")} value={`${formatTime(a.startTime, lang, t)} — ${formatTime(a.endTime, lang, t)}`} />
          <Info icon={Landmark} label={t("booking.clinic")} value={a.clinicName} />
          <Info icon={Wallet} label={t("booking.fee")} value={formatPrice(a.fee, lang, t)} />
          <Info icon={BadgeCheck} label={t("booking.number")} value={a.bookingNumber} />
          <Info icon={Wallet} label={t("appt.paid")} value={paymentLabel(a.paymentStatus, t)} />
          {a.paymentMethod && (
            <Info icon={Wallet} label={t("booking.payment")} value={methodLabel(a.paymentMethod, a.paymentProvider, t)} />
          )}
          {a.paymentReference && (
            <Info icon={Wallet} label={t("pay.reference")} value={a.paymentReference} />
          )}
        </div>

        {a.patientNote && (
          <div className="mt-4 flex gap-2 rounded-2xl bg-secondary/60 p-3 text-sm">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p className="text-secondary-foreground">{a.patientNote}</p>
          </div>
        )}

        {(a.paymentStatus === "unpaid" || a.paymentStatus === "pending" || a.paymentStatus === "failed") && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-border/60 pt-5">
            <Button
              variant="outline"
              className="rounded-full"
              disabled={busy !== null}
              onClick={() =>
                act("paid", () =>
                  recordPayment({
                    appointmentId: id as Id<"appointments">,
                    method: a.paymentMethod ?? "cash",
                    provider: a.paymentProvider,
                  }),
                )
              }
            >
              {busy === "paid" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
              {t("appt.markPaid")}
            </Button>
          </div>
        )}

        {active && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-border/60 pt-5">
            <Button
              variant="outline"
              className="rounded-full"
              disabled={busy !== null || !canClose}
              onClick={() => act("complete", () => setStatus({ id: id as Id<"appointments">, status: "completed" }))}
            >
              {busy === "complete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
              {t("appt.complete")}
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              disabled={busy !== null || !canClose}
              onClick={() => act("noShow", () => setStatus({ id: id as Id<"appointments">, status: "no_show" }))}
            >
              {busy === "noShow" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserX className="h-4 w-4" />}
              {t("appt.noShow")}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="rounded-full" disabled={busy !== null}>
                  {t("appt.cancel")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("appt.cancel.confirm")}</AlertDialogTitle>
                  <AlertDialogDescription className="space-y-2">
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("appt.cancel.reason")} />
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                  <AlertDialogAction
                    className="rounded-full bg-destructive text-white"
                    onClick={(e) => {
                      e.preventDefault();
                      act("cancel", () =>
                        setStatus({ id: id as Id<"appointments">, status: "cancelled", reason: reason || undefined }),
                      );
                    }}
                  >
                    {busy === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.cancel")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button variant="outline" className="rounded-full" disabled={busy !== null} onClick={() => setRescheduleMode((s) => !s)}>
              {t("appt.reschedule")}
            </Button>
          </div>
        )}
      </Card>

      {rescheduleMode && (
        <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
          <h2 className="mb-4 text-lg font-black">{t("appt.reschedule.title")}</h2>
          <SlotPicker
            clinicId={a.clinicId}
            workingWeekdays={workingDays ?? []}
            onPick={setPicked}
            picked={picked}
          />
          {picked && (
            <Button
              className="mt-4 rounded-full"
              disabled={busy !== null}
              onClick={() =>
                act("reschedule", () =>
                  reschedule({
                    id: id as Id<"appointments">,
                    newSlotId: picked.slotId as Id<"appointment_slots">,
                  }).then((r) => navigate(`/doctor/appointments/${r.appointmentId}`)),
                )
              }
            >
              {busy === "reschedule" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.reschedule")}
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <span className="w-28 shrink-0 text-xs font-bold text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function paymentLabel(status: string, t: (k: string) => string): string {
  if (status === "paid" || status === "paid_at_clinic" || status === "paid_online") return t("appt.paid");
  if (status === "pending") return t("pay.status.pending");
  if (status === "failed") return t("pay.status.failed");
  if (status === "refunded") return t("pay.status.refunded");
  return t("appt.unpaid");
}

function methodLabel(method: string, provider: string | undefined, t: (k: string) => string): string {
  if (method === "zain_cash") return t("pay.method.zainCash");
  if (method === "card") {
    if (provider === "mastercard") return t("pay.provider.mastercard");
    if (provider === "visa") return t("pay.provider.visa");
    return t("pay.method.card");
  }
  return t("pay.method.cash");
}
