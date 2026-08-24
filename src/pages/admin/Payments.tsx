import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { Banknote, Coins, CreditCard, Loader2, Lock, RotateCcw, ShieldCheck, Smartphone, Undo2, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "all" | "pending" | "paid" | "failed" | "refunded" | "cancelled";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "pay.status.pending" },
  { value: "paid", key: "pay.status.paid" },
  { value: "failed", key: "pay.status.failed" },
  { value: "refunded", key: "pay.status.refunded" },
  { value: "cancelled", key: "pay.status.cancelled" },
];

function statusBadge(status: string, t: (k: string) => string) {
  const cls =
    status === "paid"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : status === "refunded"
          ? "border-sky-200 bg-sky-50 text-sky-700"
          : status === "cancelled"
            ? "border-slate-200 bg-slate-100 text-slate-600"
            : "border-rose-200 bg-rose-50 text-rose-700";
  const key =
    status === "paid"
      ? "pay.status.paid"
      : status === "pending"
        ? "pay.status.pending"
        : status === "refunded"
          ? "pay.status.refunded"
          : status === "cancelled"
            ? "pay.status.cancelled"
            : "pay.status.failed";
  return (
    <Badge variant="outline" className={cn("rounded-full", cls)}>
      {t(key)}
    </Badge>
  );
}

function providerLabel(provider: string | null, method: string | undefined, t: (k: string) => string) {
  if (provider === "zaincash") return t("pay.provider.zainCash");
  if (provider === "mastercard") return t("pay.provider.mastercard");
  if (provider === "visa") return t("pay.provider.visa");
  if (method === "cash") return t("pay.method.cash");
  return t("pay.method.card");
}

