import { StatusBadge } from "@/components/shared";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { useState } from "react";

type Status = "all" | "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "appt.status.pending" },
  { value: "confirmed", key: "appt.status.confirmed" },
  { value: "completed", key: "appt.status.completed" },
  { value: "cancelled", key: "appt.status.cancelled" },
  { value: "no_show", key: "appt.status.no_show" },
];

export default function AdminAppointments() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Status>("all");
  const list = useQuery(api.admin.listAppointments, { status: tab === "all" ? undefined : tab });

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.appointments")}</h1>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {TABS.map((tb) => (
          <button
            key={tb.value}
            type="button"
            onClick={() => setTab(tb.value)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-bold transition-colors",
              tab === tb.value ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
            )}
          >
            {t(tb.key)}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {t("admin.empty")}
          </p>
        ) : (
          list.map((a) => (
            <Card key={a._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-black" dir="ltr">
                      {a.bookingNumber}
                    </p>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="mt-1 text-sm font-bold">
                    {a.doctorName} — {a.clinicName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("admin.patientName")}: {a.patientName} · {a.patientPhone ?? "—"}
                  </p>
                </div>
                <div className="shrink-0 text-start sm:text-end">
                  <p className="text-sm font-black">
                    {a.date} · {a.startTime}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {a.fee.toLocaleString()} {t("common.currency")} ·{" "}
                    {["paid", "paid_at_clinic", "paid_online"].includes(a.paymentStatus) ? t("appt.paid") : t("appt.unpaid")}
                  </p>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
