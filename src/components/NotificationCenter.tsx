import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { relativeTime } from "@/lib/format";
import { useMutation, useQuery } from "convex/react";
import {
  Banknote,
  Bell,
  BellOff,
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  CheckCheck,
  HandCoins,
  Loader2,
  PiggyBank,
  ShieldCheck,
  ShieldX,
  Star,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<string, typeof Bell> = {
  booking_created: CalendarPlus,
  booking_confirmed: CalendarCheck,
  reminder: BellRing,
  cancelled: CalendarX,
  rescheduled: CalendarClock,
  doctor_approved: ShieldCheck,
  verification_rejected: ShieldX,
  payment_recorded: Banknote,
  statement_updated: Wallet,
  settlement_created: HandCoins,
  settlement_completed: PiggyBank,
  system: Bell,
  new_booking: UserPlus,
  review_received: Star,
};

export function NotificationCenter() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const notifications = useQuery(api.notifications.listMine, { limit: 50 });
  const unreadCount = useQuery(api.notifications.unreadCount);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const remove = useMutation(api.notifications.remove);

  const open = async (id: string, link?: string) => {
    if (link) {
      await markRead({ id: id as Id<"notifications"> }).catch(() => {});
      navigate(link);
    }
  };

  const markAll = async () => {
    await markAllRead().catch(() => {});
    toast.success(t("notif.markAll"));
  };

  const del = async (id: string) => {
    try {
      await remove({ id: id as Id<"notifications"> });
      toast.success(t("notif.deleted"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black">{t("notif.title")}</h1>
          {(unreadCount ?? 0) > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-2 text-xs font-black text-accent-foreground">
              {unreadCount}
            </span>
          )}
        </div>
        {notifications && notifications.some((n) => !n.isRead) && (
          <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={markAll}>
            <CheckCheck className="h-4 w-4" />
            {t("notif.markAll")}
          </Button>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {notifications === undefined ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-16 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            {t("common.loading")}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <BellOff className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-base font-black">{t("notif.empty")}</p>
            <p className="text-sm text-muted-foreground">{t("notif.empty.sub")}</p>
          </div>
        ) : (
          notifications.map((n) => {
            const Icon = TYPE_ICON[n.type] ?? Bell;
            return (
              <Card
                key={n._id}
                className={cn(
                  "group flex items-start gap-3 rounded-2xl border-border/70 p-4 transition-colors",
                  n.link ? "cursor-pointer hover:bg-secondary/40" : "",
                  !n.isRead && "border-primary/20 bg-primary/[0.03]",
                )}
                onClick={() => void open(n._id, n.link)}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                    n.isRead ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn("text-sm font-black", !n.isRead && "text-primary")}>
                      {n.title}
                    </p>
                    {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />}
                  </div>
                  <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-[11px] font-semibold text-muted-foreground/70">
                    {relativeTime(n.createdAt, lang)}
                    {n.readAt ? ` · ${t("notif.read")} ${relativeTime(n.readAt, lang)}` : ""}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 rounded-full text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    void del(n._id);
                  }}
                  aria-label={t("notif.delete")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
