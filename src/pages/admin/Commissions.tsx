import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  CircleDollarSign,
  Coins,
  HandCoins,
  Landmark,
  Loader2,
  PiggyBank,
  Plus,
  Settings2,
  Smartphone,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type CommissionStatus = "all" | "pending" | "earned" | "cancelled" | "refunded" | "settled";
type SettlementStatus = "all" | "pending" | "completed" | "cancelled";

const COMMISSION_TABS: { value: CommissionStatus; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "commission.status.pending" },
  { value: "earned", key: "commission.status.earned" },
  { value: "settled", key: "commission.status.settled" },
  { value: "cancelled", key: "commission.status.cancelled" },
  { value: "refunded", key: "commission.status.refunded" },
];

const SETTLEMENT_TABS: { value: SettlementStatus; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "settlement.status.pending" },
  { value: "completed", key: "settlement.status.completed" },
  { value: "cancelled", key: "settlement.status.cancelled" },
];

function commissionBadge(status: string, t: (k: string) => string) {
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
  return (
    <Badge variant="outline" className={cn("rounded-full", cls)}>
      {t(`commission.status.${status}`)}
    </Badge>
  );
}

function settlementBadge(status: string, t: (k: string) => string) {
  const cls =
    status === "completed"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-rose-200 bg-rose-50 text-rose-700";
  return (
    <Badge variant="outline" className={cn("rounded-full", cls)}>
      {t(`settlement.status.${status}`)}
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

export default function AdminCommissions() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"commissions" | "settlements">("commissions");
  const [cStatus, setCStatus] = useState<CommissionStatus>("all");
  const [sStatus, setSStatus] = useState<SettlementStatus>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [openCreate, setOpenCreate] = useState(false);

  // Settlement form state
  const [selDoctor, setSelDoctor] = useState("");
  const [selAmount, setSelAmount] = useState("");
  const [selDate, setSelDate] = useState("");
  const [selMethod, setSelMethod] = useState("cash");
  const [selReference, setSelReference] = useState("");
  const [selNotes, setSelNotes] = useState("");

  // Commission setting state
  const [settingInput, setSettingInput] = useState<string>("");

  const dashboard = useQuery(api.commissions.adminDashboard);
  const commissions = useQuery(api.commissions.listCommissions, {
    status: cStatus === "all" ? undefined : cStatus,
  });
  const settlements = useQuery(api.commissions.listSettlements, {
    status: sStatus === "all" ? undefined : sStatus,
  });
  const doctors = useQuery(api.admin.listDoctors, {});
  const createSettlement = useMutation(api.commissions.createSettlement);
  const updateSettlementStatus = useMutation(api.commissions.updateSettlementStatus);
  const updateSettings = useMutation(api.commissions.updateSettings);

  const saveSetting = async () => {
    const value = Number(settingInput);
    if (!Number.isFinite(value) || value < 0) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setBusy("setting");
    try {
      await updateSettings({ commissionPerBooking: Math.round(value) });
      toast.success(t("common.save"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  const openCreateDialog = () => {
    setSelDoctor("");
    setSelAmount("");
    setSelDate(new Date().toISOString().slice(0, 10));
    setSelMethod("cash");
    setSelReference("");
    setSelNotes("");
    setOpenCreate(true);
  };

  const submitSettlement = async () => {
    if (!selDoctor || Number(selAmount) <= 0 || !selDate) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setBusy("create");
    try {
      await createSettlement({
        doctorId: selDoctor as Id<"doctors">,
        amount: Number(selAmount),
        date: selDate,
        paymentMethod: selMethod as "cash" | "bank_transfer" | "zain_cash" | "other",
        reference: selReference || undefined,
        notes: selNotes || undefined,
      });
      toast.success(t("settlement.created"));
      setOpenCreate(false);
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  const setSettlement = async (id: string, status: "completed" | "cancelled") => {
    setBusy(`s-${id}`);
    try {
      await updateSettlementStatus({ id: id as Id<"settlements">, status });
      toast.success(status === "completed" ? t("settlement.completed") : t("settlement.cancelled"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  const d = dashboard;
  const stats: { label: string; value: string; icon: typeof Coins; accent?: boolean }[] = d
    ? [
        { label: t("commission.totalBookings"), value: formatNumber(d.totalBookings, lang), icon: CalendarCheck2 },
        { label: t("commission.completedBookings"), value: formatNumber(d.completedBookings, lang), icon: CheckCircle2 },
        { label: t("commission.bookingsValue"), value: formatPrice(d.totalBookingsValue, lang, t), icon: CircleDollarSign },
        { label: t("commission.totalCommission"), value: formatPrice(d.totalCommission, lang, t), icon: Coins, accent: true },
        { label: t("commission.earnedDue"), value: formatPrice(d.earnedCommission, lang, t), icon: HandCoins },
        { label: t("commission.settledPaid"), value: formatPrice(d.settledCommission, lang, t), icon: PiggyBank },
        { label: t("commission.cancelledTotal"), value: formatPrice(d.cancelledCommission, lang, t), icon: XCircle },
        { label: t("commission.refundedTotal"), value: formatPrice(d.refundedCommission, lang, t), icon: Wallet },
        { label: t("commission.today"), value: formatPrice(d.todayEarnings, lang, t), icon: TrendingUp },
        { label: t("commission.week"), value: formatPrice(d.weekEarnings, lang, t), icon: TrendingUp },
        { label: t("commission.month"), value: formatPrice(d.monthEarnings, lang, t), icon: TrendingUp },
      ]
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("commission.admin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("commission.admin.subtitle")}</p>
        </div>
        <Button className="rounded-full" onClick={openCreateDialog}>
          <Plus className="h-4 w-4" />
          {t("settlement.create")}
        </Button>
      </div>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {stats.map((s) => (
          <Card
            key={s.label}
            className={cn(
              "rounded-2xl border-border/70 p-4 shadow-soft",
              s.accent && "bg-primary text-primary-foreground",
            )}
          >
            <p
              className={cn(
                "flex items-center gap-2 text-[11px] font-bold",
                s.accent ? "text-primary-foreground/80" : "text-muted-foreground",
              )}
            >
              <s.icon className={cn("h-4 w-4", s.accent ? "text-accent" : "text-primary")} />
              {s.label}
            </p>
            <p className={cn("mt-2 text-lg font-black leading-tight", s.accent && "text-primary-foreground")}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Commission setting */}
      <Card className="mt-5 rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Settings2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-black">{t("commission.setting.title")}</p>
              <p className="text-xs text-muted-foreground">
                {d === undefined ? "…" : `${t("commission.setting.current")}: ${formatPrice(d.commissionPerBooking, lang, t)}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              step={500}
              dir="ltr"
              value={settingInput}
              onFocus={(e) => {
                if (d && settingInput === "") setSettingInput(String(d.commissionPerBooking));
                e.target.select();
              }}
              onChange={(e) => setSettingInput(e.target.value)}
              placeholder={d === undefined ? "" : String(d.commissionPerBooking)}
              className="w-32 rounded-xl text-end"
            />
            <Button className="rounded-full" disabled={busy === "setting"} onClick={saveSetting}>
              {busy === "setting" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("common.save")}
            </Button>
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("commissions")}
          className={cn(
            "rounded-full px-4 py-2 text-sm font-bold transition-colors",
            tab === "commissions" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
          )}
        >
          {t("commission.list.title")}
        </button>
        <button
          type="button"
          onClick={() => setTab("settlements")}
          className={cn(
            "rounded-full px-4 py-2 text-sm font-bold transition-colors",
            tab === "settlements" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
          )}
        >
          {t("settlement.list.title")}
          {d && d.pendingSettlements > 0 && tab === "settlements" && (
            <span className="ms-2 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-white">
              {d.pendingSettlements}
            </span>
          )}
        </button>
      </div>

      {/* Commissions list */}
      {tab === "commissions" && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {COMMISSION_TABS.map((tb) => (
              <button
                key={tb.value}
                type="button"
                onClick={() => setCStatus(tb.value)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                  cStatus === tb.value ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {t(tb.key)}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            {commissions === undefined ? (
              <Skeleton className="h-40 rounded-3xl" />
            ) : commissions.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
                {t("admin.empty")}
              </p>
            ) : (
              commissions.map((c) => (
                <Card key={c._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p dir="ltr" className="text-sm font-black tracking-wide text-primary">
                          {c.bookingNumber ?? "—"}
                        </p>
                        {commissionBadge(c.status, t)}
                        <span className="text-sm font-black text-foreground">{formatPrice(c.amount, lang, t)}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold">
                        {c.doctorName} · {c.clinicName ?? "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {c.appointmentDate && c.appointmentTime ? `${c.appointmentDate} · ${c.appointmentTime}` : ""}
                        {" · "}
                        {t("commission.fee")}: {formatPrice(c.fee, lang, t)}
                        {c.settledAt
                          ? ` · ${t("commission.settledOn")}: ${new Date(c.settledAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}`
                          : ""}
                      </p>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </>
      )}

      {/* Settlements list */}
      {tab === "settlements" && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {SETTLEMENT_TABS.map((tb) => (
              <button
                key={tb.value}
                type="button"
                onClick={() => setSStatus(tb.value)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                  sStatus === tb.value ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {t(tb.key)}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            {settlements === undefined ? (
              <Skeleton className="h-40 rounded-3xl" />
            ) : settlements.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
                {t("admin.empty")}
              </p>
            ) : (
              settlements.map((s) => (
                <Card key={s._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-black">{s.doctorName}</p>
                        {settlementBadge(s.status, t)}
                        <span className="text-sm font-black">{formatPrice(s.amount, lang, t)}</span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="outline" className="rounded-full border-border/70 bg-secondary/50 text-muted-foreground">
                          {methodIcon(s.paymentMethod)}
                          {methodLabel(s.paymentMethod, t)}
                        </Badge>
                        <span>{s.date}</span>
                        {s.reference && <span dir="ltr">{s.reference}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t("settlement.by")}: {s.adminName}
                        {s.notes ? ` · ${s.notes}` : ""}
                      </p>
                    </div>
                    {s.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          className="rounded-full"
                          disabled={busy !== null}
                          onClick={() => void setSettlement(s._id, "completed")}
                        >
                          {busy === `s-${s._id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          {t("settlement.complete")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full text-destructive"
                          disabled={busy !== null}
                          onClick={() => void setSettlement(s._id, "cancelled")}
                        >
                          {t("settlement.cancel")}
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        </>
      )}

      {/* Create settlement dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settlement.create")}</DialogTitle>
            <DialogDescription>{t("settlement.create.note")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.doctor")} *</Label>
              <select
                value={selDoctor}
                onChange={(e) => setSelDoctor(e.target.value)}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">{t("search.allSpecialties")}</option>
                {(doctors ?? []).map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.fullName} — {doc.clinicName ?? ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.amount")} *</Label>
                <Input type="number" min={0} step={1000} dir="ltr" value={selAmount} onChange={(e) => setSelAmount(e.target.value)} className="rounded-xl text-end" />
              </label>
              <label className="block">
                <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.date")} *</Label>
                <Input type="date" value={selDate} onChange={(e) => setSelDate(e.target.value)} className="rounded-xl" />
              </label>
            </div>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.method")} *</Label>
              <select
                value={selMethod}
                onChange={(e) => setSelMethod(e.target.value)}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="cash">{t("settlement.method.cash")}</option>
                <option value="bank_transfer">{t("settlement.method.bank_transfer")}</option>
                <option value="zain_cash">{t("settlement.method.zain_cash")}</option>
                <option value="other">{t("settlement.method.other")}</option>
              </select>
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.reference")}</Label>
              <Input dir="ltr" value={selReference} onChange={(e) => setSelReference(e.target.value)} className="rounded-xl text-end" placeholder="REF-…" />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("settlement.notes")}</Label>
              <Input value={selNotes} onChange={(e) => setSelNotes(e.target.value)} className="rounded-xl" />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setOpenCreate(false)}>
              {t("common.cancel")}
            </Button>
            <Button className="rounded-full" disabled={busy === "create"} onClick={submitSettlement}>
              {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : t("settlement.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
