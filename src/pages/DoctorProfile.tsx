// Public doctor profile page (patient view) — loads profile + live slots for booking.
import { SlotPicker, type PickedSlot } from "@/components/SlotPicker";
import { InitialsAvatar, RatingStars } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime, weekdayLabel } from "@/lib/format";
import { useQuery } from "convex/react";
import {
  BadgeCheck,
  CalendarCheck2,
  Clock,
  Landmark,
  MapPin,
  Phone,
  Star,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

export default function DoctorProfile() {
  const { doctorId = "" } = useParams();
  const { t, lang, pick } = useI18n();
  const navigate = useNavigate();
  const profile = useQuery(api.doctors.getProfile, {
    doctorId: doctorId as Id<"doctors">,
  });
  const workingDays = useQuery(api.slots.effectiveWorkingDays, {
    clinicId: (profile?.clinic._id ?? "") as Id<"clinics">,
  });
  const reviews = useQuery(api.reviews.listForDoctor, {
    doctorId: doctorId as Id<"doctors">,
  });

  const [picked, setPicked] = useState<PickedSlot | null>(null);

  if (profile === undefined || profile === null) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <Skeleton className="h-40 rounded-3xl" />
            <Skeleton className="h-64 rounded-3xl" />
          </div>
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      </div>
    );
  }

  const clinic = profile.clinic;
  const specialty = profile.specialty ? pick(profile.specialty) : "";

  const handleBook = () => {
    if (!picked) return;
    const params = new URLSearchParams({
      clinicId: clinic._id,
      doctorId: profile.doctor._id,
      slotId: picked.slotId,
      date: picked.date,
      startTime: picked.startTime,
      endTime: picked.endTime,
    });
    navigate(`/book?${params.toString()}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/search" className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary">
        ← {t("search.title")}
      </Link>

      {/* Header card */}
      <Card className="overflow-hidden rounded-3xl border-border/70 shadow-soft">
        <div className="h-20 bg-gradient-to-l from-primary to-primary/70" />
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
          <InitialsAvatar
            name={profile.doctor.fullName}
            photoUrl={profile.doctor.photoUrl}
            className="-mt-10 h-24 w-24 rounded-3xl border-4 border-card shadow-lift"
            textClassName="text-2xl"
          />
          <div className="flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black">{profile.doctor.fullName}</h1>
              {clinic.isVerified && (
                <Badge className="rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {t("doctor.verified")}
                </Badge>
              )}
              {profile.doctor.isFeatured && (
                <Badge className="rounded-full border border-accent/40 bg-accent/15 text-accent-foreground">
                  {t("doctor.featured")}
                </Badge>
              )}
            </div>
            <p className="mt-1 font-semibold text-primary">
              {t("doctor.gender." + profile.doctor.gender)} {specialty}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <RatingStars rating={profile.doctor.rating} size={14} />
                <b className="text-foreground">{profile.doctor.rating.toFixed(1)}</b>
                ({profile.doctor.ratingCount} {t("doctor.reviews")})
              </span>
              {profile.doctor.yearsExperience ? (
                <span>
                  {profile.doctor.yearsExperience} {t("doctor.years")} {t("doctor.experience")}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Main: booking */}
        <div className="space-y-6">
          <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
            <h2 className="mb-1 flex items-center gap-2 text-lg font-black">
              <CalendarCheck2 className="h-5 w-5 text-primary" />
              {t("doctor.availableSlots")}
            </h2>
            <p className="mb-5 text-xs text-muted-foreground">{t("booking.cancelRule")}</p>
            <SlotPicker
              clinicId={clinic._id}
              workingWeekdays={workingDays ?? clinic.workingDays}
              onPick={setPicked}
              picked={picked}
            />
            {picked && (
              <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-secondary/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">
                      {formatDate(picked.date, lang)} · {formatTime(picked.startTime, lang, t)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {clinic.name} — {formatPrice(clinic.consultationFee, lang, t)}
                    </p>
                  </div>
                </div>
                <Button onClick={handleBook} className="rounded-full" size="lg">
                  {t("booking.confirm")}
                </Button>
              </div>
            )}
          </Card>

          {/* About */}
          {profile.doctor.bio && (
            <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
              <h2 className="mb-3 text-lg font-black">{t("doctor.about")}</h2>
              <p className="text-sm leading-7 text-muted-foreground">{profile.doctor.bio}</p>
            </Card>
          )}

          {/* Reviews */}
          <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-black">
              <Star className="h-5 w-5 text-amber-400" />
              {t("section.reviews.title")}
            </h2>
            {reviews === undefined ? (
              <Skeleton className="h-24 rounded-2xl" />
            ) : reviews.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("doctorApp.empty")}</p>
            ) : (
              <div className="space-y-4">
                {reviews.map((r) => (
                  <div key={r._id} className="rounded-2xl border border-border/60 bg-background p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold">{r.patientName}</p>
                      <RatingStars rating={r.rating} size={13} />
                    </div>
                    {r.comment && (
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{r.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Sidebar: clinic info */}
        <div className="space-y-4">
          <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
            <h2 className="mb-4 text-lg font-black">{t("doctor.clinicInfo")}</h2>
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-bold text-muted-foreground">{t("doctor.clinicName")}</p>
                <p className="mt-0.5 font-bold">{clinic.name}</p>
              </div>
              {clinic.address && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    {t("doctor.address")}
                  </p>
                  <p className="mt-0.5 leading-6">{clinic.address}</p>
                  {profile.area ? (
                    <p className="text-xs text-muted-foreground">
                      {pick(profile.area)}
                      {profile.governorate ? ` — ${pick(profile.governorate)}` : ""}
                    </p>
                  ) : null}
                </div>
              )}
              {clinic.phone && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    {t("doctor.phone")}
                  </p>
                  <p dir="ltr" className="mt-0.5 text-end font-bold">
                    {clinic.phone}
                  </p>
                </div>
              )}
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                  <Landmark className="h-3.5 w-3.5 text-primary" />
                  {t("doctor.workingHours")}
                </p>
                <p className="mt-0.5 font-bold">
                  {formatPrice(clinic.consultationFee, lang, t)}
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5">
                  {(workingDays ?? clinic.workingDays).map((day) => (
                    <span
                      key={day}
                      className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-secondary-foreground"
                    >
                      {weekdayLabel(day, lang, t)}
                    </span>
                  ))}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatTime(clinic.workStart, lang, t)} — {formatTime(clinic.workEnd, lang, t)}
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
