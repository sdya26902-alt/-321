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
import { PackageSearch, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function AdminProducts() {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState("");
  const list = useQuery(api.admin.listProducts, { query: query || undefined });
  const toggle = useMutation(api.admin.toggleProductActive);
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.products")}</h1>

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
          list.map((p) => (
            <Card key={p._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <PackageSearch className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black">{p.name}</p>
                    {p.requiresPrescription && (
                      <Badge className="rounded-full border-amber-200 bg-amber-50 text-amber-700">{t("pharm.rx")}</Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full",
                        p.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "text-muted-foreground",
                      )}
                    >
                      {p.isActive ? t("admin.active") : t("admin.hide")}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {p.pharmacyName}
                    {p.category ? ` · ${p.category}` : ""}
                    {lang === "ar" ? "" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-end">
                    <p className="text-sm font-black text-primary">
                      {new Intl.NumberFormat(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-IQ").format(p.price)} {t("common.currency")}
                    </p>
                    <p className="text-[11px] font-semibold text-muted-foreground">{t("pharm.quantity")}: {p.quantity}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={busy === p._id}
                    onClick={async () => {
                      setBusy(p._id);
                      try {
                        await toggle({ productId: p._id });
                        toast.success(t("vendor.saved"));
                      } catch {
                        toast.error(t("common.error"));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {t(p.isActive ? "admin.hide" : "admin.show")}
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
