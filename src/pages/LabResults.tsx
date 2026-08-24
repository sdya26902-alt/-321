import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { useConvex, useQuery } from "convex/react";
import { Download, FileText, FlaskConical, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

export default function LabResults() {
  const { t } = useI18n();
  const convex = useConvex();
  const results = useQuery(api.laboratory.myResults);
  const [opening, setOpening] = useState<Id<"lab_results"> | null>(null);

  const open = async (id: Id<"lab_results">) => {
    setOpening(id);
    try {
      // Signed, temporary storage URL — generated on demand for this user only.
      const url = await convex.query(api.laboratory.getResultUrl, { resultId: id });
      if (url) window.open(url, "_blank");
    } finally {
      setOpening(null);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("lab.results.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lab.results.sub")}</p>

      <div className="mt-5 space-y-3">
        {results === undefined ? (
          <Skeleton className="h-32 rounded-3xl" />
        ) : results.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <FlaskConical className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">{t("lab.results.empty")}</p>
            <p className="text-sm text-muted-foreground">{t("lab.results.empty.sub")}</p>
            <Button asChild variant="outline" className="mt-2 rounded-full">
              <Link to="/lab-bookings">{t("lab.bookings.title")}</Link>
            </Button>
          </div>
        ) : (
          results.map((r) => (
            <Card key={r._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <FileText className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-black">{r.fileName ?? t("lab.results.file")}</p>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {r.testName} · {r.laboratoryName} · {r.bookingNumber}
                  </p>
                  {r.notes && <p className="mt-1 text-xs text-muted-foreground">{r.notes}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-full"
                  disabled={opening === r._id}
                  onClick={() => open(r._id)}
                >
                  {opening === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {t("lab.results.download")}
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
      <p className="mt-4 rounded-xl bg-secondary/50 px-3 py-2.5 text-[11px] font-semibold leading-5 text-muted-foreground">
        {t("lab.results.privacy")}
      </p>
    </div>
  );
}
