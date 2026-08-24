import { InitialsAvatar } from "@/components/shared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  BadgeCheck,
  Eye,
  FileText,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Search,
  ShieldCheck,
  UserX,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "all" | "pending" | "approved" | "rejected" | "suspended";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "admin.pending" },
  { value: "approved", key: "admin.approved" },
  { value: "rejected", key: "admin.rejected" },
  { value: "suspended", key: "admin.suspended" },
];

function statusBadge(status: string, t: (k: string) => string) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full",
        status === "approved" && "border-emerald-200 bg-emerald-50 text-emerald-700",
        status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
        status === "rejected" && "border-rose-200 bg-rose-50 text-rose-700",
        status === "suspended" && "border-zinc-300 bg-zinc-100 text-zinc-700",
      )}
    >
      {status === "approved" ? t("admin.approved") : status === "pending" ? t("admin.pending") : status === "rejected" ? t("admin.rejected") : t("admin.suspended")}
    </Badge>
  );
}

function docTypeLabel(type: string, label: string | null | undefined, t: (k: string) => string) {
  if (type === "other") return label || t("verify.doc.other");
  return t(`verify.doc.${type}`);
}

function docTypeIcon(type: string) {
  if (type === "id") return <IdCard className="h-5 w-5" />;
  if (type === "photo") return <ImageIcon className="h-5 w-5" />;
  return <FileText className="h-5 w-5" />;
}

export default function AdminVerifications() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Status>("pending");
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState<string | null>(null); // doctor id
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const list = useQuery(api.verification.adminListVerifications, {
    status: tab === "all" ? undefined : tab,
    query: query || undefined,
  });
  const docs = useQuery(
    api.verification.adminGetDocumentUrls,
    viewing ? { doctorId: viewing as Id<"doctors"> } : "skip",
  );
  const setVerification = useMutation(api.verification.adminSetVerification);

  const pendingCount = list?.filter((d) => d.status === "pending").length ?? 0;

  const approve = async (doctorId: string) => {
    try {
      await setVerification({ doctorId: doctorId as Id<"doctors">, status: "approved" });
      toast.success(t("verify.admin.approved"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const reject = async () => {
    if (rejecting === null) return;
    try {
      await setVerification({
        doctorId: rejecting as Id<"doctors">,
        status: "rejected",
        reason: reason.trim() || undefined,
      });
      toast.success(t("verify.admin.rejected"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setRejecting(null);
      setReason("");
    }
  };

  const suspend = async (doctorId: string, suspended: boolean) => {
    try {
      await setVerification({
        doctorId: doctorId as Id<"doctors">,
        status: suspended ? "approved" : "suspended",
      });
      toast.success(suspended ? t("admin.activate") : t("admin.suspend"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const specName = (s: { ar: string; en: string; ku: string } | null) =>
    s ? (lang === "ar" ? s.ar : lang === "ku" ? s.ku : s.en) : "—";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("verify.admin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("verify.admin.subtitle")}</p>
        </div>
        {pendingCount > 0 && (
          <Badge className="gap-1.5 rounded-full border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-800">
            <ShieldCheck className="h-4 w-4" />
            {pendingCount} {t("verify.admin.waiting")}
          </Badge>
        )}
      </div>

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
          list.map((d) => (
            <Card key={d._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <InitialsAvatar name={d.fullName} className="h-14 w-14 rounded-2xl" textClassName="text-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-black">{d.fullName}</p>
                    {statusBadge(d.status, t)}
                    {d.status === "approved" && (
                      <Badge className="gap-1 rounded-full border-emerald-200 bg-emerald-50 text-emerald-700">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {t("verify.verifiedBadge")}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {specName(d.specialty)} · {d.clinicName ?? "—"} · {t("admin.phone")}: {d.phone ?? "—"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
                    <span>{t("verify.docCount")}: {d.docCount}</span>
                    <span>{t("verify.joined")}: {relativeTime(d.createdAt, lang)}</span>
                    {d.status === "approved" && d.verifiedAt && (
                      <span>{t("verify.verifiedAt")}: {relativeTime(d.verifiedAt, lang)}</span>
                    )}
                  </div>
                  {d.status === "rejected" && d.rejectionReason && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-700">
                      {t("verify.reason")}: {d.rejectionReason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setViewing(d.doctorId)}>
                    <Eye className="h-4 w-4" />
                    {t("verify.viewDocs")} ({d.docCount})
                  </Button>
                  {d.status !== "approved" && (
                    <Button size="sm" className="rounded-full" onClick={() => void approve(d.doctorId)}>
                      <BadgeCheck className="h-4 w-4" />
                      {t("admin.approve")}
                    </Button>
                  )}
                  {d.status !== "rejected" && d.status !== "suspended" && (
                    <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => setRejecting(d.doctorId)}>
                      {t("admin.reject")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={d.status === "suspended" ? "default" : "outline"}
                    className={cn("rounded-full", d.status !== "suspended" && "text-destructive")}
                    onClick={() => void suspend(d.doctorId, d.status === "suspended")}
                  >
                    <UserX className="h-4 w-4" />
                    {d.status === "suspended" ? t("admin.activate") : t("admin.suspend")}
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Documents viewer */}
      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("verify.viewDocs")}</DialogTitle>
            <DialogDescription>{t("verify.admin.docsNote")}</DialogDescription>
          </DialogHeader>
          {docs === undefined ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              {t("common.loading")}
            </div>
          ) : docs.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("verify.noDocs")}</p>
          ) : (
            <div className="space-y-3">
              {docs.map((doc) => (
                <div key={doc._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-background p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    {docTypeIcon(doc.docType)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{docTypeLabel(doc.docType, doc.label, t)}</p>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">
                      {doc.fileName ?? ""}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{relativeTime(doc.uploadedAt, lang)}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-full",
                      doc.status === "approved" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                      doc.status === "rejected" && "border-rose-200 bg-rose-50 text-rose-700",
                      doc.status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
                    )}
                  >
                    {doc.status === "approved" ? t("admin.approved") : doc.status === "rejected" ? t("admin.rejected") : t("admin.pending")}
                  </Badge>
                  {doc.url && (
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <a href={doc.url} target="_blank" rel="noreferrer">
                        <Eye className="h-4 w-4" />
                        {t("verify.view")}
                      </a>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject with reason */}
      <AlertDialog open={rejecting !== null} onOpenChange={(open) => !open && setRejecting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("admin.reject")}</AlertDialogTitle>
            <AlertDialogDescription>{t("verify.admin.rejectReason")}</AlertDialogDescription>
          </AlertDialogHeader>
          <Label className="text-xs font-bold text-muted-foreground">{t("verify.reason")} *</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="rounded-xl" placeholder={t("admin.notePlaceholder")} />
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={reject} className="bg-destructive text-destructive-foreground">
              {t("admin.reject")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
