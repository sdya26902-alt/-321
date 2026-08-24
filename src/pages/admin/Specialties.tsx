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
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface Editing {
  id?: string;
  nameAr: string;
  nameEn: string;
  nameKu: string;
  icon: string;
}

const EMPTY: Editing = { nameAr: "", nameEn: "", nameKu: "", icon: "" };

export default function AdminSpecialties() {
  const { t, lang } = useI18n();
  const list = useQuery(api.lookup.specialties);
  const createSpecialty = useMutation(api.admin.createSpecialty);
  const updateSpecialty = useMutation(api.admin.updateSpecialty);
  const deleteSpecialty = useMutation(api.admin.deleteSpecialty);

  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!editing || editing.nameAr.trim().length < 2) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSaving(true);
    try {
      if (editing.id) {
        await updateSpecialty({
          id: editing.id as Id<"specialties">,
          nameAr: editing.nameAr,
          nameEn: editing.nameEn,
          nameKu: editing.nameKu,
          icon: editing.icon || undefined,
        });
      } else {
        await createSpecialty({
          nameAr: editing.nameAr,
          nameEn: editing.nameEn,
          nameKu: editing.nameKu,
          icon: editing.icon || undefined,
        });
      }
      setEditing(null);
      toast.success(t("profile.saved"));
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("specialty_in_use") ? t("error.specialty_in_use") : t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t("admin.delete.confirm"))) return;
    try {
      await deleteSpecialty({ id: id as Id<"specialties"> });
      toast.success(t("admin.delete"));
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("specialty_in_use") ? t("error.specialty_in_use") : t("common.error"));
    }
  };

  const nameOf = (s: { nameAr: string; nameEn: string; nameKu: string }) =>
    lang === "ar" ? s.nameAr : lang === "ku" ? s.nameKu : s.nameEn;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">{t("admin.specialties")}</h1>
        <Button className="rounded-full" onClick={() => setEditing({ ...EMPTY })}>
          <Plus className="h-4 w-4" />
          {t("admin.add")}
        </Button>
      </div>

      {editing && (
        <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
          <p className="mb-4 text-sm font-black">
            {editing.id ? t("admin.edit") : t("admin.add")} — {t("admin.specialties")}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("admin.nameAr")}</Label>
              <Input value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} className="rounded-xl" />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("admin.nameEn")}</Label>
              <Input value={editing.nameEn} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} className="rounded-xl" />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("admin.nameKu")}</Label>
              <Input value={editing.nameKu} onChange={(e) => setEditing({ ...editing, nameKu: e.target.value })} className="rounded-xl" />
            </label>
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("admin.icon")}</Label>
              <Input value={editing.icon} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} className="rounded-xl" placeholder="Stethoscope" />
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setEditing(null)}>
              {t("common.cancel")}
            </Button>
            <Button className="rounded-full" onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("common.save")}
            </Button>
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list === undefined ? (
          <Skeleton className="h-24 rounded-3xl" />
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card py-16 text-center text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
            {t("admin.empty")}
          </p>
        ) : (
          list.map((s) => (
            <Card key={s._id} className="flex items-center justify-between gap-3 rounded-3xl border-border/70 p-4 shadow-soft">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <span className="text-lg font-black">{s.icon ? s.icon.slice(0, 1) : "✚"}</span>
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">{nameOf(s)}</p>
                  <p className="truncate text-xs text-muted-foreground" dir="ltr">
                    {s.nameEn}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Badge variant="outline" className="rounded-full text-[10px]">
                  {s.sortOrder + 1}
                </Badge>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing({ id: s._id, nameAr: s.nameAr, nameEn: s.nameEn, nameKu: s.nameKu, icon: s.icon ?? "" })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => remove(s._id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
