import { DoctorApptCard } from "@/components/DoctorApptCard";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "convex/react";
import { CalendarDays, Loader2 } from "lucide-react";
import { Link } from "react-router";

export default function DoctorToday() {
  const { t } = useI18n();
  const dashboard = useQuery(api.appointments.doctorDashboard);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">{t("appt.today")}</h1>
        <Button asChild size="sm" variant="outline" className="rounded-full">
          <Link to="/doctor/availability">{t("doctorApp.availability")}</Link>
        </Button>
      </div>

      {dashboard === undefined ? (
        <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          {t("common.loading")}
        </div>
      ) : dashboard.today.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <CalendarDays className="h-10 w-10 text-muted-foreground/50" />
          <p className="text-base font-black">{t("appt.empty.today")}</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {dashboard.today.map((a) => (
            <DoctorApptCard key={a._id} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}
