import { Logo, LogoMark } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { formatPhone, isValidIraqiPhone, normalizePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  CalendarCheck2,
  Eye,
  KeyRound,
  Loader2,
  Phone,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

type AuthMode = "patient" | "doctor" | "admin" | "pharmacy" | "laboratory";

interface AuthProps {
  mode?: AuthMode;
  redirectAfterAuth?: string;
}

const DEMO_ACCOUNTS = {
  patient: { phone: "07701234567", labelKey: "auth.demo.patient", icon: CalendarCheck2 },
  doctor: { phone: "07709876543", labelKey: "auth.demo.doctor", icon: Stethoscope },
  admin: { phone: "07701112222", labelKey: "auth.demo.admin", icon: ShieldCheck },
};

function resolveRedirect(returnTo: string | null, fallback: string): string {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) return returnTo;
  return fallback;
}

function Auth({ mode = "patient", redirectAfterAuth }: AuthProps = {}) {
  const { t, lang } = useI18n();
  const { isLoading: authLoading, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const ensureProfile = useMutation(api.profiles.ensureProfile);
  const currentUser = useQuery(api.users.currentUser);

  const defaultRedirect =
    mode === "doctor" ? "/doctor" : mode === "admin" ? "/admin" : redirectAfterAuth ?? "/home";
  const redirect = resolveRedirect(searchParams.get("returnTo"), defaultRedirect);

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demoOtp = useQuery(
    api.otp.getDemoOtp,
    step === "otp" && isValidIraqiPhone(phone) ? { phone: normalizePhone(phone) } : "skip",
  );

  // After successful sign-in: finalize the profile, then route by role.
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      ensureProfile()
        .catch(() => {})
        .finally(() => {
          if (currentUser?.role === "doctor") navigate("/doctor");
          else if (currentUser?.role === "admin") navigate("/admin");
          // Pharmacy / laboratory portals are disabled in the v1 MVP; their
          // accounts are dormant until the feature is re-enabled.
          else if (currentUser?.role === "pharmacy" || currentUser?.role === "laboratory") navigate("/");
          else if (mode === "doctor") navigate("/doctor/register");
          else if (mode === "admin") navigate("/");
          else navigate(redirect);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, ensureProfile, currentUser?.role]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = normalizePhone(phone);
    if (!isValidIraqiPhone(normalized)) {
      setError(t("auth.invalidPhone"));
      return;
    }
    setIsLoading(true);
    try {
      await signIn("phone-otp", { phone: normalized });
      setPhone(normalized);
      setStep("otp");
      setOtp("");
    } catch (err) {
      console.error("Phone sign-in error:", err);
      // Surface the backend message (e.g. OTP rate limit / max attempts) so
      // the user understands why no code was sent, instead of a generic error.
      const msg = err instanceof Error ? err.message : "";
      setError(msg && !msg.includes("ConvexError") && !msg.startsWith("[") ? msg : t("common.error"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await signIn("phone-otp", { phone, code: otp });
      // navigation handled by the isAuthenticated effect
    } catch (err) {
      console.error("OTP verification error:", err);
      setError(t("auth.invalidOtp"));
      setOtp("");
      setIsLoading(false);
    }
  };

  const fillDemo = (demoPhone: string) => {
    setPhone(demoPhone);
    setError(null);
  };

  const roles = [
    { key: "patient", label: t("auth.role.patient"), path: "/auth" },
    { key: "doctor", label: t("auth.role.doctor"), path: "/doctor/auth" },
    { key: "admin", label: t("auth.role.admin"), path: "/admin/auth" },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/" aria-label={t("brand.name")}>
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <Button asChild variant="ghost" size="sm">
            <Link to="/">{t("common.back")}</Link>
          </Button>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Role switcher */}
          <div className="mb-5 flex flex-wrap justify-center gap-1 rounded-2xl border border-border/70 bg-card p-1">
            {roles.map((role) => (
              <Link
                key={role.key}
                to={role.path}
                className={cn(
                  "rounded-xl px-2.5 py-2 text-center text-xs font-bold transition-colors",
                  mode === role.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {role.label}
              </Link>
            ))}
          </div>

          <Card className="rounded-3xl border-border/70 shadow-lift">
            <CardHeader className="items-center text-center">
              <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10">
                <LogoMark className="h-11 w-11" />
              </div>
              <CardTitle className="text-xl font-black">{t("auth.welcome")}</CardTitle>
              <CardDescription className="text-sm">
                {mode === "doctor"
                  ? t("auth.role.doctor")
                  : mode === "admin"
                    ? t("auth.role.admin")
                    : t("auth.signUp.title")}
              </CardDescription>
            </CardHeader>

            {step === "phone" ? (
              <>
                <form onSubmit={handleSendCode}>
                  <CardContent className="space-y-4">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-bold text-muted-foreground">
                        {t("auth.enterPhone")}
                      </span>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          dir="ltr"
                          inputMode="tel"
                          className="ps-9 text-end font-semibold"
                          placeholder="07XXXXXXXXX"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          maxLength={14}
                          disabled={isLoading}
                          autoFocus
                        />
                      </div>
                    </label>
                    {error && (
                      <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                        {error}
                      </p>
                    )}
                    <Button
                      type="submit"
                      className="w-full rounded-xl"
                      size="lg"
                      disabled={isLoading || phone.trim().length < 11}
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          {t("auth.sendCode")}
                          <ArrowRight className="h-4 w-4 rtl-flip" />
                        </>
                      )}
                    </Button>
                    <p className="text-center text-[11px] leading-5 text-muted-foreground">
                      {t("auth.terms")}
                    </p>
                  </CardContent>
                </form>

                {/* Demo accounts */}
                <div className="border-t border-border/60 px-6 py-4">
                  <p className="mb-2 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("auth.demoAccounts")}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(DEMO_ACCOUNTS) as Array<keyof typeof DEMO_ACCOUNTS>).map((key) => {
                      const account = DEMO_ACCOUNTS[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => fillDemo(account.phone)}
                          className="flex flex-col items-center gap-1 rounded-xl border border-border/70 bg-background px-2 py-2.5 text-[11px] font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
                        >
                          <account.icon className="h-4 w-4 text-primary" />
                          {t(account.labelKey)}
                          <span dir="ltr" className="text-[10px] font-medium text-muted-foreground">
                            {formatPhone(account.phone)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handleVerify}>
                  <CardContent className="space-y-4">
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground">{t("auth.otpSub")}</p>
                      <p dir="ltr" className="mt-1 text-lg font-black text-primary">
                        {formatPhone(phone)}
                      </p>
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto p-0 text-xs"
                        onClick={() => setStep("phone")}
                      >
                        {t("auth.changePhone")}
                      </Button>
                    </div>

                    {/* Demo OTP banner */}
                    {demoOtp ? (
                      <div className="rounded-2xl border border-accent/40 bg-accent/10 p-3 text-center">
                        <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-accent-foreground">
                          <Eye className="h-3.5 w-3.5" />
                          {t("auth.demoMode")}
                        </p>
                        <p className="mt-1 text-2xl font-black tracking-[0.3em] text-primary">
                          {demoOtp.code}
                        </p>
                        <p className="mt-1 text-[10px] text-muted-foreground">{t("auth.demoHint")}</p>
                      </div>
                    ) : (
                      <p className="text-center text-xs text-muted-foreground">
                        {t("auth.demoHint")}
                      </p>
                    )}

                    <div className="flex justify-center">
                      <InputOTP
                        value={otp}
                        onChange={setOtp}
                        maxLength={6}
                        disabled={isLoading}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && otp.length === 6 && !isLoading) {
                            const form = (e.target as HTMLElement).closest("form");
                            if (form) form.requestSubmit();
                          }
                        }}
                      >
                        <InputOTPGroup dir="ltr">
                          {Array.from({ length: 6 }).map((_, index) => (
                            <InputOTPSlot key={index} index={index} />
                          ))}
                        </InputOTPGroup>
                      </InputOTP>
                    </div>
                    {error && (
                      <p className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive">
                        {error}
                      </p>
                    )}
                    <Button
                      type="submit"
                      className="w-full rounded-xl"
                      size="lg"
                      disabled={isLoading || otp.length !== 6}
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <KeyRound className="h-4 w-4" />
                          {t("auth.verify")}
                        </>
                      )}
                    </Button>
                  </CardContent>
                </form>
              </>
            )}
          </Card>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            {t("brand.slogan")} · {lang === "ar" ? "الموصل، العراق" : "Mosul, Iraq"}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage(props: AuthProps) {
  return (
    <Suspense>
      <Auth {...props} />
    </Suspense>
  );
}
