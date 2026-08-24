import { LogoMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { Link } from "react-router";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <LogoMark className="h-16 w-16" />
      <h1 className="mt-6 text-4xl font-black">404</h1>
      <p className="mt-2 text-lg font-bold">{t("common.notFound")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("common.notFound.sub")}</p>
      <Button asChild className="mt-6 rounded-full">
        <Link to="/">{t("common.goHome")}</Link>
      </Button>
    </div>
  );
}
