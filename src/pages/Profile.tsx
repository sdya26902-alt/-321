import { InitialsAvatar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { useMutation, useQuery } from "convex/react";
import { Loader2, Phone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function Profile() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const areas = useQuery(api.lookup.allAreas);
  const updateProfile = useMutation(api.profiles.updateProfile);

  const [fullName, setFullName] = useState(user?.fullName ?? user?.name ?? "");
  const [gender, setGender] = useState(user?.gender ?? "");
  const [dob, setDob] = useState(user?.dob ?? "");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName || undefined,
        gender: (gender as "male" | "female" | undefined) || undefined,
        dob: dob || undefined,
        emergencyPhone: emergencyPhone || undefined,
        address: address || undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
        notes: notes || undefined,
      });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("profile.title")}</h1>

      {/* Identity card */}
      <Card className="mt-5 flex items-center gap-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <InitialsAvatar name={user?.fullName ?? user?.name ?? "؟"} photoUrl={user?.image} className="h-16 w-16 rounded-2xl" textClassName="text-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-black">{user?.fullName ?? user?.name ?? "—"}</p>
          <p dir="ltr" className="mt-0.5 flex items-center gap-1.5 text-end text-sm font-semibold text-muted-foreground">
            <Phone className="h-3.5 w-3.5" />
            {formatPhone(user?.phone ?? "")}
          </p>
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="space-y-4">
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.fullName")}</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className="rounded-xl" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.gender")}</Label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">{t("search.allGenders")}</option>
                <option value="male">{t("search.male")}</option>
                <option value="female">{t("search.female")}</option>
              </select>
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.dob")}</Label>
              <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="rounded-xl" />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.emergencyPhone")}</Label>
              <Input
                dir="ltr"
                className="rounded-xl text-end"
                placeholder="07XXXXXXXXX"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
              />
            </label>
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
          </div>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.address")}</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-xl" />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="rounded-xl" />
          </label>
          <Button onClick={save} className="w-full rounded-full" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("profile.save")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
