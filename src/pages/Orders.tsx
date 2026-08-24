import { StatusBadge } from "@/components/shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import { Loader2, PackageSearch } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

export default function Orders() {
  const { t, lang } = useI18n();
  const orders = useQuery(api.pharmacy.myOrders);
  const cancelOrder = useMutation(api.pharmacy.cancelOrder);
  const [cancelling, setCancelling] = useState<Id<"orders"> | null>(null);

  const doCancel = async () => {
    if (cancelling === null) return;
    try {
      await cancelOrder({ orderId: cancelling });
      toast.success(t("appt.status.cancelled"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setCancelling(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t("orders.title")}</h1>
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/directory?kind=pharmacy">{t("orders.shopMore")}</Link>
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        {orders === undefined ? (
          <Skeleton className="h-32 rounded-3xl" />
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <PackageSearch className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">{t("orders.empty")}</p>
            <p className="text-sm text-muted-foreground">{t("orders.empty.sub")}</p>
          </div>
        ) : (
          orders.map((o) => (
            <Card key={o._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="font-black">{o.orderNumber}</p>
                  <StatusBadge status={o.status} />
                </div>
                <p className="font-black text-primary">{formatPrice(o.total, lang, t)}</p>
              </div>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">
                {t("orders.pharmacy")}: {o.pharmacyName} · {formatDate(new Date(o.createdAt).toISOString().slice(0, 10), lang)} · {t("orders.cod")}
              </p>
              <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3">
                {o.items.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate font-semibold">
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="shrink-0 font-bold">{formatPrice(item.price * item.quantity, lang, t)}</span>
                  </div>
                ))}
              </div>
              {o.status === "pending" && (
                <div className="mt-3 border-t border-border/60 pt-3">
                  <AlertDialog open={cancelling === o._id} onOpenChange={(open) => !open && setCancelling(null)}>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm" className="rounded-full" onClick={() => setCancelling(o._id)}>
                        {t("orders.cancel")}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("orders.cancel.confirm")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("orders.cancel.sub")}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-full">{t("common.back")}</AlertDialogCancel>
                        <AlertDialogAction className="rounded-full bg-destructive text-white" onClick={(e) => { e.preventDefault(); doCancel(); }}>
                          {cancelling === o._id ? <Loader2 className="h-4 w-4 animate-spin" /> : t("orders.cancel")}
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
