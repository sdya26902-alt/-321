import { SlotPicker, type PickedSlot } from "@/components/SlotPicker";
import { RatingStars, StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime, todayLocal } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { CalendarDays, Clock, Landmark, Loader2, MapPin, Stethoscope, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

export default function AppointmentDetails() {
  const { id = "" } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const appointment = useQuery(api.appointments.getById, {
    id: id as Id<"appointments">,
  });

  const cancel = useMutation(api.appointments.cancel);
  const reschedule = useMutation(api.appointments.reschedule);
  const rate = useMutation(api.reviews.create);

  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [picked, setPicked] = useState<PickedSlot | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [rateOpen, setRateOpen] = useState(false);

  const workingDays = useQuery(api.slots.effectiveWorkingDays, {
    clinicId: (appointment?.clinicId ?? "") as Id<"clinics">,
  });

  const handleError = (err: unknown) => {
    const code = errorCode(err);
    toast.error(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
  };

  const doCancel = async () => {
    setBusy("cancel");
    try {
      await cancel({ id: id as Id<"appointments">, reason: reason || undefined });
      toast.success(t("appt.status.cancelled"));
      navigate("/appointments");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const doReschedule = async () => {
    if (!picked) return;
    setBusy("reschedule");
    try {
      const result = await reschedule({
        id: id as Id<"appointments">,
        newSlotId: picked.slotId as Id<"appointment_slots">,
      });
      navigate(`/appointments/${result.appointmentId}`);
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const doRate = async () => {
    if (rating < 1) return;
    setBusy("rate");
    try {
      await rate({
        appointmentId: id as Id<"appointments">,
        rating,
        comment: comment || undefined,
      });
      toast.success(t("appt.rate.submit"));
      setRateOpen(false);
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
  const isUpcoming = (a.status === "confirmed" || a.status === "pending") && a.date >= todayLocal();

  return (
    <div>
      <Link to="/appointments" className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary">
        ← {t("nav.myAppointments")}
      </Link>

      {/* Header */}
      <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("booking.number")}
            </p>
            <p dir="ltr" className="mt-0.5 text-xl font-black tracking-wider text-primary">
              {a.bookingNumber}
            </p>
          </div>
          <StatusBadge status={a.status} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <InfoRow icon={Stethoscope} label={t("booking.doctor")} value={a.doctorName} />
          <InfoRow icon={Landmark} label={t("booking.clinic")} value={a.clinicName} />
          <InfoRow icon={CalendarDays} label={t("booking.date")} value={formatDate(a.date, lang)} />
          <InfoRow icon={Clock} label={t("booking.time")} value={formatTime(a.startTime, lang, t)} />
          {a.clinicAddress && (
            <InfoRow icon={MapPin} label={t("doctor.address")} value={a.clinicAddress} />
          )}
          <InfoRow icon={Wallet} label={t("booking.fee")} value={formatPrice(a.fee, lang, t)} />
        </div>

        <div className="mt-4 space-y-1 rounded-2xl bg-secondary/60 px-4 py-3">
          <p className="text-xs font-bold text-secondary-foreground">{paymentLabel(a.paymentStatus, t)}</p>
          {a.paymentMethod && (
            <p className="text-xs font-semibold text-muted-foreground">
              {t("booking.payment")}: {methodLabel(a.paymentMethod, a.paymentProvider, t)}
            </p>
          )}
          {a.paymentReference && (
            <p dir="ltr" className="text-end text-[11px] font-semibold text-muted-foreground">
              {t("pay.reference")}: {a.paymentReference}
            </p>
          )}
        </div>

        {a.status === "confirmed" && isUpcoming && (
          <div className="mt-5 flex flex-wrap gap-2">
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
                    <p>{t("booking.cancelRule")}</p>
                    <Input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t("appt.cancel.reason")}
                    />
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                  <AlertDialogAction
                    className="rounded-full bg-destructive text-white"
                    disabled={busy === "cancel"}
                    onClick={(e) => {
                      e.preventDefault();
                      doCancel();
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

        {a.status === "completed" && !a.reviewed && (
          <div className="mt-5">
            <Button className="rounded-full" onClick={() => setRateOpen(true)}>
              <RatingStars rating={0} size={15} />
              {t("appt.rate")}
            </Button>
          </div>
        )}
      </Card>

      {/* Reschedule */}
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
            <Button onClick={doReschedule} className="mt-4 rounded-full" disabled={busy !== null}>
              {busy === "reschedule" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.reschedule")}
            </Button>
          )}
        </Card>
      )}

      {/* Rate dialog */}
      {rateOpen && (
        <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
          <h2 className="text-lg font-black">{t("appt.rate.title")}</h2>
          <div className="mt-3 flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} stars`}>
                <RatingStars rating={i <= rating ? i : 0} size={30} />
              </button>
            ))}
          </div>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("appt.rate.comment")}
            rows={3}
            className="mt-3 rounded-xl"
          />
          <Button onClick={doRate} className="mt-3 rounded-full" disabled={rating < 1 || busy !== null}>
            {busy === "rate" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.rate.submit")}
          </Button>
        </Card>
      )}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <span className="w-24 shrink-0 text-xs font-bold text-muted-foreground">{label}</span>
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
