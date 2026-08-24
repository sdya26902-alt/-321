import { InitialsAvatar } from "@/components/shared";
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
import { CalendarCheck2, Search, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function AdminPatients() {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState("");
  const list = useQuery(api.admin.listPatients, { query: query || undefined });
  const toggleStatus = useMutation(api.admin.toggleUserStatus);

  const toggleSuspend = async (userId: string, suspended: boolean) => {
    try {
      await toggleStatus({ userId: userId as Id<"users"> });
      toast.success(suspended ? t("admin.activate") : t("admin.suspend"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.patients")}</h1>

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
                <InitialsAvatar name={p.name} className="h-14 w-14 rounded-2xl" textClassName="text-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-black">{p.name}</p>
                    {p.status === "suspended" && (
                      <Badge variant="outline" className="gap-1 rounded-full border-rose-200 bg-rose-50 text-rose-700">
                        <UserX className="h-3.5 w-3.5" />
                        {t("admin.suspended")}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground" dir="ltr">
                    {p.phone}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    {t("admin.appointmentCount")}: {p.appointmentCount}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground/70">
                    {t("admin.createdAt")}:{" "}
                    {new Date(p.createdAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}
                  </span>
                  <Button
                    size="sm"
                    variant={p.status === "suspended" ? "default" : "outline"}
                    className={cn("rounded-full", p.status !== "suspended" && "text-destructive")}
                    onClick={() => toggleSuspend(p._id, p.status === "suspended")}
                  >
                    {p.status === "suspended" ? t("admin.activate") : t("admin.suspend")}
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
