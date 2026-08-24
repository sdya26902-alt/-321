import { RatingStars } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { relativeTime } from "@/lib/format";
import { useQuery } from "convex/react";
import { Star } from "lucide-react";

export default function DoctorReviews() {
  const { t, lang } = useI18n();
  const profile = useQuery(api.doctors.myProfile);
  const reviews = useQuery(api.reviews.listMine);

  if (profile === undefined || reviews === undefined) {
    return <Skeleton className="h-96 rounded-3xl" />;
  }

  const rating = profile?.doctor.rating ?? 0;
  const ratingCount = profile?.doctor.ratingCount ?? 0;

  return (
    <div>
      <h1 className="text-2xl font-black">{t("doctorApp.reviews")}</h1>

      <Card className="mt-5 flex items-center gap-5 rounded-3xl border-border/70 p-6 shadow-soft">
        <div className="text-center">
          <p className="text-5xl font-black text-primary">{rating.toFixed(1)}</p>
          <RatingStars rating={rating} className="mt-2" />
          <p className="mt-1 text-xs font-semibold text-muted-foreground">
            {ratingCount} {t("doctor.reviews")}
          </p>
        </div>
        <div className="h-20 w-px bg-border" />
        <div className="space-y-1.5 text-sm">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = reviews.filter((r) => Math.round(r.rating) === star).length;
            const pct = ratingCount > 0 ? Math.round((count / Math.max(reviews.length, 1)) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2">
                <span className="flex w-8 items-center gap-0.5 text-xs font-bold">
                  {star} <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                </span>
                <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-8 text-xs text-muted-foreground">{count}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {reviews.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
          <Star className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-bold text-muted-foreground">{t("doctorApp.empty")}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {reviews.map((r) => (
            <Card key={r._id} className="rounded-2xl border-border/70 p-4 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-black">{r.patientName}</p>
                {r.status === "hidden" && (
                  <Badge variant="outline" className="rounded-full text-[10px] text-muted-foreground">
                    {t("admin.hide")}
                  </Badge>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <RatingStars rating={r.rating} size={13} />
                <span className="text-[11px] text-muted-foreground">{relativeTime(r.createdAt, lang)}</span>
              </div>
              {r.comment && <p className="mt-2 text-sm leading-6 text-muted-foreground">{r.comment}</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
