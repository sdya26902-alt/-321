import { DoctorApptCard } from "@/components/DoctorApptCard";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { ClipboardList, Loader2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

const SCOPES = [
  { value: "today", labelKey: "appt.today" },
  { value: "upcoming", labelKey: "appt.upcoming" },
  { value: "past", labelKey: "appt.past" },
  { value: "all", labelKey: "appt.all" },
] as const;

export default function DoctorAppointments() {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const initial = (searchParams.get("scope") as "today" | "upcoming" | "past" | "all") ?? "upcoming";
  const [scope, setScope] = useState<"today" | "upcoming" | "past" | "all">(initial);

  const appointments = useQuery(api.appointments.listForDoctor, { scope });

  return (
    <div>
      <h1 className="text-2xl font-black">{t("doctorApp.appointments")}</h1>

      <div className="mt-5 flex gap-1 rounded-2xl border border-border/70 bg-card p-1">
        {SCOPES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setScope(s.value)}
            className={cn(
              "flex-1 rounded-xl px-3 py-2 text-sm font-bold transition-colors",
              scope === s.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(s.labelKey)}
          </button>
        ))}
      </div>

      {appointments === undefined ? (
        <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          {t("common.loading")}
        </div>
      ) : appointments.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <ClipboardList className="h-10 w-10 text-muted-foreground/50" />
          <p className="text-base font-black">{t("doctorApp.empty")}</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {appointments.map((a) => (
            <DoctorApptCard key={a._id} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}
