import { Logo, LogoMark } from "@/components/brand";
import { DoctorCard } from "@/components/DoctorCard";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  Baby,
  BadgeCheck,
  BellRing,
  Bone,
  Brain,
  BrainCircuit,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  Clock3,
  Ear,
  Eye,
  Heart,
  HeartHandshake,
  HeartPulse,
  MapPin,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Timer,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

const fallbackIcons = [
  Stethoscope,
  HeartPulse,
  Baby,
  Heart,
  Bone,
  Sparkles,
  Eye,
  Ear,
  Smile,
  Activity,
  Brain,
  BrainCircuit,
];

const HOW_STEPS = [
  { icon: Search, titleKey: "section.how.step1.title", bodyKey: "section.how.step1.body" },
  { icon: Clock3, titleKey: "section.how.step2.title", bodyKey: "section.how.step2.body" },
  { icon: CalendarCheck2, titleKey: "section.how.step3.title", bodyKey: "section.how.step3.body" },
];

const WHY = [
  { icon: CalendarDays, titleKey: "section.why.1.title", bodyKey: "section.why.1.body" },
  { icon: ShieldCheck, titleKey: "section.why.2.title", bodyKey: "section.why.2.body" },
  { icon: BellRing, titleKey: "section.why.3.title", bodyKey: "section.why.3.body" },
  { icon: Timer, titleKey: "section.why.4.title", bodyKey: "section.why.4.body" },
];

