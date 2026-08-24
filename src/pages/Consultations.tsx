import { InitialsAvatar, StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { AudioLines, Link2, Loader2, MessageSquareText, Video } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

type Scope = "upcoming" | "past";

const TYPE_ICON: Record<string, typeof Video> = {
  video: Video,
  audio: AudioLines,
  chat: MessageSquareText,
};

export default function Consultations() {
  const { t, lang, pick } = useI18n();
  const [scope, setScope] = useState<Scope>("upcoming");
  const [cancelling, setCancelling] = useState<Id<"consultations"> | null>(null);

  const list = useQuery(api.consultations.listForPatient, { scope });
  const cancel = useMutation(api.consultations.cancel);

  const doCancel = async () => {
    if (cancelling === null) return;
    try {
      await cancel({ id: cancelling });
      toast.success(t("appt.status.cancelled"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setCancelling(null);
    }
  };

  const isActive = (c: { status: string }) =>
    ["pending", "confirmed", "in_progress"].includes(c.status);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("consult.title")}</h1>
        <Button asChild className="rounded-full">
          <Link to="/consultations/search">
            <Video className="h-4 w-4" />
            {t("consult.bookNew")}
          </Link>
        </Button>
      </div>

      <div className="mt-4 flex gap-1 rounded-2xl border border-border/70 bg-card p-1">
        {(["upcoming", "past"] as Scope[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setScope(s)}
            className={cn(
              "flex-1 rounded-xl px-3 py-2 text-center text-sm font-bold transition-colors",
              scope === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s === "upcoming" ? t("appt.upcoming") : t("appt.past")}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-32 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {scope === "upcoming" ? t("appt.empty.upcoming") : t("appt.empty.past")}
          </p>
        ) : (
          list.map((c) => {
            const TypeIcon = TYPE_ICON[c.type] ?? Video;
            return (
              <Card key={c._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <InitialsAvatar name={c.doctorName} className="h-12 w-12 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black">{c.doctorName}</p>
                      <StatusBadge status={c.status} />
                      <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">
                        <TypeIcon className="h-3 w-3" />
                        {t(`consult.type.${c.type}`)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {c.specialty ? pick(c.specialty) : ""} · {c.clinicName}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                  <p className="font-bold">{formatDate(c.date, lang)}</p>
                  <p className="font-bold">{formatTime(c.startTime, lang, t)} — {formatTime(c.endTime, lang, t)}</p>
                  <p className="font-black text-primary">{formatPrice(c.fee, lang, t)}</p>
                </div>
                <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
                  {c.paymentStatus === "paid"
                    ? t("appt.paid")
                    : c.paymentStatus === "pending"
                      ? t("pay.status.pending")
                      : c.paymentStatus === "refunded"
                        ? t("pay.status.refunded")
                        : t("appt.unpaid")}
                  {c.bookingNumber ? ` · ${c.bookingNumber}` : ""}
                </p>

                {isActive(c) && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                    {c.meetingUrl ? (
                      <Button asChild size="sm" variant="secondary" className="rounded-full">
                        <a href={c.meetingUrl} target="_blank" rel="noreferrer">
                          <Link2 className="h-4 w-4" />
                          {t("consult.joinPlaceholder")}
                        </a>
                      </Button>
                    ) : c.status === "confirmed" || c.status === "in_progress" ? (
                      <span className="flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1.5 text-xs font-bold text-accent-foreground">
                        <Video className="h-3.5 w-3.5" />
                        {t("consult.linkSoon")}
                      </span>
                    ) : null}
                    {c.status === "pending" || c.status === "confirmed" ? (
                      <AlertDialog open={cancelling === c._id} onOpenChange={(open) => !open && setCancelling(null)}>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive" size="sm" className="rounded-full" onClick={() => setCancelling(c._id)}>
                            {t("appt.cancel")}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("appt.cancel.confirm")}</AlertDialogTitle>
                            <AlertDialogDescription>{t("consult.cancelNote")}</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                            <AlertDialogAction className="rounded-full bg-destructive text-white" onClick={(e) => { e.preventDefault(); doCancel(); }}>
                              {cancelling === c._id ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.cancel")}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    ) : null}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
