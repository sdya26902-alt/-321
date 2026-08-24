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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { FlaskConical, Search, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "all" | "pending" | "approved" | "rejected";

const TABS: { value: Status; key: string }[] = [
  { value: "all", key: "common.all" },
  { value: "pending", key: "admin.pending" },
  { value: "approved", key: "admin.approved" },
  { value: "rejected", key: "admin.rejected" },
];

export default function AdminLaboratories() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Status>("all");
  const [query, setQuery] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const list = useQuery(api.admin.listLaboratories, {
    status: tab === "all" ? undefined : tab,
    query: query || undefined,
  });
  const setStatus = useMutation(api.admin.setLaboratoryStatus);
  const toggleStatus = useMutation(api.admin.toggleUserStatus);

  const approve = async (id: string, userId: string | null) => {
    try {
      await setStatus({ laboratoryId: id as Id<"laboratories">, status: "approved" });
      if (userId) await toggleStatus({ userId: userId as Id<"users"> }).catch(() => {});
      toast.success(t("admin.approved"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const reject = async () => {
    if (rejecting === null) return;
    try {
      await setStatus({
        laboratoryId: rejecting as Id<"laboratories">,
        status: "rejected",
        reason: reason.trim() || undefined,
      });
      toast.success(t("admin.rejected"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setRejecting(null);
      setReason("");
    }
  };

  const toggleSuspend = async (userId: string | null, suspended: boolean) => {
    if (!userId) return;
    try {
      await toggleStatus({ userId: userId as Id<"users"> });
      toast.success(suspended ? t("admin.activate") : t("admin.suspend"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.laboratories")}</h1>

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
          list.map((l) => (
            <Card key={l._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <FlaskConical className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-black">{l.name}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full",
                        l.status === "approved" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                        l.status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
                        l.status === "rejected" && "border-rose-200 bg-rose-50 text-rose-700",
                      )}
                    >
                      {l.status === "approved" ? t("admin.approved") : l.status === "pending" ? t("admin.pending") : t("admin.rejected")}
                    </Badge>
                    {l.userStatus === "suspended" && (
                      <Badge variant="outline" className="rounded-full border-rose-200 bg-rose-50 text-rose-700">
                        <UserX className="h-3.5 w-3.5" />
                        {t("admin.suspended")}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("admin.phone")}: {l.phone ?? "—"}
                    {l.address ? ` · ${l.address}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {l.status === "pending" && (
                    <>
                      <Button size="sm" className="rounded-full" onClick={() => approve(l._id, l.userId)}>
                        {t("admin.approve")}
                      </Button>
                      <Button size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => setRejecting(l._id)}>
                        {t("admin.reject")}
                      </Button>
                    </>
                  )}
                  {l.userId && (
                    <Button
                      size="sm"
                      variant={l.userStatus === "suspended" ? "default" : "outline"}
                      className={cn("rounded-full", l.userStatus !== "suspended" && "text-destructive")}
                      onClick={() => toggleSuspend(l.userId, l.userStatus === "suspended")}
                    >
                      {l.userStatus === "suspended" ? t("admin.activate") : t("admin.suspend")}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      <AlertDialog open={rejecting !== null} onOpenChange={(open) => !open && setRejecting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("admin.reject")}</AlertDialogTitle>
            <AlertDialogDescription>{t("admin.reject.reason")}</AlertDialogDescription>
          </AlertDialogHeader>
          <Label className="text-xs font-bold text-muted-foreground">{t("admin.reject.reason")}</Label>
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
