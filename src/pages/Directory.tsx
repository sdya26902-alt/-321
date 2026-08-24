import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import {
  BadgeCheck,
  ChevronDown,
  FlaskConical,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  Search as SearchIcon,
  SearchX,
  SlidersHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

type Kind = "" | "pharmacy" | "laboratory";

const KINDS: { value: Kind; key: string }[] = [
  { value: "", key: "dir.all" },
  { value: "pharmacy", key: "dir.pharmacies" },
  { value: "laboratory", key: "dir.laboratories" },
];

function whatsappLink(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "").replace(/^0/, "");
  return `https://wa.me/964${digits}`;
}

export default function Directory() {
  const { t, lang, pick } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [kind, setKind] = useState<Kind>((searchParams.get("kind") as Kind) || "");
  const [governorateId, setGovernorateId] = useState(searchParams.get("governorateId") ?? "");
  const [areaId, setAreaId] = useState(searchParams.get("areaId") ?? "");
  const [query, setQuery] = useState(searchParams.get("query") ?? "");
  const [showFilters, setShowFilters] = useState(false);

  const governorates = useQuery(api.lookup.governorates, { includeInactive: false });
  const areas = useQuery(
    api.lookup.areasForGovernorate,
    governorateId ? { governorateId: governorateId as Id<"governorates"> } : "skip",
  );

  const results = useQuery(
    api.vendors.search,
    useMemo(
      () => ({
        kind: (kind as "pharmacy" | "laboratory") || undefined,
        governorateId: governorateId ? (governorateId as Id<"governorates">) : undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
        query: query.trim() || undefined,
      }),
      [kind, governorateId, areaId, query],
    ),
  );

  const syncParams = (patch: { kind?: Kind; governorateId?: string; areaId?: string; query?: string }) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    setSearchParams(params, { replace: true });
  };

  const onKindChange = (k: Kind) => {
    setKind(k);
    syncParams({ kind: k });
  };
  const onGovernorateChange = (g: string) => {
    setGovernorateId(g);
    setAreaId("");
    syncParams({ governorateId: g, areaId: "" });
  };
  const onAreaChange = (a: string) => {
    setAreaId(a);
    syncParams({ areaId: a });
  };
  const onQueryChange = (q: string) => {
    setQuery(q);
    syncParams({ query: q });
  };

  const selectClass =
    "w-full appearance-none rounded-xl border border-input bg-background py-2.5 ps-3 pe-8 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black">{t("dir.title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("dir.subtitle")}</p>
          </div>
          {/* Kind pills */}
          <div className="flex gap-1.5 rounded-full border border-border/70 bg-card p-1 shadow-soft">
            {KINDS.map((k) => (
              <button
                key={k.value}
                onClick={() => onKindChange(k.value)}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-bold transition-colors",
                  kind === k.value
                    ? "bg-primary text-primary-foreground shadow"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(k.key)}
              </button>
            ))}
          </div>
        </div>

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
                    {t("dir.nameQuery")}
                  </span>
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(e) => onQueryChange(e.target.value)}
                      placeholder={t("dir.nameQuery")}
                      className="rounded-xl ps-9"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted-foreground">
                    {t("search.governorate")}
                  </span>
                  <div className="relative">
                    <select
                      value={governorateId}
                      onChange={(e) => onGovernorateChange(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">{t("search.allGovernorates")}</option>
                      {(governorates ?? []).map((g) => (
                        <option key={g._id} value={g._id}>
                          {lang === "ar" ? g.nameAr : lang === "ku" ? g.nameKu : g.nameEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted-foreground">
                    {t("search.area")}
                  </span>
                  <div className="relative">
                    <select
                      value={areaId}
                      onChange={(e) => onAreaChange(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">{t("search.allAreas")}</option>
                      {(areas ?? []).map((a) => (
                        <option key={a._id} value={a._id}>
                          {lang === "ar" ? a.nameAr : lang === "ku" ? a.nameKu : a.nameEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  </div>
                </label>
              </div>
            </Card>
          </aside>

          {/* Results */}
          <section>
            <p className="mb-3 text-sm font-bold text-muted-foreground">
              {t("dir.results")}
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
                <p className="text-base font-black">{t("dir.noResults")}</p>
                <p className="text-sm text-muted-foreground">{t("dir.noResults.sub")}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((v) => {
                  const isPharmacy = v.kind === "pharmacy";
                  const wa = whatsappLink(v.whatsapp ?? v.phone);
                  return (
                    <Card
                      key={`${v.kind}-${v.id}`}
                      className="shadow-soft flex flex-col gap-4 rounded-2xl border-border/70 p-5 transition-shadow hover:shadow-lift"
                    >
                      <Link
                        to={`/directory/${v.kind}/${v.id}`}
                        className="group flex items-start gap-3.5"
                      >
                        <span
                          className={cn(
                            "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-105",
                            isPharmacy ? "bg-emerald-50 text-emerald-600" : "bg-sky-50 text-sky-600",
                          )}
                        >
                          {isPharmacy ? (
                            <Pill className="h-7 w-7" />
                          ) : (
                            <FlaskConical className="h-7 w-7" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-base font-bold text-foreground group-hover:text-primary">
                              {v.name}
                            </p>
                            {v.isVerified && (
                              <Badge className="shrink-0 rounded-full border-emerald-200 bg-emerald-50 text-emerald-700">
                                <BadgeCheck className="h-3 w-3" />
                                {t("dir.verified")}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm font-semibold text-primary">
                            {t(isPharmacy ? "dir.pharmacy" : "dir.laboratory")}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                            <span className="truncate">
                              {[v.area ? pick(v.area) : "", v.governorate ? pick(v.governorate) : ""]
                                .filter(Boolean)
                                .join(" — ")}
                            </span>
                          </p>
                        </div>
                      </Link>

                      {v.address && (
                        <p className="text-sm leading-relaxed text-muted-foreground">{v.address}</p>
                      )}

                      <div className="mt-auto flex gap-2 border-t border-border/60 pt-4">
                        {v.phone && (
                          <Button asChild variant="outline" size="sm" className="flex-1 rounded-full">
                            <a href={`tel:${v.phone}`}>
                              <Phone className="h-4 w-4" />
                              {t("dir.call")}
                            </a>
                          </Button>
                        )}
                        {wa && (
                          <Button asChild size="sm" className="flex-1 rounded-full">
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircle className="h-4 w-4" />
                              {t("dir.whatsapp")}
                            </a>
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
