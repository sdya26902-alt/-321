import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { useMutation, useQuery } from "convex/react";
import { Camera, Loader2, Save } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

export default function DoctorClinic() {
  const { t, lang } = useI18n();
  const profile = useQuery(api.doctors.myProfile);
  const areas = useQuery(api.lookup.allAreas);
  const updateClinic = useMutation(api.doctors.updateClinic);
  const updateProfile = useMutation(api.doctors.updateMyProfile);
  const getUploadUrl = useMutation(api.doctors.getUploadUrl);
  const setPhoto = useMutation(api.doctors.setPhoto);
  const fileInput = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");
  const [description, setDescription] = useState("");
  const [fee, setFee] = useState("");
  const [bio, setBio] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const hydrated = profile !== undefined && profile !== null && profile.clinic !== null;
  const formInitialized = useRef(false);
  if (hydrated && !formInitialized.current) {
    formInitialized.current = true;
    setName(profile.clinic!.name);
    setPhone(profile.clinic!.phone ?? "");
    setWhatsapp(profile.clinic!.whatsapp ?? "");
    setAddress(profile.clinic!.address ?? "");
    setAreaId(profile.clinic!.areaId ?? "");
    setDescription(profile.clinic!.description ?? "");
    setFee(String(profile.clinic!.consultationFee));
    setBio(profile.doctor.bio ?? "");
    setYearsExperience(String(profile.doctor.yearsExperience ?? ""));
  }

  if (profile === undefined || profile === null || profile.clinic === null) {
    return <Skeleton className="h-96 rounded-3xl" />;
  }

  const handlePhoto = async (file: File) => {
    setUploading(true);
    try {
      const url = await getUploadUrl();
      const response = await fetch(url, { method: "POST", body: file });
      if (!response.ok) throw new Error("upload failed");
      const { storageId } = (await response.json()) as { storageId: string };
      await setPhoto({ storageId: storageId as Id<"_storage"> });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateClinic({
        name: name || undefined,
        phone: phone || undefined,
        whatsapp: whatsapp || undefined,
        address: address || undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
        description: description || undefined,
        consultationFee: Number(fee) || undefined,
      });
      await updateProfile({
        bio: bio || undefined,
        yearsExperience: Number(yearsExperience) || undefined,
      });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-black">{t("doctorApp.clinic")}</h1>

      {/* Photo */}
      <Card className="mt-5 flex items-center gap-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="relative">
          <InitialsAvatar
            name={profile.doctor.fullName}
            photoUrl={profile.doctor.photoUrl}
            className="h-20 w-20 rounded-3xl"
            textClassName="text-2xl"
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="absolute -bottom-1.5 -end-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
            aria-label="upload"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handlePhoto(file);
              e.target.value = "";
            }}
          />
        </div>
        <div>
          <p className="text-lg font-black">{profile.doctor.fullName}</p>
          <p className="text-sm text-muted-foreground">{profile.clinic.name}</p>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <p className="mb-4 text-sm font-black">{t("doctor.clinicInfo")}</p>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.clinicName")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl" />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.phone")}</Label>
              <Input dir="ltr" className="rounded-xl text-end" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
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
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.consultationFee")}</Label>
              <Input type="number" min={0} step={1000} value={fee} onChange={(e) => setFee(e.target.value)} className="rounded-xl" />
            </label>
          </div>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.address")}</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-xl" />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.clinicInfo")} — {t("doctor.about")}</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="rounded-xl" />
          </label>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
        <p className="mb-4 text-sm font-black">{t("doctorApp.profile.edit")}</p>
        <div className="space-y-4">
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.about")}</Label>
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} className="rounded-xl" />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("doctor.experience")}</Label>
            <Input type="number" min={0} value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} className="rounded-xl" />
          </label>
        </div>
      </Card>

      <Button onClick={save} className="mt-6 w-full rounded-full" size="lg" disabled={saving}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {t("common.save")}
      </Button>
    </div>
  );
}
