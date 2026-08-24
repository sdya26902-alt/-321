import { Logo } from "@/components/brand";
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
import { CheckCircle2, FlaskConical, Loader2, Pill } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

function kindFromPath(pathname: string): "pharmacy" | "laboratory" {
  return pathname.startsWith("/laboratory") ? "laboratory" : "pharmacy";
}

export default function VendorRegister() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const kind = kindFromPath(pathname);

  const areas = useQuery(api.lookup.allAreas);
  const registerPharmacy = useMutation(api.vendors.registerPharmacy);
  const registerLaboratory = useMutation(api.vendors.registerLaboratory);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const isPharmacy = kind === "pharmacy";

  const submit = async () => {
    if (name.trim().length < 2) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSending(true);
    try {
      const args = {
        name: name.trim(),
        phone: phone.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        address: address.trim() || undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
      };
      if (isPharmacy) await registerPharmacy(args);
      else await registerLaboratory(args);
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
      <div className="flex min-h-screen flex-col bg-background">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" aria-label={t("brand.name")}>
            <Logo />
          </Link>
          <Button asChild variant="ghost" size="sm">
            <Link to={isPharmacy ? "/pharmacy" : "/laboratory"}>{t("vendor.dashboard")}</Link>
          </Button>
        </header>
        <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-10 text-center">
          <CheckCircle2 className="h-16 w-16 text-emerald-600" />
          <h1 className="mt-4 text-2xl font-black">{t("vendor.register.success")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("vendor.register.pendingNote")}</p>
          <Button className="mt-6 w-full rounded-full" size="lg" onClick={() => navigate(isPharmacy ? "/pharmacy" : "/laboratory")}>
            {t("vendor.dashboard")}
          </Button>
        </div>
      </div>
    );
  }

  const Icon = isPharmacy ? Pill : FlaskConical;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/" aria-label={t("brand.name")}>
          <Logo />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">{t("common.back")}</Link>
        </Button>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-black">{t(isPharmacy ? "vendor.register.title.pharmacy" : "vendor.register.title.laboratory")}</h1>
            <p className="text-sm text-muted-foreground">{t("vendor.register.sub")}</p>
          </div>
        </div>

        <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
          <div className="space-y-4">
            <label className="block">
              <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.name")} *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl" placeholder={lang === "ar" ? "اسم الصيدلية / المختبر" : "Name"} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.phone")}</Label>
                <Input dir="ltr" className="rounded-xl text-end" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XXXXXXXXX" />
              </label>
              <label className="block">
                <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.whatsapp")}</Label>
                <Input dir="ltr" className="rounded-xl text-end" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="07XXXXXXXXX" />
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
                <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.address")}</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-xl" />
              </label>
            </div>
            <p className="rounded-xl bg-secondary/60 px-3 py-2.5 text-xs font-semibold leading-5 text-muted-foreground">
              {t("vendor.register.reviewNote")}
            </p>
          </div>
        </Card>

        <Button onClick={submit} className="mt-6 w-full rounded-full" size="lg" disabled={sending}>
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : t("vendor.register.submit")}
        </Button>
      </main>
    </div>
  );
}
