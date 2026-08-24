import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { Bell, CalendarDays, Home, Search, User } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";

const NAV_LINKS = [
  { to: "/home", key: "nav.home" },
  { to: "/search", key: "nav.doctors" },
  { to: "/appointments", key: "nav.myAppointments" },
];

const BOTTOM_NAV = [
  { to: "/home", key: "nav.home", icon: Home, end: true },
  { to: "/search", key: "nav.search", icon: Search },
  { to: "/appointments", key: "nav.myAppointments", icon: CalendarDays },
  { to: "/notifications", key: "nav.notifications", icon: Bell, badge: true },
  { to: "/profile", key: "nav.profile", icon: User },
];

export function PatientShell() {
  const { t } = useI18n();
  const { user } = useAuth();
  const unread = useQuery(api.notifications.unreadCount);
  const unreadCount = unread ?? 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/home" aria-label={t("brand.name")}>
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )
                }
              >
                {t(l.key)}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button asChild variant="ghost" size="icon" className="relative md:hidden">
              <Link to="/notifications" aria-label={t("nav.notifications")}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>
            </Button>
            <Button asChild size="sm" className="hidden rounded-full md:inline-flex">
              <Link to="/appointments">
                <CalendarDays className="h-4 w-4" />
                {t("nav.myAppointments")}
              </Link>
            </Button>
            {user?.fullName ? (
              <span className="hidden text-sm font-bold text-primary md:inline">
                {user.fullName.split(" ")[0]}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-card/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-around px-2 py-1.5">
          {BOTTOM_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground",
                )
              }
            >
              <item.icon className="h-5 w-5" />
              {t(item.key)}
              {"badge" in item && item.badge && unreadCount > 0 && (
                <span className="absolute top-0.5 start-1/2 mt-0 flex h-4 min-w-4 translate-x-[8px] items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
