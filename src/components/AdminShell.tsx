import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  Activity,
  Building2,
  CalendarCheck2,
  Coins,
  CreditCard,
  Flag,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  Star,
  Stethoscope,
  Users,
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";

const NAV = [
  { to: "/admin", key: "admin.overview", icon: LayoutDashboard, end: true },
  { to: "/admin/doctors", key: "admin.doctors", icon: Stethoscope },
  { to: "/admin/verifications", key: "verify.admin.title", icon: ShieldCheck },
  { to: "/admin/patients", key: "admin.patients", icon: Users },
  { to: "/admin/clinics", key: "admin.clinics", icon: Building2 },
  { to: "/admin/appointments", key: "admin.appointments", icon: CalendarCheck2 },
  { to: "/admin/payments", key: "admin.payments", icon: CreditCard },
  { to: "/admin/commissions", key: "commission.admin.title", icon: Coins },
  { to: "/admin/specialties", key: "admin.specialties", icon: Settings },
  { to: "/admin/locations", key: "admin.locations", icon: MapPin },
  { to: "/admin/reports", key: "admin.reports", icon: Flag },
  { to: "/admin/reviews", key: "admin.reviews", icon: Star },
  { to: "/admin/activity", key: "admin.activity", icon: Activity },
];

export function AdminShell() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="border-b border-sidebar-border px-5 py-4">
          <Logo />
        </div>
        <div className="px-5 pb-2 pt-4 text-[11px] font-bold uppercase tracking-wider text-sidebar-foreground/60">
          {t("admin.title")}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )
              }
            >
              <item.icon className="size-4" />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="mb-1">
            <LanguageSwitcher variant="sidebar" className="w-full justify-start" />
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 px-3.5 text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={handleSignOut}
          >
            <LogOut className="size-4" />
            {t("settings.logout")}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/60 bg-sidebar text-sidebar-foreground px-4 lg:hidden">
          <Logo compact />
          <div className="flex items-center gap-1">
            <LanguageSwitcher variant="sidebar" />
            <Button variant="ghost" size="icon" onClick={handleSignOut} className="text-sidebar-foreground">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>

        {/* Mobile bottom nav */}
        <nav className="scrollbar-none fixed inset-x-0 bottom-0 z-40 flex items-stretch gap-1 overflow-x-auto border-t border-border/60 bg-card/95 px-2 py-1.5 backdrop-blur lg:hidden">
          {NAV.slice(0, 6).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex shrink-0 flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-semibold",
                  isActive ? "text-primary" : "text-muted-foreground",
                )
              }
            >
              <item.icon className="h-5 w-5" />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
