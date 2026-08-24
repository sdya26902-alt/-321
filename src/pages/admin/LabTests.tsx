import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { FlaskRound, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function AdminLabTests() {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState("");
  const list = useQuery(api.admin.listLabTests, { query: query || undefined });
  const toggle = useMutation(api.admin.toggleTestActive);
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.labTests")}</h1>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("admin.search")}
          className="rounded-full ps-10"
        />
      </div>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {query ? t("admin.noResults") : t("admin.empty")}
          </p>
        ) : (
          list.map((test) => (
            <Card key={test._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <FlaskRound className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black">{test.name}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full",
                        test.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "text-muted-foreground",
                      )}
                    >
                      {test.isActive ? t("admin.active") : t("admin.hide")}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {test.laboratoryName}
                    {test.resultTime ? ` · ${t("lab.resultTime")}: ${test.resultTime}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-black text-primary">
                    {new Intl.NumberFormat(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-IQ").format(test.price)} {t("common.currency")}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={busy === test._id}
                    onClick={async () => {
                      setBusy(test._id);
                      try {
                        await toggle({ testId: test._id as Id<"lab_tests"> });
                        toast.success(t("vendor.saved"));
                      } catch {
                        toast.error(t("common.error"));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {t(test.isActive ? "admin.hide" : "admin.show")}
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
