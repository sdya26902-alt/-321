import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, Loader2, Stethoscope } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export function DoctorRegister() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const specialties = useQuery(api.lookup.specialties);
  const areas = useQuery(api.lookup.allAreas);
  const register = useMutation(api.doctors.register);

  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [specialtyId, setSpecialtyId] = useState("");
  const [yearsExperience, setYearsExperience] = useState("5");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [bio, setBio] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [clinicPhone, setClinicPhone] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");
  const [fee, setFee] = useState("15000");
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("14:00");
  const [duration, setDuration] = useState("20");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const toggleDay = (d: number) =>
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const submit = async () => {
    if (!specialtyId || fullName.trim().length < 3 || clinicName.trim().length < 2 || days.length === 0) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSending(true);
    try {
      await register({
        fullName,
        gender,
        specialtyId: specialtyId as Id<"specialties">,
        yearsExperience: Number(yearsExperience) || undefined,
        registrationNumber: registrationNumber || undefined,
        bio: bio || undefined,
        clinicName,
        clinicPhone: clinicPhone || undefined,
        address: address || undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
        consultationFee: Number(fee) || 0,
        workingDays: days,
        workStart: start,
        workEnd: end,
        slotDurationMinutes: Number(duration) || 20,
        maxPerSlot: 1,
        maxPerDay: 0,
      });
      setSent(true);
    } catch (err) {
      const code = errorCode(err);
      toast.error(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <CheckCircle2 className="h-16 w-16 text-emerald-600" />
        <h1 className="mt-4 text-2xl font-black">{t("doctorApp.register.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("doctorApp.register.sent")}</p>
        <p className="mt-1 text-sm font-bold text-primary">{t("doctorApp.register.verifyPrompt")}</p>
        <Button className="mt-6 w-full rounded-full" size="lg" onClick={() => navigate("/doctor/verification")}>
          {t("doctorApp.verification")}
        </Button>
        <Button variant="ghost" className="mt-2 rounded-full text-sm" onClick={() => navigate("/doctor")}>
          {t("doctorApp.dashboard")}
        </Button>
      </div>
    );
  }

  const inputCls = "rounded-xl";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Stethoscope className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-black">{t("doctorApp.register.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("doctorApp.register.sub")}</p>
        </div>
      </div>

      <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
        <p className="mb-4 text-sm font-black">{t("profile.title")}</p>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.fullName")} *</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} placeholder={lang === "ar" ? "د. ..." : "Dr. ..."} />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.gender")} *</Label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "male" | "female")}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="male">{t("search.male")}</option>
                <option value="female">{t("search.female")}</option>
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("search.specialty")} *</Label>
              <select
                value={specialtyId}
                onChange={(e) => setSpecialtyId(e.target.value)}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">{t("search.allSpecialties")}</option>
                {specialties?.map((s) => (
                  <option key={s._id} value={s._id}>
                    {lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.experience")}</Label>
              <Input type="number" min={0} value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} className={inputCls} />
            </label>
          </div>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.registration")}</Label>
            <Input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.about")}</Label>
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} className={inputCls} />
          </label>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <p className="mb-4 text-sm font-black">{t("doctor.clinicInfo")}</p>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.clinicName")} *</Label>
              <Input value={clinicName} onChange={(e) => setClinicName(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.phone")}</Label>
              <Input dir="ltr" className={`${inputCls} text-end`} value={clinicPhone} onChange={(e) => setClinicPhone(e.target.value)} placeholder="07XXXXXXXXX" />
            </label>
          </div>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.address")}</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.area")}</Label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">{t("search.allAreas")}</option>
                {areas?.map((a) => (
                  <option key={a._id} value={a._id}>
                    {lang === "ar" ? a.nameAr : lang === "ku" ? a.nameKu : a.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.consultationFee")} *</Label>
              <Input type="number" min={0} step={1000} value={fee} onChange={(e) => setFee(e.target.value)} className={inputCls} />
            </label>
          </div>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <p className="mb-4 text-sm font-black">{t("doctorApp.availability.title")}</p>
        <div className="space-y-3">
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => toggleDay(d)}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                days.includes(d)
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-background text-muted-foreground"
              }`}
            >
              {t(`day.${["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][d]}`)}
              <span
                className={`h-5 w-5 rounded-full border-2 ${
                  days.includes(d) ? "border-primary bg-primary" : "border-border"
                }`}
              />
            </button>
          ))}
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctorApp.availability.start")}</Label>
              <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctorApp.availability.end")}</Label>
              <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctorApp.availability.duration")}</Label>
              <Input type="number" min={10} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} className={inputCls} />
            </label>
          </div>
        </div>
      </Card>

      <Button onClick={submit} className="mt-6 w-full rounded-full" size="lg" disabled={sending}>
        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : t("doctorApp.register.submit")}
      </Button>
    </div>
  );
}

export default DoctorRegister;
