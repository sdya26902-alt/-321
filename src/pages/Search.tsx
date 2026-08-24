import { DoctorCard } from "@/components/DoctorCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import {
  CalendarDays,
  ChevronDown,
  Loader2,
  MapPin,
  Search as SearchIcon,
  SearchX,
  SlidersHorizontal,
  Star,
  Stethoscope,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";

export default function SearchPage() {
  const { t, lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [specialtyId, setSpecialtyId] = useState(searchParams.get("specialtyId") ?? "");
  const [governorateId, setGovernorateId] = useState(searchParams.get("governorateId") ?? "");
  const [areaId, setAreaId] = useState(searchParams.get("areaId") ?? "");
  const [gender, setGender] = useState(searchParams.get("gender") ?? "");
  const [rating, setRating] = useState(searchParams.get("rating") ?? "");
  const [maxFee, setMaxFee] = useState(searchParams.get("maxFee") ?? "");
  const [date, setDate] = useState(searchParams.get("date") ?? "");
  const [query, setQuery] = useState(searchParams.get("query") ?? "");
  const [showFilters, setShowFilters] = useState(false);

  const specialties = useQuery(api.lookup.specialties);
  const governorates = useQuery(api.lookup.governorates, { includeInactive: false });
  const areas = useQuery(
    api.lookup.areasForGovernorate,
    governorateId
      ? { governorateId: governorateId as Id<"governorates"> }
      : "skip",
  );

  const results = useQuery(
    api.doctors.search,
    useMemo(
      () => ({
        specialtyId: specialtyId ? (specialtyId as Id<"specialties">) : undefined,
        governorateId: governorateId ? (governorateId as Id<"governorates">) : undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
        gender: (gender as "male" | "female" | undefined) || undefined,
        minRating: rating ? Number(rating) : undefined,
        maxFee: maxFee ? Number(maxFee) : undefined,
        availableOn: date || undefined,
        query: query || undefined,
      }),
      [specialtyId, governorateId, areaId, gender, rating, maxFee, date, query],
    ),
  );

  const applyFilters = () => {
    const params = new URLSearchParams();
    if (specialtyId) params.set("specialtyId", specialtyId);
    if (governorateId) params.set("governorateId", governorateId);
    if (areaId) params.set("areaId", areaId);
    if (gender) params.set("gender", gender);
    if (rating) params.set("rating", rating);
    if (maxFee) params.set("maxFee", maxFee);
    if (date) params.set("date", date);
    if (query.trim()) params.set("query", query.trim());
    setSearchParams(params, { replace: true });
  };

  const clearFilters = () => {
    setSpecialtyId("");
    setGovernorateId("");
    setAreaId("");
    setGender("");
    setRating("");
    setMaxFee("");
    setDate("");
    setQuery("");
    setSearchParams({}, { replace: true });
  };

  const selectClass =
    "w-full appearance-none rounded-xl border border-input bg-background py-2.5 ps-3 pe-8 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  const filterOptions = [
    {
      label: t("search.specialty"),
      icon: Stethoscope,
      value: specialtyId,
      onChange: setSpecialtyId,
      options: [
        { value: "", label: t("search.allSpecialties") },
        ...(specialties ?? []).map((s) => ({
          value: s._id,
          label: lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn,
        })),
      ],
    },
    {
      label: t("search.governorate"),
      icon: MapPin,
      value: governorateId,
      onChange: setGovernorateId,
      options: [
        { value: "", label: t("search.allGovernorates") },
        ...(governorates ?? []).map((g) => ({
          value: g._id,
          label: lang === "ar" ? g.nameAr : lang === "ku" ? g.nameKu : g.nameEn,
        })),
      ],
    },
    {
      label: t("search.area"),
      icon: MapPin,
      value: areaId,
      onChange: setAreaId,
      options: [
        { value: "", label: t("search.allAreas") },
        ...(areas ?? []).map((a) => ({
          value: a._id,
          label: lang === "ar" ? a.nameAr : lang === "ku" ? a.nameKu : a.nameEn,
        })),
      ],
    },
    {
      label: t("search.gender"),
      icon: Stethoscope,
      value: gender,
      onChange: setGender,
      options: [
        { value: "", label: t("search.allGenders") },
        { value: "male", label: t("search.male") },
        { value: "female", label: t("search.female") },
      ],
    },
    {
      label: t("search.rating"),
      icon: Star,
      value: rating,
      onChange: setRating,
      options: [
        { value: "", label: t("search.anyRating") },
        { value: "4.5", label: "4.5+" },
        { value: "4", label: "4.0+" },
        { value: "3.5", label: "3.5+" },
      ],
    },
    {
      label: t("search.price"),
      icon: SearchIcon,
      value: maxFee,
      onChange: setMaxFee,
      options: [
        { value: "", label: t("search.priceAny") },
        { value: "15000", label: `≤ 15,000 ${t("common.currency")}` },
        { value: "25000", label: `≤ 25,000 ${t("common.currency")}` },
        { value: "35000", label: `≤ 35,000 ${t("common.currency")}` },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-black">{t("search.title")}</h1>

        {/* Mobile filter toggle */}
        <div className="mt-4 md:hidden">
          <Button
            variant="outline"
            className="w-full rounded-xl"
            onClick={() => setShowFilters((s) => !s)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {t("search.filters")}
          </Button>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-[300px_1fr]">
          {/* Filters */}
          <aside className={cn("space-y-4", showFilters ? "block" : "hidden md:block")}>
            <Card className="rounded-2xl border-border/70 p-4 shadow-soft">
              <p className="mb-3 text-sm font-black">{t("search.filters")}</p>
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted-foreground">
                    {t("search.nameQuery")}
                  </span>
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("search.nameQuery")}
                    className="rounded-xl"
                  />
                </label>

                {filterOptions.map((opt) => (
                  <label key={opt.label} className="block">
                    <span className="mb-1 block text-xs font-bold text-muted-foreground">
                      {opt.label}
                    </span>
                    <div className="relative">
                      <select
                        value={opt.value}
                        onChange={(e) => opt.onChange(e.target.value)}
                        className={selectClass}
                      >
                        {opt.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </label>
                ))}

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted-foreground">
                    {t("hero.search.date")}
                  </span>
                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="date"
                      min={new Date().toISOString().split("T")[0]}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="rounded-xl ps-9"
                    />
                  </div>
                </label>

                <div className="flex gap-2 pt-1">
                  <Button onClick={applyFilters} className="flex-1 rounded-xl">
                    {t("search.apply")}
                  </Button>
                  <Button variant="outline" onClick={clearFilters} className="rounded-xl">
                    {t("search.clear")}
                  </Button>
                </div>
              </div>
            </Card>
          </aside>

          {/* Results */}
          <section>
            <p className="mb-3 text-sm font-bold text-muted-foreground">
              {t("search.results")}
              {results !== undefined ? ` (${results.length})` : ""}
            </p>
            {results === undefined ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                {t("common.loading")}
              </div>
            ) : results.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                <SearchX className="h-10 w-10 text-muted-foreground/50" />
                <p className="text-base font-black">{t("search.noResults")}</p>
                <p className="text-sm text-muted-foreground">{t("search.noResults.sub")}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((d) => (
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
        </div>
      </div>
    </div>
  );
}
