import { StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { FlaskConical, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

export default function LabBookings() {
  const { t, lang } = useI18n();
  const bookings = useQuery(api.laboratory.myBookings);
  const cancelBooking = useMutation(api.laboratory.cancelBooking);
  const [cancelling, setCancelling] = useState<Id<"lab_bookings"> | null>(null);

  const doCancel = async () => {
    if (cancelling === null) return;
    try {
      await cancelBooking({ bookingId: cancelling });
      toast.success(t("appt.status.cancelled"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setCancelling(null);
    }
  };

  const canCancel = (s: string) => s === "pending" || s === "confirmed";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("lab.bookings.title")}</h1>
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/directory?kind=laboratory">{t("lab.bookNew")}</Link>
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        {bookings === undefined ? (
          <Skeleton className="h-32 rounded-3xl" />
        ) : bookings.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <FlaskConical className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">{t("lab.bookings.empty")}</p>
            <p className="text-sm text-muted-foreground">{t("lab.bookings.empty.sub")}</p>
          </div>
        ) : (
          bookings.map((b) => (
            <Card key={b._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="font-black">{b.testName}</p>
                  <StatusBadge status={b.status} />
                </div>
                <p className="font-black text-primary">{formatPrice(b.price, lang, t)}</p>
              </div>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">
                {b.laboratoryName} · {formatDate(b.date, lang)}
                {b.startTime ? ` · ${formatTime(b.startTime, lang, t)}` : ""} · {b.bookingNumber}
              </p>
              {b.resultCount > 0 && (
                <div className="mt-3 border-t border-border/60 pt-3">
                  <Button asChild size="sm" variant="secondary" className="rounded-full">
                    <Link to="/lab-results">{t("lab.results.view")} ({b.resultCount})</Link>
                  </Button>
                </div>
              )}
              {canCancel(b.status) && (
                <div className="mt-3 border-t border-border/60 pt-3">
                  <AlertDialog open={cancelling === b._id} onOpenChange={(open) => !open && setCancelling(null)}>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm" className="rounded-full" onClick={() => setCancelling(b._id)}>
                        {t("orders.cancel")}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("orders.cancel.confirm")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("lab.bookings.cancel.sub")}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                        <AlertDialogAction className="rounded-full bg-destructive text-white" onClick={(e) => { e.preventDefault(); doCancel(); }}>
                          {cancelling === b._id ? <Loader2 className="h-4 w-4 animate-spin" /> : t("orders.cancel")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
