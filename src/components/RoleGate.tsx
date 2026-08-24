import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

export function RoleGate({
  role,
  children,
  redirectTo,
  anyUser = false,
}: {
  role: "patient" | "doctor" | "admin" | "pharmacy" | "laboratory";
  children: ReactNode;
  redirectTo: string;
  /** Allow any authenticated user through (used for doctor registration). */
  anyUser?: boolean;
}) {
  const { isLoading, isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/auth?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (!anyUser && user?.role !== role) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}
