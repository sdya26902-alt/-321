import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatNumber, formatPrice } from "@/lib/format";
import { useQuery } from "convex/react";
import {
  Activity,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Coins,
  Flag,
  Star,
  Stethoscope,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  pending: "#D97706",
  confirmed: "#059669",
  completed: "#0284C7",
  cancelled: "#E11D48",
  no_show: "#71717A",
};

export default function AdminDashboard() {
  const { t, lang } = useI18n();
  const stats = useQuery(api.admin.stats);
  const activity = useQuery(api.admin.activity, { limit: 12 });

  if (stats === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  const cards = [
    { key: t("admin.stats.totalPatients"), value: formatNumber(stats.totalPatients, lang), icon: Users, tone: "bg-teal-50 text-teal-700" },
    { key: t("admin.stats.totalDoctors"), value: formatNumber(stats.totalDoctors, lang), icon: Stethoscope, tone: "bg-emerald-50 text-emerald-700" },
    { key: t("admin.stats.totalClinics"), value: formatNumber(stats.totalClinics, lang), icon: Building2, tone: "bg-cyan-50 text-cyan-700" },
    { key: t("admin.stats.totalAppointments"), value: formatNumber(stats.totalAppointments, lang), icon: CalendarCheck2, tone: "bg-indigo-50 text-indigo-700" },
    { key: t("admin.stats.completed"), value: formatNumber(stats.completedAppointments, lang), icon: CheckCircle2, tone: "bg-sky-50 text-sky-700" },
    { key: t("admin.stats.cancelled"), value: formatNumber(stats.cancelledAppointments, lang), icon: XCircle, tone: "bg-rose-50 text-rose-700" },
    { key: t("admin.stats.revenue"), value: formatPrice(stats.totalRevenue, lang, t), icon: Coins, tone: "bg-amber-50 text-amber-700" },
    { key: t("admin.stats.avgRating"), value: stats.avgRating.toFixed(1), icon: Star, tone: "bg-yellow-50 text-yellow-700" },
  ];

  const statusData = Object.entries(stats.statusCounts)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => ({
      name: t(`appt.status.${name}`),
      value: count,
      color: STATUS_COLORS[name] ?? "#71717A",
    }));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black">{t("admin.overview")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("admin.stats.pendingDoctors")}: {formatNumber(stats.pendingDoctors, lang)} ·{" "}
            {t("admin.stats.pendingClinics")}: {formatNumber(stats.pendingClinics, lang)} ·{" "}
            {t("admin.stats.totalPayments")}: {formatNumber(stats.totalPayments, lang)}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.key} className="rounded-2xl border-border/70 p-4 shadow-soft">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${c.tone}`}>
              <c.icon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xl font-black">{c.value}</p>
            <p className="mt-0.5 text-[11px] font-bold text-muted-foreground">{c.key}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="rounded-3xl border-border/70 p-6 shadow-soft lg:col-span-2">
          <h2 className="mb-4 text-base font-black">{t("admin.chart.appointments")}</h2>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.days} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E2D8" />
                <XAxis dataKey="key" tick={{ fontSize: 10 }} tickFormatter={(v: string) => v.slice(8)} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip
                  formatter={(value: number | string, name: string) => [
                    `${value}`,
                    name === "count" ? t("admin.chart.appointments") : t("admin.stats.completed"),
                  ]}
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E2D8" }}
                />
                <Bar dataKey="count" fill="#0B4F4A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" fill="#E1A940" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
          <h2 className="mb-4 text-base font-black">{t("admin.chart.status")}</h2>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {statusData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5E2D8" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {statusData.map((s) => (
              <span key={s.name} className="flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 flex items-center gap-2 text-base font-black">
          <Activity className="h-4 w-4 text-primary" />
          {t("admin.activity")}
        </h2>
        {activity === undefined || activity.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("admin.empty")}</p>
        ) : (
          <div className="divide-y divide-border/60">
            {activity.map((a) => (
              <div key={a._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-bold" dir="ltr">
                    {a.action}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.targetType} · {a.targetId}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-muted-foreground/70">
                  {new Date(a.createdAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}{" "}
                  {new Date(a.createdAt).toLocaleTimeString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
