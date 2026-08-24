import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateShort, formatPrice, formatTime, weekdayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  AudioLines,
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  MessageSquareText,
  Smartphone,
  Video,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

function nextDates(count: number): { key: string; day: Date }[] {
  const out: { key: string; day: Date }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ key, day: d });
  }
  return out;
}

const TYPE_ICON: Record<string, typeof Video> = {
  video: Video,
  audio: AudioLines,
  chat: MessageSquareText,
};

export default function ConsultationsBook() {
  const { t, lang, pick } = useI18n();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const doctorId = searchParams.get("doctorId") ?? "";

  const profile = useQuery(api.doctors.getProfile, doctorId ? { doctorId: doctorId as Id<"doctors"> } : "skip");
  const settings = useQuery(api.consultations.getSettings, doctorId ? { doctorId: doctorId as Id<"doctors"> } : "skip");
  const providers = useQuery(api.payment.paymentProviders);
  const bookConsult = useMutation(api.consultations.book);

  const modeOf = (id: "zaincash" | "mastercard" | "visa") =>
    providers?.find((p) => p.id === id)?.mode ?? "off";
  const zainAvailable = modeOf("zaincash") === "mock";
  const mcAvailable = modeOf("mastercard") === "mock";
  const visaAvailable = modeOf("visa") === "mock";

  const dates = useMemo(() => nextDates(14), []);
  const [date, setDate] = useState<string | null>(null);
  const [startTime, setStartTime] = useState<string | null>(null);
  const [consultType, setConsultType] = useState<string>("");
  const [payMethod, setPayMethod] = useState<"cash" | "zain_cash" | "card">("cash");
  const [payProvider, setPayProvider] = useState<"zaincash" | "mastercard" | "visa">("mastercard");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const enabled = settings?.enabled ?? false;
  const consultFee = settings?.fee ?? 0;
  const consultDuration = settings?.durationMinutes ?? 0;

  const timeSlots = useQuery(
    api.consultations.availableSlots,
    date && doctorId ? { doctorId: doctorId as Id<"doctors">, date } : "skip",
  );

  const confirm = async () => {
    if (!date || !startTime || !consultType) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await bookConsult({
        doctorId: doctorId as Id<"doctors">,
        date,
        startTime,
        type: consultType as "video" | "audio" | "chat",
        paymentMethod: payMethod,
        paymentProvider: payMethod === "cash" ? undefined : payProvider,
      });
      setSuccess(result.consultationId);
    } catch (err) {
      const code = errorCode(err);
      setError(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-10 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 className="h-14 w-14 text-emerald-600" />
        </div>
        <h1 className="mt-6 text-3xl font-black">{t("consult.book.success.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("consult.book.success.sub")}</p>
        <div className="mt-7 flex w-full flex-col gap-2 sm:flex-row">
          <Button asChild size="lg" className="flex-1 rounded-full">
            <Link to="/consultations">{t("consult.viewMine")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="flex-1 rounded-full">
            <Link to="/consultations/search">{t("booking.bookAnother")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (authLoading || profile === undefined || settings === undefined) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="mt-4 h-96 rounded-3xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10">
          <Video className="h-10 w-10 text-primary" />
        </div>
        <h1 className="mt-5 text-2xl font-black">{t("booking.signInRequired")}</h1>
        <Button asChild size="lg" className="mt-6 w-full rounded-full">
          <Link to={`/auth?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
            {t("nav.signIn")}
          </Link>
        </Button>
      </div>
    );
  }

  const selectedType = consultType || (settings.types[0] ?? "");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link to="/consultations/search" className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary">
        ← {t("common.back")}
      </Link>
      <h1 className="text-2xl font-black">{t("consult.book.title")}</h1>

      <Card className="mt-5 rounded-3xl border-border/70 shadow-soft">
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
            <p className="mt-1 flex items-center gap-1 text-xs font-bold text-primary">
              <Video className="h-3.5 w-3.5" />
              {t("consult.online")} · {formatPrice(consultFee, lang, t)} · {consultDuration} {t("common.minutes")}
            </p>
          </div>
        </div>

        {!enabled ? (
          <div className="p-6 text-center">
            <p className="rounded-2xl bg-secondary/50 px-4 py-8 text-sm font-semibold text-muted-foreground">
              {t("consult.disabled")}
            </p>
            <Button asChild variant="outline" className="mt-4 rounded-full">
              <Link to="/consultations/search">{t("consult.backToSearch")}</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-5 p-5">
            {/* Type */}
            <div>
              <p className="mb-2 text-xs font-bold text-muted-foreground">{t("consult.type.label")}</p>
              <div className="flex flex-wrap gap-2">
                {settings.types.map((ty) => {
                  const Icon = TYPE_ICON[ty] ?? Video;
                  return (
                    <button
                      key={ty}
                      type="button"
                      onClick={() => setConsultType(ty)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition-colors",
                        selectedType === ty
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-background text-foreground hover:border-primary/40",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {t(`consult.type.${ty}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date */}
            <div>
              <p className="mb-2 text-xs font-bold text-muted-foreground">{t("doctor.selectDate")}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {dates.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => {
                      setDate(d.key);
                      setStartTime(null);
                    }}
                    className={cn(
                      "flex min-w-[74px] shrink-0 flex-col items-center rounded-2xl border px-3 py-2.5 text-center transition-colors",
                      date === d.key
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border/70 bg-background hover:border-primary/40",
                    )}
                  >
                    <span className="text-[10px] font-bold opacity-80">{weekdayLabel(d.day.getDay(), lang, t)}</span>
                    <span className="text-sm font-black">{formatDateShort(d.key, lang)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Time */}
            <div>
              <p className="mb-2 text-xs font-bold text-muted-foreground">{t("doctor.selectTime")}</p>
              {date === null ? (
                <p className="rounded-xl bg-secondary/50 px-3 py-3 text-xs text-muted-foreground">{t("consult.pickDateFirst")}</p>
              ) : timeSlots === undefined ? (
                <p className="rounded-xl bg-secondary/50 px-3 py-3 text-xs text-muted-foreground">{t("common.loading")}</p>
              ) : timeSlots.length === 0 ? (
                <p className="rounded-xl bg-secondary/50 px-3 py-3 text-xs text-muted-foreground">{t("doctor.noSlots")}</p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {timeSlots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStartTime(s)}
                      className={cn(
                        "rounded-xl border px-2 py-2.5 text-center text-sm font-bold transition-colors",
                        startTime === s
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-background text-foreground hover:border-primary/40",
                      )}
                    >
                      {formatTime(s, lang, t)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Payment */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-muted-foreground">{t("booking.payment")}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setPayMethod("cash")}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border p-3 text-start text-xs font-bold transition-colors",
                    payMethod === "cash" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border/70 hover:border-primary/40",
                  )}
                >
                  <Banknote className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block">{t("consult.payLater")}</span>
                    <span className="block text-[10px] font-medium text-muted-foreground">{t("consult.payLaterNote")}</span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!zainAvailable}
                  onClick={() => setPayMethod("zain_cash")}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border p-3 text-start text-xs font-bold transition-colors",
                    payMethod === "zain_cash" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border/70 hover:border-primary/40",
                    !zainAvailable && "cursor-not-allowed opacity-50",
                  )}
                >
                  <Smartphone className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {t("pay.method.zainCash")}
                      {!zainAvailable && (
                        <span className="flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
                          <Lock className="h-2.5 w-2.5" />
                          {t("pay.unavailable")}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!mcAvailable && !visaAvailable}
                  onClick={() => {
                    setPayMethod("card");
                    setPayProvider("mastercard");
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border p-3 text-start text-xs font-bold transition-colors",
                    payMethod === "card" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border/70 hover:border-primary/40",
                    !mcAvailable && !visaAvailable && "cursor-not-allowed opacity-50",
                  )}
                >
                  <CreditCard className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {t("pay.method.card")}
                      {!mcAvailable && !visaAvailable && (
                        <span className="flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
                          <Lock className="h-2.5 w-2.5" />
                          {t("pay.unavailable")}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </div>
              {payMethod !== "cash" && ((payMethod === "zain_cash" && !zainAvailable) || (payMethod === "card" && (payProvider === "mastercard" ? !mcAvailable : !visaAvailable))) && (
                <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-800">
                  {t("pay.providerNotConnected")}
                </p>
              )}
            </div>

            {error && <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-semibold text-destructive">{error}</p>}

            <Button
              size="lg"
              className="w-full rounded-full"
              disabled={
                submitting ||
                !date ||
                !startTime ||
                !selectedType ||
                (payMethod !== "cash" &&
                  ((payMethod === "zain_cash" && !zainAvailable) ||
                    (payMethod === "card" && (payProvider === "mastercard" ? !mcAvailable : !visaAvailable))))
              }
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
            {date && startTime && (
              <p className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                {formatDate(date, lang)} · {formatTime(startTime, lang, t)} · {t(`consult.type.${selectedType}`)}
              </p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
