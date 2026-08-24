import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, Flag, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "all" | "open" | "in_progress" | "resolved";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "open", key: "admin.open" },
  { value: "in_progress", key: "admin.inProgress" },
  { value: "resolved", key: "admin.resolved" },
];

const STATUS_STYLE: Record<string, string> = {
  open: "border-rose-200 bg-rose-50 text-rose-700",
  in_progress: "border-amber-200 bg-amber-50 text-amber-700",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export default function AdminReports() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Status>("all");
  const list = useQuery(api.admin.listReports, { status: tab === "all" ? undefined : tab });
  const updateReport = useMutation(api.admin.updateReport);
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const update = async (id: string, status: "open" | "in_progress" | "resolved") => {
    setBusy(id);
    try {
      await updateReport({
        id: id as Id<"reports">,
        status,
        note: note[id]?.trim() || undefined,
      });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.reports")}</h1>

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
          list.map((r) => (
            <Card key={r._id} className="rounded-3xl border-border/70 p-5 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <Flag className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-black">{r.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.userName} · {r.userPhone ?? "—"} ·{" "}
                      {new Date(r.createdAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className={cn("rounded-full", STATUS_STYLE[r.status])}>
                  {r.status === "open" ? t("admin.open") : r.status === "in_progress" ? t("admin.inProgress") : t("admin.resolved")}
                </Badge>
              </div>
              <p className="mt-3 rounded-2xl bg-secondary/50 px-4 py-3 text-sm leading-7">{r.message}</p>
              {r.adminNote && (
                <p className="mt-2 rounded-2xl border border-border/70 bg-card px-4 py-3 text-xs font-semibold text-muted-foreground">
                  {t("admin.note")}: {r.adminNote}
                </p>
              )}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Label className="mb-1 block text-[11px] font-bold text-muted-foreground">{t("admin.note")}</Label>
                  <Textarea
                    value={note[r._id] ?? ""}
                    onChange={(e) => setNote((prev) => ({ ...prev, [r._id]: e.target.value }))}
                    rows={2}
                    className="rounded-xl"
                    placeholder={t("admin.notePlaceholder")}
                  />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => update(r._id, "in_progress")} disabled={busy === r._id}>
                    {busy === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {t("admin.inProgress")}
                  </Button>
                  <Button size="sm" className="rounded-full" onClick={() => update(r._id, "resolved")} disabled={busy === r._id}>
                    <CheckCircle2 className="h-4 w-4" />
                    {t("admin.resolved")}
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
