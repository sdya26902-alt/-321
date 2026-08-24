import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatPrice, formatNumber } from "@/lib/format";
import { useQuery } from "convex/react";
import { Coins, TrendingUp, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function DoctorRevenue() {
  const { t, lang } = useI18n();
  const revenue = useQuery(api.doctors.revenue);

  if (revenue === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }
  if (revenue === null) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-border bg-card py-20 text-sm text-muted-foreground">
        {t("doctorApp.empty")}
      </div>
    );
  }

  const chartData = revenue.byMonth.map((m) => ({
    name: m.label.slice(5),
    amount: m.amount,
  }));

  return (
    <div>
      <h1 className="text-2xl font-black">{t("doctorApp.revenue.title")}</h1>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-border/70 bg-primary p-5 text-primary-foreground shadow-soft">
          <p className="flex items-center gap-2 text-xs font-bold text-primary-foreground/80">
            <Coins className="h-4 w-4 text-accent" />
            {t("doctorApp.revenue.total")}
          </p>
          <p className="mt-2 text-2xl font-black">{formatPrice(revenue.totalRevenue, lang, t)}</p>
          <p className="mt-1 text-[11px] text-primary-foreground/70">
            {revenue.totalCompleted} {t("doctorApp.stats.completed")}
          </p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-5 shadow-soft">
          <p className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            {t("doctorApp.revenue.month")}
          </p>
          <p className="mt-2 text-2xl font-black">{formatPrice(revenue.monthlyRevenue, lang, t)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {revenue.monthlyCount} {t("doctorApp.stats.monthly")}
          </p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-5 shadow-soft">
          <p className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <Wallet className="h-4 w-4 text-primary" />
            {t("doctorApp.stats.paid")}
          </p>
          <p className="mt-2 text-2xl font-black">{formatNumber(revenue.paidCount, lang)}</p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-5 shadow-soft">
          <p className="text-xs font-bold text-muted-foreground">{t("doctorApp.stats.unpaid")}</p>
          <p className="mt-2 text-2xl font-black">{formatNumber(revenue.unpaid, lang)}</p>
        </Card>
      </div>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 text-base font-black">{t("doctorApp.revenue.last6")}</h2>
        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E2D8" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value: number | string) => [
                  `${formatNumber(Number(value), lang)} ${t("common.currency")}`,
                ]}
                contentStyle={{ borderRadius: 12, border: "1px solid #E5E2D8" }}
              />
              <Bar dataKey="amount" fill="#0B4F4A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 text-base font-black">{t("doctorApp.revenue.recent")}</h2>
        {revenue.recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("doctorApp.empty")}</p>
        ) : (
          <div className="divide-y divide-border/60">
            {revenue.recent.map((r) => (
              <div key={r._id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-bold">{r.bookingNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.date} · {r.startTime}
                  </p>
                </div>
                <div className="text-end">
                  <p className="font-black">{formatPrice(r.fee, lang, t)}</p>
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    {["paid", "paid_at_clinic", "paid_online"].includes(r.paymentStatus)
                      ? t("appt.paid")
                      : r.paymentStatus === "pending"
                        ? t("pay.status.pending")
                        : r.paymentStatus === "refunded"
                          ? t("pay.status.refunded")
                          : t("appt.unpaid")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
