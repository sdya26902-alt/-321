import { DoctorApptCard } from "@/components/DoctorApptCard";
import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatPrice } from "@/lib/format";
import { useQuery } from "convex/react";
import { CalendarDays, CheckCircle2, ClipboardList, Coins, Loader2, Stethoscope } from "lucide-react";
import { Link } from "react-router";
import { DoctorRegister } from "./Register";

export default function DoctorDashboard() {
  const { t, lang } = useI18n();
  const profile = useQuery(api.doctors.myProfile);
  const dashboard = useQuery(api.appointments.doctorDashboard);

  if (profile === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
      </div>
    );
  }

  if (profile === null || profile.clinic === null) {
    return <DoctorRegister />;
  }

  const stats = [
    { label: t("doctorApp.stats.today"), value: dashboard?.todayCount ?? 0, icon: CalendarDays, to: "/doctor/today", color: "bg-primary/10 text-primary" },
    { label: t("doctorApp.stats.upcoming"), value: dashboard?.upcomingCount ?? 0, icon: ClipboardList, to: "/doctor/appointments", color: "bg-accent/15 text-accent-foreground" },
    { label: t("doctorApp.stats.completed"), value: dashboard?.completedCount ?? 0, icon: CheckCircle2, to: "/doctor/appointments?scope=past", color: "bg-emerald-50 text-emerald-700" },
    { label: t("doctorApp.stats.rating"), value: profile.doctor.ratingCount > 0 ? `${profile.doctor.rating.toFixed(1)} ★` : "—", icon: Stethoscope, to: "/doctor/reviews", color: "bg-sky-50 text-sky-700" },
  ];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <InitialsAvatar
            name={profile.doctor.fullName}
            photoUrl={profile.doctor.photoUrl}
            className="h-14 w-14 rounded-2xl"
            textClassName="text-lg"
          />
          <div>
            <h1 className="text-xl font-black">
              {t("doctorApp.welcome")}، {profile.doctor.fullName.replace("د. ", "")}
            </h1>
            <p className="text-sm text-muted-foreground">{profile.clinic.name}</p>
          </div>
        </div>
      </div>

      {(profile.clinic.status === "pending" || profile.doctor.status === "rejected") && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
          <p className="text-sm font-bold text-accent-foreground">
            {profile.doctor.status === "rejected" && profile.doctor.rejectionReason
              ? `${t("verify.status.rejected")}: ${profile.doctor.rejectionReason}`
              : t("doctorApp.pendingApproval")}
          </p>
          <Button asChild size="sm" className="rounded-full">
            <Link to="/doctor/verification">{t("doctorApp.verification")}</Link>
          </Button>
        </div>
      )}

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} to={s.to}>
            <Card className="shadow-soft rounded-2xl border-border/70 p-4 transition-shadow hover:shadow-lift">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </span>
              <p className="mt-3 text-2xl font-black">{s.value}</p>
              <p className="text-xs font-bold text-muted-foreground">{s.label}</p>
            </Card>
          </Link>
        ))}
      </div>

      {/* Revenue strip */}
      <Card className="mt-4 rounded-2xl border-border/70 bg-primary p-5 text-primary-foreground shadow-soft">
        <div className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold text-primary-foreground/80">
              <Coins className="h-4 w-4 text-accent" />
              {t("doctorApp.stats.revenue")}
            </p>
            <p className="mt-1 text-2xl font-black">
              {formatPrice(dashboard?.today.reduce((s, a) => s + a.fee, 0) ?? 0, lang, t)}
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-full border-white/30 bg-transparent text-primary-foreground hover:bg-white/10">
            <Link to="/doctor/revenue">{t("doctorApp.revenue.title")}</Link>
          </Button>
        </div>
      </Card>

      {/* Today's list */}
      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-black">{t("appt.today")}</h2>
        <Button asChild variant="ghost" size="sm" className="rounded-full text-xs">
          <Link to="/doctor/today">{t("common.all")}</Link>
        </Button>
      </div>
      {dashboard === undefined ? (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-12 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          {t("common.loading")}
        </div>
      ) : dashboard.today.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <CalendarDays className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-bold text-muted-foreground">{t("appt.empty.today")}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {dashboard.today.map((a) => (
            <DoctorApptCard key={a._id} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}
