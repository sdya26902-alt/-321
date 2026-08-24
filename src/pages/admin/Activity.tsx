import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { Activity as ActivityIcon, ChevronLeft, ChevronRight, MessageSquareText } from "lucide-react";
import { useState } from "react";

export default function AdminActivity() {
  const { t, lang } = useI18n();
  const [limit, setLimit] = useState(50);
  const rows = useQuery(api.admin.activity, { limit });
  const deliveries = useQuery(api.messaging.adminListDeliveries, { limit: 20 });

  const dateFmt = (ts: number) =>
    new Date(ts).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB") +
    " " +
    new Date(ts).toLocaleTimeString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-black">
        <ActivityIcon className="h-6 w-6 text-primary" />
        {t("admin.activity")}
      </h1>

      <Card className="mt-5 rounded-3xl border-border/70 p-6 shadow-soft">
        {rows === undefined ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : rows.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">{t("admin.empty")}</p>
        ) : (
          <div className="divide-y divide-border/60">
            {rows.map((a) => (
              <div key={a._id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-black text-primary" dir="ltr">
                    {a.action}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("admin.target")}: {a.targetType} · {a.targetId}
                  </p>
                  {a.adminName && (
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                      {t("admin.by")}: {a.adminName}
                    </p>
                  )}
                  {a.details && (
                    <p className="mt-0.5 truncate text-xs font-semibold text-muted-foreground/70">{a.details}</p>
                  )}
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-muted-foreground/70">{dateFmt(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-4">
          <button
            type="button"
            disabled={limit <= 50}
            onClick={() => setLimit((l) => Math.max(50, l - 50))}
            className="flex items-center gap-1 rounded-full bg-secondary px-4 py-2 text-xs font-bold disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            {t("common.back")}
          </button>
          <button
            type="button"
            disabled={(rows?.length ?? 0) < limit}
            onClick={() => setLimit((l) => l + 50)}
            className="flex items-center gap-1 rounded-full bg-secondary px-4 py-2 text-xs font-bold disabled:opacity-40"
          >
            {t("common.confirm")}
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>
      </Card>

      {/* OTP delivery log (admin only) */}
      <h2 className="mt-8 flex items-center gap-2 text-lg font-black">
        <MessageSquareText className="h-5 w-5 text-primary" />
        {t("admin.otpLogs")}
      </h2>
      <Card className="mt-3 rounded-3xl border-border/70 p-6 shadow-soft">
        {deliveries === undefined ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : deliveries.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("admin.empty")}</p>
        ) : (
          <div className="divide-y divide-border/60">
            {deliveries.map((d) => (
              <div key={d._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p dir="ltr" className="font-mono text-xs font-black text-primary">
                    {d.phone}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {d.channel === "demo"
                      ? t("otp.channel.demo")
                      : d.channel === "sms"
                        ? t("otp.channel.sms")
                        : t("otp.channel.whatsapp")}
                    {d.hasPlaintext ? ` · ${t("admin.otp.demoVisible")}` : ""}
                    {d.error ? ` · ${d.error}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-full",
                      d.status === "delivered" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                      d.status === "sent" && "border-sky-200 bg-sky-50 text-sky-700",
                      d.status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
                      (d.status === "failed" || d.status === "expired") && "border-rose-200 bg-rose-50 text-rose-700",
                    )}
                  >
                    {t(`otp.status.${d.status}`)}
                  </Badge>
                  <span className="text-[11px] font-semibold text-muted-foreground/70">
                    {dateFmt(d.deliveredAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
