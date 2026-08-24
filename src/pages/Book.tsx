import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { cn } from "@/lib/utils";
import {
  BadgeCheck,
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

export default function BookPage() {
  const { t, lang, pick } = useI18n();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const doctorId = searchParams.get("doctorId") ?? "";
  const slotId = searchParams.get("slotId") ?? "";
  const date = searchParams.get("date") ?? "";
  const startTime = searchParams.get("startTime") ?? "";

  const profile = useQuery(api.doctors.getProfile, doctorId ? { doctorId: doctorId as Id<"doctors"> } : "skip");
  const providers = useQuery(api.payment.paymentProviders);
  const bookAppointment = useMutation(api.appointments.book);
  const initiatePayment = useMutation(api.payments.initiateOnlinePayment);
  const verifyPayment = useMutation(api.payments.verifyPayment);

  const [note, setNote] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "zain_cash" | "card">("cash");
  const [payProvider, setPayProvider] = useState<"zaincash" | "mastercard" | "visa">("mastercard");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ appointmentId: string; bookingNumber: string } | null>(null);
  const [checkout, setCheckout] = useState<{
    appointmentId: string;
    bookingNumber: string;
    paymentId: string;
    reference: string | null;
    mock: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifiedPaid, setVerifiedPaid] = useState(false);

  // Provider availability comes from the backend — "off" means the option is
  // shown but disabled ("غير متاح حاليًا"). Only "mock" enables the test flow.
  const modeOf = (id: "zaincash" | "mastercard" | "visa") =>
    providers?.find((p) => p.id === id)?.mode ?? "off";
  const zainAvailable = modeOf("zaincash") === "mock";
  const mcAvailable = modeOf("mastercard") === "mock";
  const visaAvailable = modeOf("visa") === "mock";
  const onlineUnavailable =
    (payMethod === "zain_cash" && !zainAvailable) ||
    (payMethod === "card" && (payProvider === "mastercard" ? !mcAvailable : !visaAvailable));

  const confirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await bookAppointment({
        slotId: slotId as Id<"appointment_slots">,
        patientNote: note || undefined,
        paymentMethod: payMethod,
        paymentProvider: payMethod === "cash" ? undefined : payProvider,
      });
      if (payMethod === "cash") {
        setSuccess(result);
        return;
      }
      // Online method → create the payment record (server-side) and show the
      // provider checkout step. Success is only applied by server verification.
      const created = await initiatePayment({
        appointmentId: result.appointmentId as Id<"appointments">,
        provider: payProvider,
      });
      setCheckout({
        appointmentId: result.appointmentId,
        bookingNumber: result.bookingNumber,
        paymentId: created.paymentId,
        reference: created.reference,
        mock: created.mock,
      });
    } catch (err) {
      const code = errorCode(err);
      setError(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setSubmitting(false);
    }
  };

  /** Server-side mock verification — never trusts the frontend result. */
  const runVerify = async () => {
    if (!checkout) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await verifyPayment({ paymentId: checkout.paymentId as Id<"payments"> });
      if (res.status === "paid") {
        setVerifiedPaid(true);
      } else if (res.status === "failed") {
        setError(t("pay.verifyFailed"));
      } else {
        setError(t("pay.verifyPending"));
      }
    } catch (err) {
      const code = errorCode(err);
      setError(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setVerifying(false);
    }
  };

  if (success) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-10 text-center">
        <div className="relative">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-14 w-14 text-emerald-600" />
          </div>
        </div>
        <h1 className="mt-6 text-3xl font-black">{t("booking.success.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("booking.success.sub")}</p>
        {payMethod !== "cash" && verifiedPaid && (
          <p className="mt-3 flex items-center gap-1.5 rounded-full bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">
            <ShieldCheck className="h-4 w-4" />
            {t("pay.verifiedMockNote")}
          </p>
        )}

        <Card className="mt-7 w-full rounded-3xl border-border/70 p-6 shadow-lift">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("booking.number")}
          </p>
          <p dir="ltr" className="mt-1 text-3xl font-black tracking-widest text-primary">
            {success.bookingNumber}
          </p>
          <div className="mt-5 space-y-3 border-t border-border/60 pt-4 text-start text-sm">
            <Row icon={Stethoscope} label={t("booking.doctor")} value={profile?.doctor.fullName ?? "—"} />
            <Row icon={Landmark} label={t("booking.clinic")} value={profile?.clinic.name ?? "—"} />
            <Row icon={CalendarCheck2} label={t("booking.date")} value={formatDate(date, lang)} />
            <Row icon={Clock} label={t("booking.time")} value={formatTime(startTime, lang, t)} />
            <Row icon={Wallet} label={t("booking.fee")} value={formatPrice(profile?.clinic.consultationFee ?? 0, lang, t)} />
            <Row
              icon={payMethod === "cash" ? Banknote : payMethod === "zain_cash" ? Smartphone : CreditCard}
              label={t("booking.payment")}
              value={
                payMethod === "cash"
                  ? t("booking.payment.atClinic")
                  : payMethod === "zain_cash"
                    ? t("pay.method.zainCash")
                    : payProvider === "mastercard"
                      ? t("pay.provider.mastercard")
                      : t("pay.provider.visa")
              }
            />
          </div>
        </Card>

        <div className="mt-7 flex w-full flex-col gap-2 sm:flex-row">
          <Button asChild size="lg" className="flex-1 rounded-full">
            <Link to="/appointments">{t("booking.viewAppointments")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="flex-1 rounded-full">
            <Link to="/search">{t("booking.bookAnother")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (authLoading || profile === undefined) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="mt-4 h-96 rounded-3xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10">
          <CalendarCheck2 className="h-10 w-10 text-primary" />
        </div>
        <h1 className="mt-5 text-2xl font-black">{t("booking.signInRequired")}</h1>
        <Button
          asChild
          size="lg"
          className="mt-6 w-full rounded-full"
          onClick={() => {}}
        >
          <Link to={`/auth?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
            {t("nav.signIn")}
          </Link>
        </Button>
      </div>
    );
  }

  // Provider checkout step (mock mode only) — shown after the appointment is
  // booked with an online method. Verification runs server-side.
  if (checkout) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-100">
            {checkout.mock ? (
              <ShieldCheck className="h-8 w-8 text-amber-600" />
            ) : (
              <CreditCard className="h-8 w-8 text-primary" />
            )}
          </div>
          <h1 className="mt-4 text-2xl font-black">{t("pay.checkout.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("booking.success.sub")}</p>
        </div>

        <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-lift">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("booking.number")}</p>
          <p dir="ltr" className="mt-1 text-2xl font-black tracking-widest text-primary">
            {checkout.bookingNumber}
          </p>
          {checkout.reference && (
            <div className="mt-3 border-t border-border/60 pt-3 text-sm">
              <span className="text-xs font-bold text-muted-foreground">{t("pay.checkout.reference")}</span>
              <p dir="ltr" className="mt-0.5 font-mono text-sm font-bold">{checkout.reference}</p>
            </div>
          )}
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-800">
            <Lock className="h-4 w-4 shrink-0" />
            {checkout.mock ? t("pay.checkout.mockNote") : t("pay.checkout.liveNote")}
          </div>

          {error && (
            <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-semibold text-destructive">{error}</p>
          )}
          {verifiedPaid && (
            <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {t("pay.verifiedPaid")}
            </p>
          )}
        </Card>

        <div className="mt-6 space-y-2">
          {checkout.mock && !verifiedPaid && (
            <Button size="lg" className="w-full rounded-full" disabled={verifying} onClick={() => void runVerify()}>
              {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {t("pay.verifyNow")}
            </Button>
          )}
          <Button
            size="lg"
            variant="outline"
            className="w-full rounded-full"
            disabled={verifying}
            onClick={() => {
              setSuccess({ appointmentId: checkout.appointmentId, bookingNumber: checkout.bookingNumber });
            }}
          >
            <Banknote className="h-4 w-4" />
            {t("pay.payLaterClinic")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link
        to={`/doctors/${doctorId}`}
        className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        ← {t("common.back")}
      </Link>
      <h1 className="text-2xl font-black">{t("booking.title")}</h1>

      <Card className="mt-5 rounded-3xl border-border/70 shadow-soft">
        {/* Summary */}
        <div className="flex items-center gap-4 border-b border-border/60 p-5">
          <InitialsAvatar
            name={profile?.doctor.fullName ?? "؟"}
            photoUrl={profile?.doctor.photoUrl}
            className="h-14 w-14 rounded-2xl"
            textClassName="text-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="font-black">{profile?.doctor.fullName}</p>
            <p className="truncate text-sm text-muted-foreground">
              {profile ? pick(profile.specialty) : ""} · {profile?.clinic.name}
            </p>
            {profile?.clinic.isVerified && (
              <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-emerald-600">
                <BadgeCheck className="h-3.5 w-3.5" />
                {t("doctor.verified")}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3.5 p-5">
          <Row icon={CalendarCheck2} label={t("booking.date")} value={formatDate(date, lang)} />
          <Row icon={Clock} label={t("booking.time")} value={formatTime(startTime, lang, t)} />
          <Row icon={Landmark} label={t("booking.clinic")} value={profile?.clinic.name ?? "—"} />
          {profile?.clinic.address && (
            <Row icon={MapPin} label={t("doctor.address")} value={profile.clinic.address} />
          )}
          <Row icon={Wallet} label={t("booking.fee")} value={formatPrice(profile?.clinic.consultationFee ?? 0, lang, t)} strong />

          <div className="space-y-3">
            <p className="text-xs font-bold text-muted-foreground">{t("booking.payment")}</p>

            <button
              type="button"
              onClick={() => setPayMethod("cash")}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border p-3.5 text-start transition-colors",
                payMethod === "cash"
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "border-border/70 hover:border-primary/40",
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Banknote className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-black">{t("booking.payment.atClinic")}</span>
                <span className="block text-xs text-muted-foreground">{t("booking.payment.atClinicNote")}</span>
              </span>
            </button>

            <div className="rounded-2xl border border-border/70 p-3.5">
              <button
                type="button"
                disabled={!zainAvailable}
                onClick={() => setPayMethod("zain_cash")}
                className={cn(
                  "flex w-full items-center gap-3 text-start transition-colors",
                  payMethod === "zain_cash" ? "text-primary" : "",
                  !zainAvailable && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Smartphone className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="block text-sm font-black">{t("pay.method.zainCash")}</span>
                    {!zainAvailable && (
                      <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        <Lock className="h-3 w-3" />
                        {t("pay.unavailable")}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{t("booking.payment.onlineNote")}</span>
                </span>
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border/50 pt-2">
                {(
                  [
                    { id: "mastercard" as const, label: t("pay.provider.mastercard"), icon: CreditCard, avail: mcAvailable },
                    { id: "visa" as const, label: t("pay.provider.visa"), icon: CreditCard, avail: visaAvailable },
                  ]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!p.avail}
                    onClick={() => {
                      setPayMethod("card");
                      setPayProvider(p.id);
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border px-2 py-2 text-xs font-bold transition-colors",
                      payMethod === "card" && payProvider === p.id
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border/70 text-muted-foreground hover:border-primary/40",
                      !p.avail && "cursor-not-allowed opacity-50 hover:border-border/70",
                    )}
                  >
                    <p.icon className="h-4 w-4" />
                    {p.label}
                    {!p.avail && <Lock className="h-3 w-3" />}
                  </button>
                ))}
              </div>
            </div>

            {payMethod !== "cash" && onlineUnavailable && (
              <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-800">
                {t("pay.providerNotConnected")}
              </p>
            )}
            {payMethod !== "cash" && !onlineUnavailable && (
              <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-800">
                {t("booking.payment.gatewayNote")}
              </p>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted-foreground">
              {t("booking.note.optional")}
            </span>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("booking.note.placeholder")}
              rows={3}
              className="rounded-xl"
            />
          </label>

          {error && (
            <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button
            size="lg"
            className="w-full rounded-full"
            disabled={submitting || !slotId || (payMethod !== "cash" && onlineUnavailable)}
            onClick={confirm}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <CalendarCheck2 className="h-4 w-4" />
                {t("booking.confirm")}
              </>
            )}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">{t("booking.cancelRule")}</p>
        </div>
      </Card>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  strong,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <span className="w-28 shrink-0 text-xs font-bold text-muted-foreground">{label}</span>
      <span className={strong ? "font-black text-primary" : "font-semibold"}>{value}</span>
    </div>
  );
}
