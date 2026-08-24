import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Check, Globe } from "lucide-react";

const LANGS: { value: Lang; label: string }[] = [
  { value: "ar", label: "العربية" },
  { value: "en", label: "English" },
  { value: "ku", label: "کوردی" },
];

interface LanguageSwitcherProps {
  className?: string;
  /** Dark/colored surfaces (admin sidebar) get a lighter ghost style. */
  variant?: "default" | "sidebar";
}

export function LanguageSwitcher({ className, variant = "default" }: LanguageSwitcherProps) {
  const { t, lang, setLang } = useI18n();
  const current = LANGS.find((l) => l.value === lang) ?? LANGS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant === "sidebar" ? "ghost" : "ghost"}
          size="sm"
          aria-label={t("settings.language")}
          className={cn(
            "gap-1.5 rounded-full px-2.5",
            variant === "sidebar" &&
              "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            className,
          )}
        >
          <Globe className="h-4 w-4" />
          <span className="text-xs font-bold">{current.label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {LANGS.map((l) => (
          <DropdownMenuItem
            key={l.value}
            onClick={() => setLang(l.value)}
            className="justify-between font-semibold"
          >
            {l.label}
            {lang === l.value && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
