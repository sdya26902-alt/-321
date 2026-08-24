import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Star } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  confirmed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  completed: "bg-sky-50 text-sky-800 border-sky-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
  no_show: "bg-zinc-100 text-zinc-600 border-zinc-200",
  preparing: "bg-indigo-50 text-indigo-700 border-indigo-200",
  ready: "bg-teal-50 text-teal-700 border-teal-200",
  sample_collected: "bg-violet-50 text-violet-700 border-violet-200",
  processing: "bg-cyan-50 text-cyan-700 border-cyan-200",
  in_progress: "bg-blue-50 text-blue-700 border-blue-200",
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return (
    <Badge
      variant="outline"
      className={cn("rounded-full border font-medium", STATUS_STYLES[status])}
    >
      {t(`appt.status.${status}`)}
    </Badge>
  );
}

export function RatingStars({
  rating,
  size = 15,
  className,
}: {
  rating: number;
  size?: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} dir="ltr">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={
            i <= Math.round(rating)
              ? "fill-amber-400 text-amber-400"
              : "fill-muted text-muted"
          }
        />
      ))}
    </span>
  );
}

const AVATAR_COLORS = [
  "bg-teal-700",
  "bg-emerald-600",
  "bg-cyan-700",
  "bg-amber-600",
  "bg-rose-600",
  "bg-indigo-600",
];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] ?? "") + (parts[1][0] ?? "");
}

export function InitialsAvatar({
  name,
  photoUrl,
  className,
  textClassName,
}: {
  name: string;
  photoUrl?: string;
  className?: string;
  textClassName?: string;
}) {
  const hash = name
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return (
    <Avatar className={cn("border border-border/60", className)}>
      {photoUrl ? (
        <AvatarImage src={photoUrl} alt={name} />
      ) : (
        <AvatarFallback className={cn(color, "text-white font-bold")}>
          <span className={textClassName}>{initialsOf(name)}</span>
        </AvatarFallback>
      )}
    </Avatar>
  );
}
