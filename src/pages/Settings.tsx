import { LogoMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { useI18n, type Lang } from "@/lib/i18n";
import { Check, Globe, HelpCircle, Info, LogOut, Bell } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { cn } from "@/lib/utils";

const LANGS: { value: Lang; label: string; native: string }[] = [
  { value: "ar", label: "العربية", native: "العربية" },
  { value: "en", label: "English", native: "English" },
  { value: "ku", label: "کوردی", native: "کوردی" },
];

export default function Settings() {
  const { t, lang, setLang } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [notificationsOn, setNotificationsOn] = useState(true);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("settings.title")}</h1>

      <Card className="mt-5 rounded-3xl border-border/70 p-5 shadow-soft">
        <p className="mb-3 flex items-center gap-2 text-sm font-black">
          <Globe className="h-4 w-4 text-primary" />
          {t("settings.language")}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {LANGS.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => setLang(l.value)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-sm font-bold transition-colors",
                lang === l.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground hover:border-primary/40",
              )}
            >
              {lang === l.value && <Check className="h-4 w-4" />}
              {l.native}
            </button>
          ))}
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bell className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-black">{t("settings.notifications")}</p>
              <p className="text-xs text-muted-foreground">{t("settings.notifications.sub")}</p>
            </div>
          </div>
          <Switch checked={notificationsOn} onCheckedChange={setNotificationsOn} />
        </div>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <Link to="/help" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <HelpCircle className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-black">{t("settings.help")}</p>
            <p className="text-xs text-muted-foreground">{t("settings.help.sub")}</p>
          </div>
        </Link>
      </Card>

      <Card className="mt-4 rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Info className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-black">{t("settings.about")}</p>
            <p className="text-xs text-muted-foreground">{t("settings.about.sub")}</p>
          </div>
          <LogoMark className="h-8 w-8" />
        </div>
      </Card>

      <Button variant="destructive" className="mt-4 w-full rounded-full" onClick={handleSignOut}>
        <LogOut className="h-4 w-4" />
        {t("settings.logout")}
      </Button>
    </div>
  );
}
