import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { useConvex, useQuery } from "convex/react";
import { Download, FileText, Loader2 } from "lucide-react";
import { useState } from "react";

export default function AdminLabResults() {
  const { t } = useI18n();
  const convex = useConvex();
  const list = useQuery(api.admin.listLabResults);
  const [opening, setOpening] = useState<Id<"lab_results"> | null>(null);

  const open = async (id: Id<"lab_results">) => {
    setOpening(id);
    try {
      // Signed storage URL — admin-only, generated on demand.
      const url = await convex.query(api.laboratory.getResultUrl, { resultId: id });
      if (url) window.open(url, "_blank");
    } finally {
      setOpening(null);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.labResults")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lab.results.privacy")}</p>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {t("admin.empty")}
          </p>
        ) : (
          list.map((r) => (
            <Card key={r._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <FileText className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-black">{r.fileName ?? t("lab.results.file")}</p>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {r.testName} · {r.laboratoryName} · {r.bookingNumber} · {r.patientName}
                  </p>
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
    </div>
  );
}
