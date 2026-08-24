import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InitialsAvatar, RatingStars } from "@/components/shared";
import { useI18n } from "@/lib/i18n";
import { formatPrice } from "@/lib/format";
import { CalendarCheck2, MapPin } from "lucide-react";
import { Link } from "react-router";

export type DoctorCardData = {
  doctorId: string;
  doctorName: string;
  gender: "male" | "female";
  photoUrl?: string;
  rating: number;
  ratingCount: number;
  isFeatured: boolean;
  specialty: { ar: string; en: string; ku: string };
  clinicName: string;
  address?: string;
  area?: { ar: string; en: string; ku: string } | null;
  fee: number;
  isVerified: boolean;
  availableOn?: boolean;
};

export function DoctorCard({ doctor }: { doctor: DoctorCardData }) {
  const { t, pick, lang } = useI18n();
  return (
    <Card className="shadow-soft group flex flex-col gap-4 overflow-hidden rounded-2xl border-border/70 p-5 transition-shadow hover:shadow-lift">
      <div className="flex items-start gap-3.5">
        <InitialsAvatar
          name={doctor.doctorName}
          photoUrl={doctor.photoUrl}
          className="h-14 w-14 rounded-2xl"
          textClassName="text-lg"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link
              to={`/doctors/${doctor.doctorId}`}
              className="truncate text-base font-bold text-foreground hover:text-primary"
            >
              {doctor.doctorName}
            </Link>
            {doctor.isVerified && (
              <Badge className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {t("doctor.verified")}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {t("doctor.gender." + doctor.gender)} {pick(doctor.specialty)}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <RatingStars rating={doctor.rating} size={13} />
            <span className="text-xs font-semibold text-foreground">
              {doctor.rating.toFixed(1)}
            </span>
            <span className="text-xs text-muted-foreground">
              ({doctor.ratingCount} {t("doctor.reviews")})
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        <p className="truncate">
          <span className="font-semibold text-foreground">{doctor.clinicName}</span>
        </p>
        {doctor.address && (
          <p className="flex items-center gap-1.5 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
            {doctor.address}
            {doctor.area ? ` — ${pick(doctor.area)}` : ""}
          </p>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-4">
        <div>
          <p className="text-lg font-extrabold text-primary">
            {formatPrice(doctor.fee, lang, t)}
          </p>
          <p className="text-[11px] text-muted-foreground">{t("doctor.consultationFee")}</p>
        </div>
        <Button asChild size="sm" className="rounded-full">
          <Link to={`/doctors/${doctor.doctorId}`}>
            <CalendarCheck2 className="h-4 w-4" />
            {t("doctor.bookNow")}
          </Link>
        </Button>
      </div>
    </Card>
  );
}
