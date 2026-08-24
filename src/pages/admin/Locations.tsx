import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { useMutation, useQuery } from "convex/react";
import { Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function AdminLocations() {
  const { t, lang } = useI18n();
  const governorates = useQuery(api.lookup.governorates, { includeInactive: true });
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const areasFor = useQuery(api.lookup.areasForGovernorate, {
    governorateId: selectedId ? (selectedId as Id<"governorates">) : undefined,
  });
  const createGovernorate = useMutation(api.admin.createGovernorate);
  const toggleGovernorate = useMutation(api.admin.toggleGovernorate);
  const createArea = useMutation(api.admin.createArea);
  const deleteArea = useMutation(api.admin.deleteArea);

  const [govForm, setGovForm] = useState({ nameAr: "", nameEn: "", nameKu: "" });
  const [areaForm, setAreaForm] = useState({ nameAr: "", nameEn: "", nameKu: "" });
  const [saving, setSaving] = useState(false);

  const selectedGov =
    governorates?.find((g) => g._id === selectedId) ?? governorates?.[0];

  const nameOf = (n: { nameAr: string; nameEn: string; nameKu: string }) =>
    lang === "ar" ? n.nameAr : lang === "ku" ? n.nameKu : n.nameEn;

  const addGov = async () => {
    if (govForm.nameAr.trim().length < 2) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSaving(true);
    try {
      await createGovernorate(govForm);
      setGovForm({ nameAr: "", nameEn: "", nameKu: "" });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const toggleGov = async (id: string) => {
    try {
      await toggleGovernorate({ id: id as Id<"governorates"> });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const addArea = async (governorateId: string) => {
    if (areaForm.nameAr.trim().length < 2) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSaving(true);
    try {
      await createArea({ governorateId: governorateId as Id<"governorates">, ...areaForm });
      setAreaForm({ nameAr: "", nameEn: "", nameKu: "" });
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const removeArea = async (id: string) => {
    if (!window.confirm(t("admin.delete.confirm"))) return;
    try {
      await deleteArea({ id: id as Id<"areas"> });
      toast.success(t("admin.delete"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  if (governorates === undefined) return <Skeleton className="h-96 rounded-3xl" />;

  return (
    <div>
      <h1 className="text-2xl font-black">{t("admin.locations")}</h1>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Governorates */}
        <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
          <p className="mb-4 text-sm font-black">{t("admin.governorate")}</p>
          <div className="space-y-3">
            {governorates.map((g) => (
              <div key={g._id} className="flex items-center justify-between gap-2 rounded-2xl border border-border/70 px-4 py-3">
                <div>
                  <p className="text-sm font-black">{nameOf(g)}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">
                    {g.nameEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleGov(g._id)}
                  className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold transition-colors hover:bg-secondary"
                >
                  <Badge variant="outline" className={g.isActive ? "rounded-full border-emerald-200 bg-emerald-50 text-emerald-700" : "rounded-full border-rose-200 bg-rose-50 text-rose-700"}>
                    {g.isActive ? t("admin.active") : t("admin.suspended")}
                  </Badge>
                </button>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-3">
            <label className="block">
              <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameAr")}</Label>
              <Input value={govForm.nameAr} onChange={(e) => setGovForm({ ...govForm, nameAr: e.target.value })} className="h-9 rounded-lg" />
            </label>
            <label className="block">
              <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameEn")}</Label>
              <Input value={govForm.nameEn} onChange={(e) => setGovForm({ ...govForm, nameEn: e.target.value })} className="h-9 rounded-lg" />
            </label>
            <label className="block">
              <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameKu")}</Label>
              <Input value={govForm.nameKu} onChange={(e) => setGovForm({ ...govForm, nameKu: e.target.value })} className="h-9 rounded-lg" />
            </label>
          </div>
          <Button className="mt-3 w-full rounded-full" onClick={addGov} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {t("admin.addGovernorate")}
          </Button>
        </Card>

        {/* Areas */}
        <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
          <p className="mb-4 text-sm font-black">{t("admin.area")}</p>
          {governorates.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
              {t("admin.empty")}
            </p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {governorates.map((g) => (
                  <button
                    key={g._id}
                    type="button"
                    onClick={() => setSelectedId(g._id)}
                    className={
                      selectedGov?._id === g._id
                        ? "rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                        : "rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-muted-foreground"
                    }
                  >
                    {nameOf(g)}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {(areasFor ?? []).map((a) => (
                  <div key={a._id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-4 py-2.5">
                    <p className="flex items-center gap-2 text-sm font-bold">
                      <MapPin className="h-4 w-4 text-primary" />
                      {nameOf(a)}
                    </p>
                    <button type="button" onClick={() => removeArea(a._id)} className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {(areasFor ?? []).length === 0 && (
                  <p className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">{t("admin.empty")}</p>
                )}
              </div>
              <div className="mt-4 grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-3">
                <label className="block">
                  <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameAr")}</Label>
                  <Input value={areaForm.nameAr} onChange={(e) => setAreaForm({ ...areaForm, nameAr: e.target.value })} className="h-9 rounded-lg" />
                </label>
                <label className="block">
                  <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameEn")}</Label>
                  <Input value={areaForm.nameEn} onChange={(e) => setAreaForm({ ...areaForm, nameEn: e.target.value })} className="h-9 rounded-lg" />
                </label>
                <label className="block">
                  <Label className="mb-1 text-[11px] font-bold text-muted-foreground">{t("admin.nameKu")}</Label>
                  <Input value={areaForm.nameKu} onChange={(e) => setAreaForm({ ...areaForm, nameKu: e.target.value })} className="h-9 rounded-lg" />
                </label>
              </div>
              <Button
                className="mt-3 w-full rounded-full"
                onClick={() => selectedGov && addArea(selectedGov._id)}
                disabled={saving || !selectedGov}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {t("admin.addArea")}
              </Button>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