export default function AdminPayments() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Status>("all");
  const [providerFilter, setProviderFilter] = useState("all");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const stats = useQuery(api.payments.stats);
  const doctors = useQuery(api.admin.listDoctors, {});
  const providers = useQuery(api.payment.paymentProviders);
  const list = useQuery(api.payments.listAll, {
    status: tab === "all" ? undefined : tab,
    provider: providerFilter === "all" ? undefined : (providerFilter as "zaincash" | "mastercard" | "visa"),
    doctorId: doctorFilter === "all" ? undefined : (doctorFilter as Id<"doctors">),
    from: from || undefined,
    to: to || undefined,
  });
  const recordPayment = useMutation(api.payments.recordPayment);
  const refund = useMutation(api.payments.refund);
  const markFailed = useMutation(api.payments.markFailed);
  const setProviderMode = useMutation(api.payment.adminSetProviderMode);

  const act = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(okMsg ?? t("common.save"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("admin.payments.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("admin.payments.subtitle")}</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="rounded-2xl border-border/70 bg-primary p-4 text-primary-foreground shadow-soft">
          <p className="flex items-center gap-2 text-[11px] font-bold text-primary-foreground/80">
            <Coins className="h-4 w-4 text-accent" />
            {t("admin.payments.collected")}
          </p>
          <p className="mt-2 text-xl font-black">{stats === undefined ? "…" : formatPrice(stats.paidRevenue, lang, t)}</p>
          <p className="mt-0.5 text-[11px] text-primary-foreground/70">
            {stats === undefined ? "…" : formatNumber(stats.paidCount, lang)} {t("admin.payments.records")}
          </p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-4 shadow-soft">
          <p className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <Banknote className="h-4 w-4 text-emerald-600" />
            {t("pay.method.cash")}
          </p>
          <p className="mt-2 text-xl font-black">{stats === undefined ? "…" : formatNumber(stats.byMethod.cash, lang)}</p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-4 shadow-soft">
          <p className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <Smartphone className="h-4 w-4 text-amber-600" />
            {t("pay.method.zainCash")}
          </p>
          <p className="mt-2 text-xl font-black">{stats === undefined ? "…" : formatNumber(stats.byMethod.zainCash, lang)}</p>
        </Card>
        <Card className="rounded-2xl border-border/70 p-4 shadow-soft">
          <p className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <CreditCard className="h-4 w-4 text-sky-600" />
            {t("pay.method.card")}
          </p>
          <p className="mt-2 text-xl font-black">{stats === undefined ? "…" : formatNumber(stats.byMethod.card, lang)}</p>
        </Card>
      </div>

      {/* Provider availability (admin controls) */}
      <Card className="mt-5 rounded-3xl border-border/70 p-5 shadow-soft">
        <h2 className="flex items-center gap-2 text-sm font-black">
          <ShieldCheck className="h-4 w-4 text-primary" />
          {t("pay.providers.title")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{t("pay.providers.note")}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {(providers ?? []).map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 rounded-2xl border border-border/70 px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-black">{p.name}</p>
                <p className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                  {p.available ? (
                    <>
                      <ShieldCheck className="h-3 w-3 text-emerald-600" />
                      {t("pay.providers.mock")}
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" />
                      {t("pay.unavailable")}
                    </>
                  )}
                </p>
              </div>
              <Button
                size="sm"
                variant={p.available ? "outline" : "default"}
                className="rounded-full"
                disabled={busy !== null}
                onClick={() =>
                  void act(
                    `mode-${p.id}`,
                    () =>
                      setProviderMode({
                        provider: p.id as "zaincash" | "mastercard" | "visa",
                        mode: p.available ? "off" : "mock",
                      }),
                    p.available ? t("pay.providers.disabled") : t("pay.providers.enabled"),
                  )
                }
              >
                {busy === `mode-${p.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : p.available ? <Lock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                {p.available ? t("pay.providers.disable") : t("pay.providers.enable")}
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-3 rounded-xl bg-secondary/50 px-3 py-2 text-[11px] font-semibold leading-4 text-muted-foreground">
          {t("pay.providers.footnote")}
        </p>
      </Card>

      {/* Filters */}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={tab}
          onChange={(e) => setTab(e.target.value as Status)}
          className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-xs font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          {TABS.map((tb) => (
            <option key={tb.value} value={tb.value}>
              {t(tb.key)}
            </option>
          ))}
        </select>
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-xs font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">{t("pay.filter.allProviders")}</option>
          <option value="zaincash">{t("pay.provider.zainCash")}</option>
          <option value="mastercard">{t("pay.provider.mastercard")}</option>
          <option value="visa">{t("pay.provider.visa")}</option>
        </select>
        <select
          value={doctorFilter}
          onChange={(e) => setDoctorFilter(e.target.value)}
          className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-xs font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">{t("pay.filter.allDoctors")}</option>
          {(doctors ?? []).map((d) => (
            <option key={d._id} value={d._id}>
              {d.fullName}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-2 py-2 text-xs font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            title={t("pay.filter.from")}
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-2 py-2 text-xs font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            title={t("pay.filter.to")}
          />
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {t("admin.empty")}
          </p>
        ) : (
          list.map((p) => (
            <Card key={p._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p dir="ltr" className="text-sm font-black tracking-wide text-primary">
                      {p.bookingNumber ?? "—"}
                    </p>
                    {statusBadge(p.status, t)}
                    <span className="text-xs font-bold text-muted-foreground">
                      {formatPrice(p.amount, lang, t)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {p.patientName} ← {p.doctorName} · {p.clinicName ?? "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {p.appointmentDate && p.appointmentTime ? `${p.appointmentDate} · ${p.appointmentTime}` : ""}
                    {p.reference ? ` · ${t("pay.reference")}: ` : ""}
                    {p.reference ? <span dir="ltr">{p.reference}</span> : null}
                    {p.transactionId ? ` · ${t("pay.transactionId")}: ` : ""}
                    {p.transactionId ? <span dir="ltr">{p.transactionId}</span> : null}
                    {p.paidAt ? ` · ${new Date(p.paidAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="rounded-full border-border/70 bg-secondary/50 text-muted-foreground">
                    {p.method === "cash"
                      ? t("pay.method.cash")
                      : p.method === "zain_cash"
                        ? t("pay.method.zainCash")
                        : providerLabel(p.provider, p.method, t)}
                  </Badge>
                  {p.status === "pending" && (
                    <>
                      <Button
                        size="sm"
                        className="rounded-full"
                        disabled={busy !== null}
                        onClick={() => act(`paid-${p._id}`, () => recordPayment({ appointmentId: p.appointmentId }))}
                      >
                        {busy === `paid-${p._id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
                        {t("appt.markPaid")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full text-destructive"
                        disabled={busy !== null}
                        onClick={() => act(`failed-${p._id}`, () => markFailed({ appointmentId: p.appointmentId }))}
                      >
                        {busy === `failed-${p._id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                        {t("pay.markFailed")}
                      </Button>
                    </>
                  )}
                  {p.status === "paid" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={busy !== null}
                      onClick={() => act(`refund-${p._id}`, () => refund({ appointmentId: p.appointmentId }))}
                    >
                      {busy === `refund-${p._id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                      {t("pay.refund")}
                    </Button>
                  )}
                  {p.status === "refunded" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={busy !== null}
                      onClick={() => act(`repaid-${p._id}`, () => recordPayment({ appointmentId: p.appointmentId }))}
                    >
                      {busy === `repaid-${p._id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                      {t("pay.reRecord")}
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
