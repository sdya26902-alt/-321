import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import {
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  Coins,
  HandCoins,
  Landmark,
  PiggyBank,
  ReceiptText,
  Smartphone,
  Wallet,
  WalletCards,
} from "lucide-react";
import { Link } from "react-router";

function statusBadge(status: string, t: (k: string) => string) {
  const cls =
    status === "earned"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "settled"
        ? "border-teal-200 bg-teal-50 text-teal-700"
        : status === "pending"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : status === "refunded"
            ? "border-sky-200 bg-sky-50 text-sky-700"
            : "border-rose-200 bg-rose-50 text-rose-700";
  const key = ["pending", "earned", "cancelled", "refunded", "settled"].includes(status)
    ? `commission.status.${status}`
    : `settlement.status.${status}`;
  return (
    <Badge variant="outline" className={cn("rounded-full", cls)}>
      {t(key)}
    </Badge>
  );
}

function methodLabel(method: string, t: (k: string) => string) {
  return t(`settlement.method.${method}`);
}

function methodIcon(method: string) {
  if (method === "cash") return <Banknote className="h-4 w-4" />;
  if (method === "bank_transfer") return <Landmark className="h-4 w-4" />;
  if (method === "zain_cash") return <Smartphone className="h-4 w-4" />;
  return <Wallet className="h-4 w-4" />;
}

export default function DoctorStatement() {
  const { t, lang } = useI18n();
  const st = useQuery(api.commissions.doctorStatement);

  if (st === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const stats = [
    { label: t("commission.totalBookings"), value: formatNumber(st.totalBookings, lang), icon: CalendarCheck2, color: "bg-primary/10 text-primary" },
    { label: t("commission.completedBookings"), value: formatNumber(st.completedBookings, lang), icon: CheckCircle2, color: "bg-emerald-50 text-emerald-700" },
    { label: t("statement.bookingsValue"), value: formatPrice(st.bookingsValue, lang, t), icon: WalletCards, color: "bg-sky-50 text-sky-700" },
    { label: t("statement.maw3idiCommission"), value: formatPrice(st.totalCommission, lang, t), icon: Coins, color: "bg-amber-50 text-amber-700" },
    { label: t("statement.doctorDue"), value: formatPrice(st.doctorDue, lang, t), icon: HandCoins, color: "bg-primary/10 text-primary" },
    { label: t("statement.paidToDoctor"), value: formatPrice(st.paidToDoctor, lang, t), icon: PiggyBank, color: "bg-emerald-50 text-emerald-700" },
    { label: t("statement.remainingBalance"), value: formatPrice(st.remainingBalance, lang, t), icon: Wallet, color: "bg-rose-50 text-rose-700" },
  ];

  // Payment-collection split: electronic vs at-clinic (from paid payments).
  const collectionSplit = [
    { label: t("statement.onlineCollected"), value: formatPrice(st.onlinePaid, lang, t), icon: Smartphone, color: "bg-sky-50 text-sky-700" },
    { label: t("statement.clinicCollected"), value: formatPrice(st.clinicPaid, lang, t), icon: Banknote, color: "bg-emerald-50 text-emerald-700" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("statement.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("statement.subtitle")}</p>
        </div>
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/doctor/revenue">{t("doctorApp.revenue.title")}</Link>
        </Button>
      </div>

      {/* Balance strip */}
      <Card className="mt-5 rounded-3xl border-border/70 bg-primary p-6 text-primary-foreground shadow-soft">
        <p className="flex items-center gap-2 text-xs font-bold text-primary-foreground/80">
          <Wallet className="h-4 w-4 text-accent" />
          {t("statement.remainingBalance")}
        </p>
        <p className="mt-1 text-3xl font-black">{formatPrice(st.remainingBalance, lang, t)}</p>
        <p className="mt-1 text-xs text-primary-foreground/70">
          {t("statement.rate")}: {formatPrice(st.commissionPerBooking, lang, t)} / {t("statement.perBooking")}
        </p>
      </Card>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="rounded-2xl border-border/70 p-4 shadow-soft">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
              <s.icon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xl font-black">{s.value}</p>
            <p className="text-xs font-bold text-muted-foreground">{s.label}</p>
          </Card>
        ))}
      </div>

      {/* Collection split: electronic vs at-clinic */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        {collectionSplit.map((s) => (
          <Card key={s.label} className="rounded-2xl border-border/70 p-4 shadow-soft">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
              <s.icon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-xl font-black">{s.value}</p>
            <p className="text-xs font-bold text-muted-foreground">{s.label}</p>
          </Card>
        ))}
      </div>

      {/* Commissions */}
      <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-black">
          <ReceiptText className="h-5 w-5 text-primary" />
          {t("statement.commissions")}
        </h2>
        {st.commissions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            {t("statement.noCommissions")}
          </p>
        ) : (
          <div className="space-y-2.5">
            {st.commissions.slice(0, 15).map((c) => (
              <div key={c._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-background px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p dir="ltr" className="text-sm font-black tracking-wide text-primary">
                    {c.bookingNumber ?? "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.appointmentDate && c.appointmentTime ? `${c.appointmentDate} · ${c.appointmentTime}` : ""}
                  </p>
                </div>
                <div className="text-end">
                  <p className="text-sm font-black">{formatPrice(c.amount, lang, t)}</p>
                  <p className="text-[11px] text-muted-foreground">{t("commission.fee")}: {formatPrice(c.fee, lang, t)}</p>
                </div>
                {statusBadge(c.status, t)}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Settlements */}
      <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-black">
          <PiggyBank className="h-5 w-5 text-primary" />
          {t("statement.settlements")}
        </h2>
        {st.settlements.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            {t("statement.noSettlements")}
          </p>
        ) : (
          <div className="space-y-2.5">
            {st.settlements.map((s) => (
              <div key={s._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-background px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black">{formatPrice(s.amount, lang, t)}</p>
                    {statusBadge(s.status, t)}
                    <Badge variant="outline" className="rounded-full border-border/70 bg-secondary/50 text-muted-foreground">
                      {methodIcon(s.paymentMethod)}
                      {methodLabel(s.paymentMethod, t)}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {s.date}
                    {s.reference ? ` · ${s.reference}` : ""}
                    {s.notes ? ` · ${s.notes}` : ""}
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