export default function Landing() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const specialties = useQuery(api.lookup.specialties);
  const featured = useQuery(api.doctors.featured, { limit: 6 });
  const governorates = useQuery(api.lookup.governorates, { includeInactive: false });
  const areas = useQuery(api.lookup.allAreas);

  const [specialtyId, setSpecialtyId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [date, setDate] = useState("");

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (specialtyId) params.set("specialtyId", specialtyId);
    if (areaId) params.set("areaId", areaId);
    if (date) params.set("date", date);
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" aria-label={t("brand.name")}>
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {[
              { to: "/", key: "nav.home" },
              { to: "/search", key: "nav.doctors" },
              { to: "/search#clinics", key: "nav.clinics" },
              { to: "/appointments", key: "nav.myAppointments" },
            ].map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {t(l.key)}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/auth">{t("nav.signIn")}</Link>
            </Button>
            <Button asChild size="sm" className="hidden rounded-full sm:inline-flex">
              <Link to="/auth">
                <UserPlus className="h-4 w-4" />
                {t("nav.signUp")}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 start-1/4 h-72 w-72 rounded-full bg-primary/5 blur-3xl" />
          <div className="absolute top-40 -end-20 h-80 w-80 rounded-full bg-accent/15 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 md:grid-cols-[1.1fr_0.9fr] md:items-center md:pb-20 md:pt-20">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-4 py-1.5 text-xs font-bold text-primary">
                <span className="h-2 w-2 rounded-full bg-accent" />
                {t("hero.badge")}
              </span>
              <h1 className="mt-5 text-4xl font-black leading-[1.25] text-foreground sm:text-5xl">
                {t("hero.title")}
                <span className="mt-1 block font-brand text-3xl font-bold text-primary sm:text-4xl">
                  {t("brand.slogan")}
                </span>
              </h1>
              <p className="mt-4 max-w-lg text-base leading-7 text-muted-foreground">
                {t("hero.subtitle")}
              </p>
            </motion.div>

            {/* Hero search */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-8 rounded-3xl border border-border/70 bg-card p-4 shadow-lift"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1.5 block px-1 text-xs font-bold text-muted-foreground">
                    {t("hero.search.specialty")}
                  </span>
                  <div className="relative">
                    <Stethoscope className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <select
                      value={specialtyId}
                      onChange={(e) => setSpecialtyId(e.target.value)}
                      className="w-full appearance-none rounded-xl border border-input bg-background py-2.5 ps-9 pe-8 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">{t("search.allSpecialties")}</option>
                      {specialties?.map((s) => (
                        <option key={s._id} value={s._id}>
                          {lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block px-1 text-xs font-bold text-muted-foreground">
                    {t("hero.search.area")}
                  </span>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <select
                      value={areaId}
                      onChange={(e) => setAreaId(e.target.value)}
                      className="w-full appearance-none rounded-xl border border-input bg-background py-2.5 ps-9 pe-8 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">{t("search.allAreas")}</option>
                      {areas?.map((a) => (
                        <option key={a._id} value={a._id}>
                          {lang === "ar" ? a.nameAr : lang === "ku" ? a.nameKu : a.nameEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block px-1 text-xs font-bold text-muted-foreground">
                    {t("hero.search.date")}
                  </span>
                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="date"
                      min={todayStr()}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-input bg-background py-2.5 ps-9 pe-3 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </label>
              </div>
              <Button onClick={handleSearch} size="lg" className="mt-4 w-full rounded-xl">
                <Search className="h-4 w-4" />
                {t("hero.search.cta")}
              </Button>
              {governorates && governorates.length > 0 && (
                <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {governorates[0].nameAr} · {t("brand.tagline")}
                </p>
              )}
            </motion.div>
          </div>

          {/* Hero visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="relative hidden md:block"
          >
            <div className="relative mx-auto max-w-sm rounded-[2rem] border border-border/70 bg-card p-6 shadow-lift">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-bold">{lang === "ar" ? "د. عمر النعيمي" : lang === "ku" ? "د. عومەر" : "Dr. Omar"}</p>
                  <p className="text-xs text-muted-foreground">{t("doctor.gender.male")} · {t("doctor.consultationFee")} · 15,000 {t("common.currency")}</p>
                </div>
              </div>
              <div className="mt-5 rounded-2xl bg-secondary/60 p-4">
                <p className="mb-3 flex items-center gap-2 text-xs font-bold text-primary">
                  <CalendarCheck2 className="h-4 w-4" />
                  {t("doctor.availableSlots")}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {["09:00", "09:20", "09:40", "10:00", "10:20", "10:40"].map((time, i) => (
                    <div
                      key={time}
                      className={cn(
                        "rounded-lg py-2 text-center text-xs font-bold",
                        i === 2
                          ? "bg-accent text-accent-foreground"
                          : i === 4
                            ? "bg-muted-foreground/20 text-muted-foreground line-through"
                            : "bg-card text-foreground",
                      )}
                    >
                      {time}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5 text-primary" />
                  <p className="text-xs font-bold text-primary">{t("doctor.verified")}</p>
                </div>
                <p className="text-xs font-semibold text-muted-foreground">
                  ★ 4.8 · 47 {t("doctor.reviews")}
                </p>
              </div>
            </div>
            <div className="absolute -start-6 -top-6 rounded-2xl bg-primary px-4 py-3 text-primary-foreground shadow-lift">
              <div className="flex items-center gap-2">
                <HeartHandshake className="h-5 w-5 text-accent" />
                <div>
                  <p className="text-lg font-black leading-none">{t("booking.success.title")}</p>
                  <p className="mt-0.5 text-[10px] text-primary-foreground/80">MW-7F3K2A</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-y border-border/60 bg-card/60">
        <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-x-reverse divide-border/60 px-4 py-6 text-center rtl:divide-x-reverse">
          {[
            { value: specialties?.length ?? 12, label: t("hero.stat.doctors"), suffix: "" },
            { value: 8, label: t("hero.stat.clinics"), suffix: "" },
            { value: 1200, label: t("hero.stat.appointments"), suffix: "+" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="text-2xl font-black text-primary">
                {formatNumber(stat.value, lang)}
                <span className="text-accent">{stat.suffix}</span>
              </p>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Specialties */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-black">{t("section.specialties")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("section.specialties.sub")}</p>
          </div>
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link to="/search">
              {t("common.all")} <ArrowLeft className="h-4 w-4 rtl-flip" />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {specialties?.map((s, i) => {
            const Icon = s.icon
              ? fallbackIcons[i % fallbackIcons.length]
              : fallbackIcons[i % fallbackIcons.length];
            return (
              <Link
                key={s._id}
                to={`/search?specialtyId=${s._id}`}
                className="group flex flex-col items-center gap-3 rounded-2xl border border-border/70 bg-card p-5 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/8 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="text-xs font-bold leading-5">
                  {lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured doctors */}
      <section className="bg-card/50 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-black">{t("section.featuredDoctors")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("section.featuredDoctors.sub")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured?.map((d) => (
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
                }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-black">{t("section.howItWorks")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("section.howItWorks.sub")}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {HOW_STEPS.map((step, i) => (
            <div
              key={step.titleKey}
              className="relative rounded-3xl border border-border/70 bg-card p-6 shadow-soft"
            >
              <span className="absolute -top-3 start-6 flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-black text-accent-foreground">
                {i + 1}
              </span>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <step.icon className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-black">{t(step.titleKey)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(step.bodyKey)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why Maw3idi */}
      <section className="bg-primary py-16 text-primary-foreground">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-black">{t("section.why")}</h2>
            <p className="mt-1 text-sm text-primary-foreground/70">{t("section.why.sub")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WHY.map((item) => (
              <div key={item.titleKey} className="rounded-3xl bg-primary-foreground/5 p-6 ring-1 ring-white/10">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-black">{t(item.titleKey)}</h3>
                <p className="mt-2 text-sm leading-6 text-primary-foreground/75">{t(item.bodyKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Doctor portal CTA */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl border border-border/70 bg-card p-8 shadow-soft md:flex-row">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent-foreground">
              <LogoMark className="h-9 w-9" />
            </div>
            <div>
              <h3 className="text-lg font-black">{t("section.doctorPortal.title")}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t("section.doctorPortal.sub")}</p>
            </div>
          </div>
          <Button asChild size="lg" variant="outline" className="rounded-full">
            <Link to="/doctor/auth">{t("section.doctorPortal.cta")}</Link>
          </Button>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-primary px-8 py-14 text-center text-primary-foreground">
          <div className="pointer-events-none absolute -top-16 start-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
          <h2 className="relative text-3xl font-black">{t("section.cta.title")}</h2>
          <p className="relative mt-2 text-primary-foreground/80">{t("section.cta.sub")}</p>
          <Button
            asChild
            size="lg"
            className="relative mt-7 rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
          >
            <Link to="/auth">
              <UserPlus className="h-4 w-4" />
              {t("section.cta.button")}
            </Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-card/60">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              {t("brand.slogan")} — {t("brand.tagline")}.
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-black">{t("nav.doctors")}</p>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link to="/search" className="hover:text-primary">{t("section.specialties")}</Link></li>
              <li><Link to="/search" className="hover:text-primary">{t("section.featuredDoctors")}</Link></li>
              <li><Link to="/auth" className="hover:text-primary">{t("nav.signUp")}</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-black">{t("settings.help")}</p>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link to="/help" className="hover:text-primary">{t("settings.help.sub")}</Link></li>
              <li><Link to="/doctor/auth" className="hover:text-primary">{t("section.doctorPortal.title")}</Link></li>
              <li><Link to="/admin/auth" className="hover:text-primary">{t("nav.adminPortal")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border/60 py-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {t("brand.name")} — {t("brand.slogan")}
        </div>
      </footer>
    </div>
  );
}
