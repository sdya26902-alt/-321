import { DoctorCard } from "@/components/DoctorCard";
import { StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useQuery } from "convex/react";
import {
  Activity,
  Baby,
  Bone,
  Brain,
  BrainCircuit,
  CalendarDays,
  ChevronRight,
  Clock,
  Ear,
  Eye,
  Heart,
  HeartPulse,
  Loader2,
  MapPin,
  Search as SearchIcon,
  Smile,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";

const SPECIALTY_ICONS: Record<string, LucideIcon> = {
  Stethoscope,
  Baby,
  HeartPulse,
  Heart,
  Bone,
  Sparkles,
  Eye,
  Ear,
  Smile,
  Activity,
  Brain,
  BrainCircuit,
};

export default function Home() {
  const { t, lang, pick } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const myProfile = useQuery(api.profiles.myProfile);
  const specialties = useQuery(api.lookup.specialties);
  const upcoming = useQuery(api.appointments.listMine, { scope: "upcoming" });
  const featured = useQuery(api.doctors.featured, { limit: 6 });
  const nearby = useQuery(
    api.doctors.search,
    myProfile?.patient?.areaId
      ? { areaId: myProfile.patient.areaId as Id<"areas"> }
      : "skip",
  );

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/search?query=${encodeURIComponent(q)}` : "/search");
  };

  const firstName = (user?.fullName ?? user?.name ?? "").split(" ")[0];

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div>
        <h1 className="text-2xl font-black">
          {t("home.greeting", { name: firstName || "👋" })}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("home.greeting.sub")}</p>
      </div>

      {/* Search */}
      <form onSubmit={onSearch} className="relative">
        <SearchIcon className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("home.search.placeholder")}
          className="w-full rounded-2xl border border-border/70 bg-card py-3.5 ps-12 pe-12 text-sm font-semibold shadow-soft outline-none transition-shadow placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <Button
          type="submit"
          size="icon"
          className="absolute end-2 top-1/2 h-9 w-9 -translate-y-1/2 rounded-xl"
          aria-label={t("common.search")}
        >
          <ChevronRight className="h-4 w-4 rtl-flip" />
        </Button>
      </form>

      {/* Upcoming appointments */}
      {upcoming !== undefined && upcoming.length > 0 && (
        <section>
          <SectionHeader title={t("home.upcoming")} to="/appointments" />
          <div className="mt-3 space-y-3">
            {upcoming.slice(0, 2).map((a) => (
              <Link key={a._id} to={`/appointments/${a._id}`}>
                <Card className="shadow-soft flex items-center gap-4 rounded-2xl border-border/70 p-4 transition-shadow hover:shadow-lift">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-black">{a.doctorName}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock className="h-3.5 w-3.5 text-primary/70" />
                      <b className="text-foreground">{formatDate(a.date, lang)}</b>
                      <span>· {formatTime(a.startTime, lang, t)}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {a.clinicName} — {formatPrice(a.fee, lang, t)}
                    </p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Specialties */}
      <section>
        <SectionHeader title={t("section.specialties")} to="/search" />
        {specialties === undefined ? (
          <div className="mt-3 flex gap-2 overflow-hidden">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-24 shrink-0 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="scrollbar-none -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1">
            {specialties.slice(0, 12).map((s) => {
              const Icon = SPECIALTY_ICONS[s.icon ?? ""] ?? Stethoscope;
              return (
                <Link
                  key={s._id}
                  to={`/search?specialtyId=${s._id}`}
                  className="flex min-w-[104px] shrink-0 flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card px-4 py-3.5 transition-all hover:border-primary/40 hover:bg-secondary hover:shadow-soft"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="w-full truncate text-center text-xs font-bold">
                    {pick({ ar: s.nameAr, en: s.nameEn, ku: s.nameKu })}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Nearby doctors */}
      {myProfile?.patient?.areaId && nearby !== undefined && nearby.length > 0 && (
        <section>
          <SectionHeader title={t("home.nearby")} to="/search" />
          <p className="mt-0.5 text-xs text-muted-foreground">{t("home.nearby.sub")}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {nearby.slice(0, 3).map((d) => (
              <DoctorCard
                key={d.doctorId}
                doctor={{
                  doctorId: d.doctorId,
                  doctorName: d.doctorName,
                  gender: d.gender,
                  photoUrl: d.photoUrl,
                  rating: d.rating,
                  ratingCount: d.ratingCount,
                  isFeatured: d.isFeatured,
                  specialty: d.specialty,
                  clinicName: d.clinicName,
                  address: d.address,
                  area: d.area,
                  fee: d.fee,
                  isVerified: d.isVerified,
                  availableOn: d.availableOn,
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Featured doctors */}
      <section>
        <SectionHeader title={t("section.featuredDoctors")} to="/search" />
        <p className="mt-0.5 text-xs text-muted-foreground">{t("section.featuredDoctors.sub")}</p>
        {featured === undefined ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-56 rounded-2xl" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
            <MapPin className="h-8 w-8 text-muted-foreground/50" />
            <p className="text-sm font-bold text-muted-foreground">{t("admin.empty")}</p>
          </div>
        ) : (
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {featured.map((d) => (
              <DoctorCard
                key={d.doctorId}
                doctor={{
                  doctorId: d.doctorId,
                  doctorName: d.doctorName,
                  gender: d.gender,
                  photoUrl: d.photoUrl,
                  rating: d.rating,
                  ratingCount: d.ratingCount,
                  isFeatured: d.isFeatured,
                  specialty: d.specialty,
                  clinicName: d.clinicName,
                  address: d.address,
                  area: d.area,
                  fee: d.fee,
                  isVerified: d.isVerified,
                  availableOn: d.availableOn,
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Loading fallback while profile resolves */}
      {myProfile === undefined && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("common.loading")}
        </div>
      )}
    </div>
  );
}

function SectionHeader({ title, to }: { title: string; to: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Stethoscope className="h-5 w-5 text-primary" />
        {title}
      </h2>
      <Button asChild variant="ghost" size="sm" className="rounded-full text-xs">
        <Link to={to}>
          {t("home.viewAll")}
          <ChevronRight className="h-3.5 w-3.5 rtl-flip" />
        </Link>
      </Button>
    </div>
  );
}
