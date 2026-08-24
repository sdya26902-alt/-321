import { StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatDate, formatTime } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type StatusFilter = "all" | "pending" | "confirmed" | "sample_collected" | "processing" | "completed" | "cancelled";

const FILTERS: StatusFilter[] = ["all", "pending", "confirmed", "sample_collected", "processing", "completed", "cancelled"];

const NEXT: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["sample_collected", "cancelled"],
  sample_collected: ["processing"],
  processing: ["completed"],
  completed: [],
  cancelled: [],
};

export default function AdminLabBookings() {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const list = useQuery(api.admin.listLabBookings, { status: filter === "all" ? undefined : filter });
  const setStatus = useMutation(api.admin.setLabBookingStatus);
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.labBookings")}</h1>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
              filter === f ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
            )}
          >
            {f === "all" ? t("common.all") : t(`lab.status.${f}`)}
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
          list.map((b) => (
            <Card key={b._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <FlaskConical className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black">{b.testName}</p>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {b.laboratoryName} · {b.patientName} {b.patientPhone ? `· ${b.patientPhone}` : ""} · {formatDate(b.date, lang)}
                    {b.startTime ? ` · ${formatTime(b.startTime, lang, t)}` : ""} · {b.bookingNumber}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-black text-primary">
                    {new Intl.NumberFormat(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-IQ").format(b.price)} {t("common.currency")}
                  </p>
                  {NEXT[b.status]?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {NEXT[b.status].map((s) => (
                        <Button
                          key={s}
                          size="sm"
                          variant={s === "cancelled" ? "destructive" : "default"}
                          className="rounded-full"
                          disabled={busy === `${b._id}-${s}`}
                          onClick={async () => {
                            setBusy(`${b._id}-${s}`);
                            try {
                              await setStatus({
                                bookingId: b._id as Id<"lab_bookings">,
                                status: s as "confirmed" | "sample_collected" | "processing" | "completed" | "cancelled",
                              });
                              toast.success(t("vendor.saved"));
                            } catch {
                              toast.error(t("common.error"));
                            } finally {
                              setBusy(null);
                            }
                          }}
                        >
                          {t(`lab.status.${s}`)}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
