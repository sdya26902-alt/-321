import "@vly-ai/integrations";
import { AdminShell } from "@/components/AdminShell";
import { DoctorShell } from "@/components/DoctorShell";
import { PatientShell } from "@/components/PatientShell";
import { RoleGate } from "@/components/RoleGate";
import { Toaster } from "@/components/ui/sonner";
import { api } from "@/convex/_generated/api";
import { LanguageProvider } from "@/lib/i18n";
import { VlyToolbar } from "../vly-toolbar-readonly.tsx";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient, useMutation } from "convex/react";
import React, { StrictMode, Suspense, lazy, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import "./index.css";

const Landing = lazy(() => import("./pages/Landing.tsx"));
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const SearchPage = lazy(() => import("./pages/Search.tsx"));
const DoctorProfile = lazy(() => import("./pages/DoctorProfile.tsx"));
const BookPage = lazy(() => import("./pages/Book.tsx"));
const Home = lazy(() => import("./pages/Home.tsx"));
const Appointments = lazy(() => import("./pages/Appointments.tsx"));
const AppointmentDetails = lazy(() => import("./pages/AppointmentDetails.tsx"));
const Notifications = lazy(() => import("./pages/Notifications.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Help = lazy(() => import("./pages/Help.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

const DoctorDashboard = lazy(() => import("./pages/doctor/Dashboard.tsx"));
const DoctorToday = lazy(() => import("./pages/doctor/Today.tsx"));
const DoctorCalendar = lazy(() => import("./pages/doctor/Calendar.tsx"));
const DoctorAppointments = lazy(() => import("./pages/doctor/Appointments.tsx"));
const DoctorAppointmentDetails = lazy(() => import("./pages/doctor/AppointmentDetails.tsx"));
const DoctorAvailability = lazy(() => import("./pages/doctor/Availability.tsx"));
const DoctorClinic = lazy(() => import("./pages/doctor/Clinic.tsx"));
const DoctorReviews = lazy(() => import("./pages/doctor/Reviews.tsx"));
const DoctorRevenue = lazy(() => import("./pages/doctor/Revenue.tsx"));
const DoctorNotifications = lazy(() => import("./pages/doctor/Notifications.tsx"));
const DoctorSettings = lazy(() => import("./pages/doctor/Settings.tsx"));
const DoctorRegister = lazy(() => import("./pages/doctor/Register.tsx"));
const DoctorVerification = lazy(() => import("./pages/doctor/Verification.tsx"));
const DoctorStatement = lazy(() => import("./pages/doctor/Statement.tsx"));

const AdminDashboard = lazy(() => import("./pages/admin/Dashboard.tsx"));
const AdminDoctors = lazy(() => import("./pages/admin/Doctors.tsx"));
const AdminPatients = lazy(() => import("./pages/admin/Patients.tsx"));
const AdminClinics = lazy(() => import("./pages/admin/Clinics.tsx"));
const AdminAppointments = lazy(() => import("./pages/admin/Appointments.tsx"));
const AdminPayments = lazy(() => import("./pages/admin/Payments.tsx"));
const AdminSpecialties = lazy(() => import("./pages/admin/Specialties.tsx"));
const AdminLocations = lazy(() => import("./pages/admin/Locations.tsx"));
const AdminReports = lazy(() => import("./pages/admin/Reports.tsx"));
const AdminReviews = lazy(() => import("./pages/admin/Reviews.tsx"));
const AdminActivity = lazy(() => import("./pages/admin/Activity.tsx"));
const AdminVerifications = lazy(() => import("./pages/admin/Verifications.tsx"));
const AdminCommissions = lazy(() => import("./pages/admin/Commissions.tsx"));

function RouteLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
    </div>
  );
}

class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; stack: string }
> {
  state = { hasError: false, message: "", stack: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error.message || "Unknown runtime error",
      stack: error.stack || "",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[Preview] Root crash:", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
          <div className="max-w-lg text-center">
            <p className="text-sm font-semibold">Preview runtime error</p>
            <p className="mt-2 text-xs text-muted-foreground break-words">
              {this.state.message}
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

/** Seeds the Mosul demo data once per browser (mutation is idempotent). */
function SeedBootstrap() {
  const seedDemo = useMutation(api.seed.seedDemo);
  useEffect(() => {
    if (window.localStorage.getItem("maw3idi.seeded")) return;
    seedDemo()
      .then(() => window.localStorage.setItem("maw3idi.seeded", "1"))
      .catch((err) => console.warn("[Maw3idi] seed skipped:", err));
  }, [seedDemo]);
  return null;
}

/**
 * Opportunistic reminder dispatch: calls the (idempotent) reminder job on app
 * load so the 24h/1h appointment reminders fire even if the built-in Convex
 * cron scheduler is unavailable in this environment. The cron (crons.ts)
 * remains the primary trigger on deployments that support it.
 */
function ReminderTicker() {
  const checkReminders = useMutation(api.reminders.checkNow);
  useEffect(() => {
    checkReminders().catch(() => {});
  }, [checkReminders]);
  return null;
}

function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ToolbarErrorBoundary>
        <VlyToolbar />
      </ToolbarErrorBoundary>
      <ConvexAuthProvider client={convex}>
        <LanguageProvider>
          <SeedBootstrap />
          <ReminderTicker />
          <BrowserRouter>
            <RouteSyncer />
            <Suspense fallback={<RouteLoading />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/auth" element={<AuthPage mode="patient" />} />
                <Route path="/doctor/auth" element={<AuthPage mode="doctor" />} />
                <Route path="/admin/auth" element={<AuthPage mode="admin" />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/doctors/:doctorId" element={<DoctorProfile />} />
                <Route path="/book" element={<BookPage />} />

                {/* Patient app */}
                <Route
                  path="/home"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Home />} />
                </Route>
                <Route
                  path="/appointments"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Appointments />} />
                  <Route path=":id" element={<AppointmentDetails />} />
                </Route>
                <Route
                  path="/notifications"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Notifications />} />
                </Route>
                <Route
                  path="/profile"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Profile />} />
                </Route>
                <Route
                  path="/settings"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Settings />} />
                </Route>
                <Route
                  path="/help"
                  element={
                    <RoleGate role="patient" redirectTo="/">
                      <PatientShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<Help />} />
                </Route>

                {/* Doctor portal */}
                <Route
                  path="/doctor/register"
                  element={
                    <RoleGate role="doctor" redirectTo="/doctor/auth" anyUser>
                      <DoctorRegister />
                    </RoleGate>
                  }
                />
                <Route
                  path="/doctor"
                  element={
                    <RoleGate role="doctor" redirectTo="/doctor/auth">
                      <DoctorShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<DoctorDashboard />} />
                  <Route path="today" element={<DoctorToday />} />
                  <Route path="calendar" element={<DoctorCalendar />} />
                  <Route path="appointments" element={<DoctorAppointments />} />
                  <Route path="appointments/:id" element={<DoctorAppointmentDetails />} />
                  <Route path="availability" element={<DoctorAvailability />} />
                  <Route path="clinic" element={<DoctorClinic />} />
                  <Route path="reviews" element={<DoctorReviews />} />
                  <Route path="revenue" element={<DoctorRevenue />} />
                  <Route path="verification" element={<DoctorVerification />} />
                  <Route path="statement" element={<DoctorStatement />} />
                  <Route path="notifications" element={<DoctorNotifications />} />
                  <Route path="settings" element={<DoctorSettings />} />
                </Route>

                {/* Admin panel */}
                <Route
                  path="/admin"
                  element={
                    <RoleGate role="admin" redirectTo="/admin/auth">
                      <AdminShell />
                    </RoleGate>
                  }
                >
                  <Route index element={<AdminDashboard />} />
                  <Route path="doctors" element={<AdminDoctors />} />
                  <Route path="verifications" element={<AdminVerifications />} />
                  <Route path="patients" element={<AdminPatients />} />
                  <Route path="clinics" element={<AdminClinics />} />
                  <Route path="appointments" element={<AdminAppointments />} />
                  <Route path="payments" element={<AdminPayments />} />
                  <Route path="commissions" element={<AdminCommissions />} />
                  <Route path="specialties" element={<AdminSpecialties />} />
                  <Route path="locations" element={<AdminLocations />} />
                  <Route path="reports" element={<AdminReports />} />
                  <Route path="reviews" element={<AdminReviews />} />
                  <Route path="activity" element={<AdminActivity />} />
                </Route>

                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          <Toaster />
        </LanguageProvider>
      </ConvexAuthProvider>
    </RootErrorBoundary>
  </StrictMode>,
);
