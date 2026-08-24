import { cn } from "@/lib/utils";

/** Heart-cross medical mark on a teal tile with gold accent. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-10 w-10", className)}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="#0B4F4A" />
      <path
        d="M24 10c-3.9 0-7 3.1-7 7 0 5.2 7 10.5 7 10.5S31 22.2 31 17c0-3.9-3.1-7-7-7z"
        fill="#F3D089"
      />
      <path
        d="M28.5 20.5h-2.4v-2.4h-1.8v2.4h-2.4v1.8h2.4v2.4h1.8v-2.4h2.4v-1.8z"
        fill="#0B4F4A"
      />
      <circle cx="35.5" cy="12.5" r="2" fill="#E1A940" />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="h-9 w-9 shrink-0" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-brand text-2xl font-bold text-primary">
            موعدي
          </span>
          <span className="text-[10px] font-medium tracking-wide text-muted-foreground">
            Maw3idi
          </span>
        </span>
      )}
    </span>
  );
}
