import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { BadgeCheck, Building2, MapPin } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "all" | "pending" | "approved" | "rejected";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "admin.pending" },
  { value: "approved", key: "admin.approved" },
  { value: "rejected", key: "admin.rejected" },
];

export default function AdminClinics() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Status>("all");
  const list = useQuery(api.admin.listClinics, { status: tab === "all" ? undefined : tab });
  const setStatus = useMutation(api.admin.setClinicStatus);
  const toggleVerified = useMutation(api.admin.toggleClinicVerified);

  const areaName = (a: { ar: string; en: string; ku: string } | null) =>
    a ? (lang === "ar" ? a.ar : lang === "ku" ? a.ku : a.en) : "—";

  const approve = async (clinicId: string, approved: boolean) => {
    try {
      await setStatus({
        clinicId: clinicId as Id<"clinics">,
        status: approved ? "approved" : "rejected",
      });
      toast.success(approved ? t("admin.approved") : t("admin.rejected"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const verify = async (clinicId: string, verified: boolean) => {
    try {
      await toggleVerified({ clinicId: clinicId as Id<"clinics"> });
      toast.success(verified ? t("admin.unverify") : t("admin.verify"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.clinics")}</h1>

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
          list.map((c) => (
            <Card key={c._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Building2 className="h-7 w-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-black">{c.name}</p>
                    {c.isVerified && (
                      <Badge variant="outline" className="gap-1 rounded-full border-emerald-200 bg-emerald-50 text-emerald-700">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {t("admin.verified")}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full",
                        c.status === "approved" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                        c.status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
                        c.status === "rejected" && "border-rose-200 bg-rose-50 text-rose-700",
                      )}
                    >
                      {c.status === "approved" ? t("admin.approved") : c.status === "pending" ? t("admin.pending") : t("admin.rejected")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("admin.doctorName")}: {c.doctorName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    {c.address} · {areaName(c.area)} · {t("admin.fee")}: {c.consultationFee.toLocaleString(lang === "ar" ? "ar-IQ" : "en-US")} {t("common.currency")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.status === "pending" ? (
                    <>
                      <Button size="sm" className="rounded-full" onClick={() => approve(c._id, true)}>
                        {t("admin.approve")}
                      </Button>
                      <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => approve(c._id, false)}>
                        {t("admin.reject")}
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="outline" className="rounded-full" onClick={() => verify(c._id, c.isVerified)}>
                      {c.isVerified ? t("admin.unverify") : t("admin.verify")}
                    </Button>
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
