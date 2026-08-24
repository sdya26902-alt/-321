import { StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { CalendarDays, Clock, Loader2, MapPin, Stethoscope } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

const TABS = [
  { key: "upcoming", labelKey: "appt.upcoming" },
  { key: "past", labelKey: "appt.past" },
  { key: "all", labelKey: "appt.all" },
] as const;

export default function Appointments() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"upcoming" | "past" | "all">("upcoming");
  const appointments = useQuery(api.appointments.listMine, { scope: tab });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">{t("nav.myAppointments")}</h1>
        <Button asChild size="sm" className="rounded-full">
          <Link to="/search">
            <Stethoscope className="h-4 w-4" />
            {t("doctor.bookNow")}
          </Link>
        </Button>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex gap-1 rounded-2xl border border-border/70 bg-card p-1">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "flex-1 rounded-xl px-3 py-2 text-sm font-bold transition-colors",
              tab === item.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {appointments === undefined ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            {t("common.loading")}
          </div>
        ) : appointments.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <CalendarDays className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">
              {tab === "upcoming" ? t("appt.empty.upcoming") : t("appt.empty.past")}
            </p>
            <p className="text-sm text-muted-foreground">
              {tab === "upcoming" ? t("appt.empty.upcoming.sub") : ""}
            </p>
            {tab === "upcoming" && (
              <Button asChild size="sm" className="rounded-full">
                <Link to="/search">{t("hero.search.cta")}</Link>
              </Button>
            )}
          </div>
        ) : (
          appointments.map((a) => (
            <Link key={a._id} to={`/appointments/${a._id}`}>
              <Card className="shadow-soft rounded-2xl border-border/70 p-4 transition-shadow hover:shadow-lift">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-black">{a.doctorName}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">
                      {a.specialty.ar}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm">
                      <Clock className="h-3.5 w-3.5 text-primary/70" />
                      <b>{formatDate(a.date, lang)}</b>
                      <span className="text-muted-foreground">· {formatTime(a.startTime, lang, t)}</span>
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5" />
                      {a.clinicName}
                      {a.clinicAddress ? ` — ${a.clinicAddress}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
                  <p className="text-sm font-black text-primary">
                    {formatPrice(a.fee, lang, t)}
                  </p>
                  <p className="text-xs font-semibold text-muted-foreground">
                    {["paid", "paid_at_clinic", "paid_online"].includes(a.paymentStatus)
                      ? t("appt.paid")
                      : a.paymentStatus === "pending"
                        ? t("pay.status.pending")
                        : a.paymentStatus === "refunded"
                          ? t("pay.status.refunded")
                          : t("appt.unpaid")}
                  </p>
                </div>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
