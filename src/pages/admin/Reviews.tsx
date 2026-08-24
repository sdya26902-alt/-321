import { InitialsAvatar, RatingStars } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { useMutation, useQuery } from "convex/react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

export default function AdminReviews() {
  const { t, lang } = useI18n();
  const list = useQuery(api.admin.listReviews);
  const toggleReview = useMutation(api.admin.toggleReview);

  const toggle = async (id: string, hidden: boolean) => {
    try {
      await toggleReview({ id: id as Id<"reviews"> });
      toast.success(hidden ? t("admin.show") : t("admin.hide"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.reviews")}</h1>

      <div className="mt-4 space-y-3">
        {list === undefined ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {t("admin.empty")}
          </p>
        ) : (
          list.map((r) => (
            <Card key={r._id} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <InitialsAvatar name={r.patientName} className="h-11 w-11 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black">{r.doctorName}</p>
                    <Badge variant="outline" className="rounded-full bg-secondary text-muted-foreground">
                      {r.patientName}
                    </Badge>
                    {r.status === "hidden" && (
                      <Badge variant="outline" className="rounded-full border-rose-200 bg-rose-50 text-rose-700">
                        {t("admin.hide")}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <RatingStars rating={r.rating} size={13} />
                    <span className="text-xs font-bold">{r.rating}</span>
                    <span className="text-[11px] font-semibold text-muted-foreground/70">
                      {new Date(r.createdAt).toLocaleDateString(lang === "ar" ? "ar-IQ" : lang === "ku" ? "ckb-IQ" : "en-GB")}
                    </span>
                  </div>
                  {r.comment && <p className="mt-2 text-sm leading-7 text-muted-foreground">{r.comment}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-full"
                  onClick={() => toggle(r._id, r.status === "hidden")}
                >
                  {r.status === "hidden" ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  {r.status === "hidden" ? t("admin.show") : t("admin.hide")}
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
