import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { formatPrice } from "@/lib/format";
import { useQuery } from "convex/react";
import { AudioLines, BadgeCheck, MessageSquareText, Search as SearchIcon, SearchX, Star, Video } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";

const TYPE_ICON: Record<string, typeof Video> = {
  video: Video,
  audio: AudioLines,
  chat: MessageSquareText,
};

export default function ConsultationsSearch() {
  const { t, lang, pick } = useI18n();
  const [query, setQuery] = useState("");
  const [specialtyId, setSpecialtyId] = useState("");

  const specialties = useQuery(api.lookup.specialties);
  const doctors = useQuery(
    api.consultations.listDoctors,
    useMemo(
      () => ({
        query: query.trim() || undefined,
        specialtyId: specialtyId ? (specialtyId as Id<"specialties">) : undefined,
      }),
      [query, specialtyId],
    ),
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("consult.search.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("consult.search.sub")}</p>
        </div>
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/consultations">{t("consult.viewMine")}</Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("consult.search.placeholder")}
            className="rounded-xl ps-9"
          />
        </div>
        <select
          value={specialtyId}
          onChange={(e) => setSpecialtyId(e.target.value)}
          className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:w-56"
        >
          <option value="">{t("search.allSpecialties")}</option>
          {(specialties ?? []).map((s) => (
            <option key={s._id} value={s._id}>
              {lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5 space-y-3">
        {doctors === undefined ? (
          <>
            <Skeleton className="h-28 rounded-3xl" />
            <Skeleton className="h-28 rounded-3xl" />
          </>
        ) : doctors.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <SearchX className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">{t("consult.search.empty")}</p>
            <p className="text-sm text-muted-foreground">{t("consult.search.empty.sub")}</p>
          </div>
        ) : (
          doctors.map((d) => (
            <Card key={d.doctorId} className="rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex items-center gap-3">
                <InitialsAvatar name={d.fullName} photoUrl={d.photoUrl} className="h-14 w-14 rounded-2xl" textClassName="text-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black">{d.fullName}</p>
                    <span className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      <BadgeCheck className="h-3 w-3" />
                      {t("doctor.verified")}
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-current" />
                      {d.rating.toFixed(1)} ({d.ratingCount})
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {pick(d.specialty)} · {d.clinicName}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {d.types.map((ty) => {
                      const Icon = TYPE_ICON[ty] ?? Video;
                      return (
                        <span key={ty} className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">
                          <Icon className="h-3 w-3" />
                          {t(`consult.type.${ty}`)}
                        </span>
                      );
                    })}
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {d.durationMinutes} {t("common.minutes")}
                    </span>
                  </div>
                </div>
                <div className="text-end">
                  <p className="text-lg font-black text-primary">{formatPrice(d.fee, lang, t)}</p>
                  <Button asChild size="sm" className="mt-1 rounded-full">
                    <Link to={`/consultations/book?doctorId=${d.doctorId}`}>{t("consult.bookNow")}</Link>
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
