import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import {
  Bell,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Coins,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Star,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";

const NAV = [
  { to: "/doctor", key: "doctorApp.dashboard", icon: LayoutDashboard, end: true },
  { to: "/doctor/today", key: "doctorApp.today", icon: CalendarDays },
  { to: "/doctor/calendar", key: "doctorApp.calendar", icon: CalendarRange },
  { to: "/doctor/appointments", key: "doctorApp.appointments", icon: ClipboardList },
  { to: "/doctor/availability", key: "doctorApp.availability", icon: Stethoscope },
  { to: "/doctor/clinic", key: "doctorApp.clinic", icon: Settings },
  { to: "/doctor/reviews", key: "doctorApp.reviews", icon: Star },
  { to: "/doctor/revenue", key: "doctorApp.revenue", icon: Coins },
  { to: "/doctor/statement", key: "statement.title", icon: Wallet },
  { to: "/doctor/verification", key: "doctorApp.verification", icon: ShieldCheck },
];

export function DoctorShell() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const unread = useQuery(api.notifications.unreadCount);
  const unreadCount = unread ?? 0;

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e border-border/60 bg-card md:flex">
        <div className="border-b border-border/60 px-5 py-4">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )
              }
            >
              <item.icon className="size-4" />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-border/60 p-3">
          <div className="px-1 py-1">
            <LanguageSwitcher className="w-full justify-start" />
          </div>
          <NavLink
            to="/doctor/notifications"
            className={({ isActive }) =>
              cn(
                "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )
            }
          >
            <Bell className="size-4" />
            {t("nav.notifications")}
            {unreadCount > 0 && (
              <span className="ms-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </NavLink>
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 px-3.5 text-sm font-semibold text-muted-foreground hover:text-destructive"
            onClick={handleSignOut}
          >
            <LogOut className="size-4" />
            {t("settings.logout")}
          </Button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/60 bg-card/90 px-4 backdrop-blur md:hidden">
          <Logo compact />
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <Button asChild variant="ghost" size="icon">
              <NavLink to="/doctor/notifications">
                <Bell className="h-5 w-5" />
              </NavLink>
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-5xl">
            <Outlet />
          </div>
        </main>

        {/* Mobile bottom nav */}
        <nav className="scrollbar-none fixed inset-x-0 bottom-0 z-40 flex items-stretch gap-1 overflow-x-auto border-t border-border/60 bg-card/95 px-2 py-1.5 backdrop-blur md:hidden">
          {NAV.slice(0, 5).map((item) => (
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
