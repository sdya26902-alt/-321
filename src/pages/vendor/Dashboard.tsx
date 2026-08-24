import { StatusBadge } from "@/components/shared";
import { Logo } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useConvex, useMutation, useQuery } from "convex/react";
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FilePlus2,
  FileText,
  FlaskConical,
  FlaskRound,
  Loader2,
  LogOut,
  MapPin,
  PackageSearch,
  PackagePlus,
  Pill,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

function kindFromPath(pathname: string): "pharmacy" | "laboratory" {
  return pathname.startsWith("/laboratory") ? "laboratory" : "pharmacy";
}

const STATUS_KEY: Record<string, string> = {
  pending: "vendor.status.pending",
  approved: "vendor.status.approved",
  rejected: "vendor.status.rejected",
};

const STATUS_STYLE: Record<string, string> = {
  pending: "border-accent/40 bg-accent/15 text-accent-foreground",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
};

type Tab = "products" | "orders" | "tests" | "bookings" | "results";

const ORDER_NEXT: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed"],
  completed: [],
  cancelled: [],
};

const BOOKING_NEXT: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["sample_collected", "cancelled"],
  sample_collected: ["processing"],
  processing: ["completed"],
  completed: [],
  cancelled: [],
};

async function uploadFile(
  getUploadUrl: () => Promise<string>,
  file: File,
): Promise<Id<"_storage">> {
  const url = await getUploadUrl();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!res.ok) throw new Error("upload_failed");
  const json = (await res.json()) as { storageId: Id<"_storage"> };
  return json.storageId;
}

export default function VendorDashboard() {
  const { t, lang } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const convex = useConvex();
  const { pathname } = useLocation();
  const kind = kindFromPath(pathname);
  const isPharmacy = kind === "pharmacy";

  const myPharmacy = useQuery(api.vendors.myPharmacy);
  const myLaboratory = useQuery(api.vendors.myLaboratory);
  const areas = useQuery(api.lookup.allAreas);
  const updatePharmacy = useMutation(api.vendors.updatePharmacy);
  const updateLaboratory = useMutation(api.vendors.updateLaboratory);

  // Only query the tables of the active portal — the other queries would
  // throw for the wrong role, so they are skipped.
  const myProducts = useQuery(api.pharmacy.myProducts, isPharmacy ? undefined : "skip");
  const orders = useQuery(api.pharmacy.listOrders, isPharmacy ? {} : "skip");
  const myTests = useQuery(api.laboratory.myTests, !isPharmacy ? undefined : "skip");
  const bookings = useQuery(api.laboratory.listBookings, !isPharmacy ? {} : "skip");

  const addProduct = useMutation(api.pharmacy.addProduct);
  const updateProduct = useMutation(api.pharmacy.updateProduct);
  const deleteProduct = useMutation(api.pharmacy.deleteProduct);
  const updateOrderStatus = useMutation(api.pharmacy.updateOrderStatus);
  const setPrescriptionStatus = useMutation(api.pharmacy.setPrescriptionStatus);

  const addTest = useMutation(api.laboratory.addTest);
  const updateTest = useMutation(api.laboratory.updateTest);
  const deleteTest = useMutation(api.laboratory.deleteTest);
  const labUploadUrl = useMutation(api.laboratory.getUploadUrl);
  const updateBookingStatus = useMutation(api.laboratory.updateBookingStatus);
  const uploadResult = useMutation(api.laboratory.uploadResult);
  const deleteResult = useMutation(api.laboratory.deleteResult);

  const data = isPharmacy ? myPharmacy : myLaboratory;
  const profile = data?.profile ?? null;
  const isSuspended = data?.user?.status === "suspended";

  const [tab, setTab] = useState<Tab>(isPharmacy ? "products" : "tests");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // Profile edit
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");

  // Product form
  const [pForm, setPForm] = useState({
    name: "",
    category: "",
    description: "",
    price: "",
    quantity: "0",
    requiresPrescription: false,
  });
  const [productBusy, setProductBusy] = useState(false);

  // Test form
  const [tForm, setTForm] = useState({ name: "", description: "", price: "", resultTime: "" });
  const [testBusy, setTestBusy] = useState(false);

  // Result upload
  const [resultFor, setResultFor] = useState<Id<"lab_bookings"> | null>(null);
  const [resultNotes, setResultNotes] = useState("");
  const [resultBusy, setResultBusy] = useState(false);
  const [resultsByBooking, setResultsByBooking] = useState<Record<string, { _id: Id<"lab_results">; fileName?: string; uploadedAt: number; notes?: string }[]>>({});
  const [resultsLoading, setResultsLoading] = useState<Id<"lab_bookings"> | null>(null);

  const startEdit = () => {
    if (!profile) return;
    setName(profile.name);
    setPhone(profile.phone ?? "");
    setWhatsapp(profile.whatsapp ?? "");
    setAddress(profile.address ?? "");
    setAreaId(profile.areaId ?? "");
    setEditing(true);
  };

  const saveProfile = async () => {
    if (name.trim().length < 2) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setSaving(true);
    try {
      const args = {
        name: name.trim(),
        phone: phone.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        address: address.trim() || undefined,
        areaId: areaId ? (areaId as Id<"areas">) : undefined,
      };
      if (isPharmacy) await updatePharmacy(args);
      else await updateLaboratory(args);
      setEditing(false);
      toast.success(t("vendor.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const saveProduct = async () => {
    const price = Number(pForm.price);
    const quantity = Number(pForm.quantity);
    if (pForm.name.trim().length < 2 || Number.isNaN(price) || price < 0 || Number.isNaN(quantity) || quantity < 0) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setProductBusy(true);
    try {
      await addProduct({
        name: pForm.name.trim(),
        category: pForm.category.trim() || undefined,
        description: pForm.description.trim() || undefined,
        price,
        quantity,
        requiresPrescription: pForm.requiresPrescription,
      });
      setPForm({ name: "", category: "", description: "", price: "", quantity: "0", requiresPrescription: false });
      toast.success(t("vendor.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setProductBusy(false);
    }
  };

  const saveTest = async () => {
    const price = Number(tForm.price);
    if (tForm.name.trim().length < 2 || Number.isNaN(price) || price < 0) {
      toast.error(t("error.invalid_input"));
      return;
    }
    setTestBusy(true);
    try {
      await addTest({
        name: tForm.name.trim(),
        description: tForm.description.trim() || undefined,
        price,
        resultTime: tForm.resultTime.trim() || undefined,
      });
      setTForm({ name: "", description: "", price: "", resultTime: "" });
      toast.success(t("vendor.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setTestBusy(false);
    }
  };

  const run = async (key: string, fn: () => Promise<unknown>, successMsg?: string) => {
    setBusy(key);
    try {
      await fn();
      if (successMsg) toast.success(successMsg);
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  const openPrescription = async (itemId: Id<"order_items">) => {
    setBusy(`rx-${itemId}`);
    try {
      const url = await convex.query(api.pharmacy.getPrescriptionUrl, { itemId });
      if (url) window.open(url, "_blank");
    } finally {
      setBusy(null);
    }
  };

  const openResult = async (resultId: Id<"lab_results">) => {
    setBusy(`result-${resultId}`);
    try {
      const url = await convex.query(api.laboratory.getResultUrl, { resultId });
      if (url) window.open(url, "_blank");
    } finally {
      setBusy(null);
    }
  };

  const toggleResults = async (bookingId: Id<"lab_bookings">) => {
    if (resultsByBooking[bookingId]) {
      setResultsByBooking((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      return;
    }
    setResultsLoading(bookingId);
    try {
      const rows = await convex.query(api.laboratory.resultsForBooking, { bookingId });
      setResultsByBooking((prev) => ({ ...prev, [bookingId]: rows.map((r) => ({ _id: r._id, fileName: r.fileName, uploadedAt: r.uploadedAt, notes: r.notes })) }));
    } finally {
      setResultsLoading(null);
    }
  };

  const uploadResultFile = async (bookingId: Id<"lab_bookings">, file: File) => {
    setResultBusy(true);
    try {
      const storageId = await uploadFile(labUploadUrl, file);
      await uploadResult({
        bookingId,
        storageId,
        fileName: file.name,
        mimeType: file.type || undefined,
        size: file.size,
        notes: resultNotes.trim() || undefined,
      });
      setResultFor(null);
      setResultNotes("");
      setResultsByBooking((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      toast.success(t("vendor.saved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setResultBusy(false);
    }
  };

  const Icon = isPharmacy ? Pill : FlaskConical;

  const tabs: { id: Tab; key: string; icon: typeof Pill }[] = isPharmacy
    ? [
        { id: "products", key: "vendor.tabs.products", icon: PackageSearch },
        { id: "orders", key: "vendor.tabs.orders", icon: ClipboardList },
      ]
    : [
        { id: "tests", key: "vendor.tabs.tests", icon: FlaskRound },
        { id: "bookings", key: "vendor.tabs.bookings", icon: ClipboardList },
        { id: "results", key: "vendor.tabs.results", icon: FileText },
      ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link to="/" aria-label={t("brand.name")}>
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-bold text-primary sm:inline">
              {isPharmacy ? t("auth.role.pharmacy") : t("auth.role.laboratory")}
            </span>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label={t("settings.logout")}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-black">{t("vendor.dashboard")}</h1>
            <p className="text-sm text-muted-foreground">
              {isPharmacy ? t("vendor.pharmacy.sub") : t("vendor.laboratory.sub")}
            </p>
          </div>
        </div>

        {data === undefined ? (
          <Skeleton className="mt-6 h-48 rounded-3xl" />
        ) : profile === null ? (
          <Card className="mt-6 rounded-3xl border-dashed p-10 text-center shadow-soft">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary">
              <Icon className="h-8 w-8" />
            </span>
            <h2 className="mt-4 text-lg font-black">{t("vendor.noProfile")}</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{t("vendor.noProfile.sub")}</p>
            <Button className="mt-6 rounded-full" size="lg" onClick={() => navigate(isPharmacy ? "/pharmacy/register" : "/laboratory/register")}>
              {t("vendor.register.title")}
            </Button>
          </Card>
        ) : (
          <>
            {/* Status */}
            <Card className="mt-6 rounded-3xl border-border/70 p-5 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Icon className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="font-black">{profile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {isPharmacy ? t("auth.role.pharmacy") : t("auth.role.laboratory")}
                      {profile.phone ? ` · ${profile.phone}` : ""}
                    </p>
                  </div>
                </div>
                <Badge
                  className={cn(
                    "rounded-full border",
                    isSuspended
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : STATUS_STYLE[profile.status] ?? "",
                  )}
                >
                  {t(isSuspended ? "vendor.status.suspended" : (STATUS_KEY[profile.status] ?? "common.loading"))}
                </Badge>
              </div>

              {isSuspended ? (
                <p className="mt-4 rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-semibold leading-5 text-destructive">
                  {t("vendor.status.suspendedNote")}
                </p>
              ) : profile.status === "pending" ? (
                <p className="mt-4 rounded-xl bg-accent/15 px-3 py-2.5 text-xs font-semibold leading-5 text-accent-foreground">
                  {t("vendor.register.pendingNote")}
                </p>
              ) : null}
              {profile.status === "rejected" && (
                <p className="mt-4 rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-semibold leading-5 text-destructive">
                  {t("vendor.status.rejectedNote")}
                </p>
              )}
              {profile.status === "approved" && (
                <p className="mt-4 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold leading-5 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {t("vendor.status.approvedNote")}
                </p>
              )}
            </Card>

            {/* Profile / edit */}
            <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black">{t("profile.title")}</h2>
                {!editing && (
                  <Button variant="outline" size="sm" className="rounded-full" onClick={startEdit}>
                    {t("vendor.edit")}
                  </Button>
                )}
              </div>

              {!editing ? (
                <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold text-muted-foreground">{t("vendor.name")}</p>
                    <p className="mt-0.5 font-bold">{profile.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground">{t("vendor.phone")}</p>
                    <p dir="ltr" className="mt-0.5 text-end font-bold">{profile.phone ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground">{t("vendor.whatsapp")}</p>
                    <p dir="ltr" className="mt-0.5 text-end font-bold">{profile.whatsapp ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground">{t("profile.area")}</p>
                    <p className="mt-0.5 font-bold">{data?.area ? (lang === "ar" ? data.area.ar : lang === "ku" ? data.area.ku : data.area.en) : "—"}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 text-primary" />
                      {t("vendor.address")}
                    </p>
                    <p className="mt-0.5 font-bold">{profile.address ?? "—"}</p>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <label className="block">
                    <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.name")} *</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl" />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.phone")}</Label>
                      <Input dir="ltr" className="rounded-xl text-end" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </label>
                    <label className="block">
                      <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.whatsapp")}</Label>
                      <Input dir="ltr" className="rounded-xl text-end" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                    </label>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("profile.area")}</Label>
                      <select
                        value={areaId}
                        onChange={(e) => setAreaId(e.target.value)}
                        className="w-full appearance-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="">{t("search.allAreas")}</option>
                        {areas?.map((a) => (
                          <option key={a._id} value={a._id}>
                            {lang === "ar" ? a.nameAr : lang === "ku" ? a.nameKu : a.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("vendor.address")}</Label>
                      <Input value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-xl" />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <Button className="flex-1 rounded-full" onClick={saveProfile} disabled={saving}>
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      {t("vendor.save")}
                    </Button>
                    <Button variant="outline" className="rounded-full" onClick={() => setEditing(false)}>
                      {t("common.back")}
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            {/* Management tabs */}
            <div className="mt-4 flex gap-1.5 overflow-x-auto rounded-full border border-border/70 bg-card p-1 shadow-soft">
              {tabs.map((tb) => (
                <button
                  key={tb.id}
                  onClick={() => setTab(tb.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors",
                    tab === tb.id
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <tb.icon className="h-4 w-4" />
                  {t(tb.key)}
                </button>
              ))}
            </div>

            {tab === "products" && isPharmacy && (
              <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
                <h2 className="flex items-center gap-2 text-lg font-black">
                  <PackageSearch className="h-5 w-5 text-primary" />
                  {t("vendor.tabs.products")}
                </h2>

                {/* Add product */}
                <div className="mt-4 rounded-2xl border border-border/70 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-black">
                    <PackagePlus className="h-4 w-4 text-primary" />
                    {t("pharm.addProduct")}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.name")} *</Label>
                      <Input value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="rounded-xl" />
                    </label>
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.category")}</Label>
                      <Input value={pForm.category} onChange={(e) => setPForm({ ...pForm, category: e.target.value })} className="rounded-xl" />
                    </label>
                    <label className="block sm:col-span-2">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.description")}</Label>
                      <Textarea value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="rounded-xl" rows={2} />
                    </label>
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.price")} ({t("common.currency")}) *</Label>
                      <Input dir="ltr" type="number" className="rounded-xl text-end" value={pForm.price} onChange={(e) => setPForm({ ...pForm, price: e.target.value })} />
                    </label>
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.quantity")} *</Label>
                      <Input dir="ltr" type="number" className="rounded-xl text-end" value={pForm.quantity} onChange={(e) => setPForm({ ...pForm, quantity: e.target.value })} />
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={pForm.requiresPrescription}
                        onChange={(e) => setPForm({ ...pForm, requiresPrescription: e.target.checked })}
                        className="h-4 w-4 rounded border-input accent-[#0B4F4A]"
                      />
                      {t("pharm.rx")}
                    </label>
                    <Button className="ms-auto rounded-full" size="sm" disabled={productBusy} onClick={saveProduct}>
                      {productBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      {t("admin.add")}
                    </Button>
                  </div>
                </div>

                {/* Products list */}
                <div className="mt-4 space-y-2">
                  {myProducts === undefined ? (
                    <Skeleton className="h-16 rounded-2xl" />
                  ) : myProducts.length === 0 ? (
                    <p className="rounded-2xl bg-secondary/50 px-4 py-8 text-center text-sm text-muted-foreground">
                      {t("pharm.products.empty")}
                    </p>
                  ) : (
                    myProducts.map((p) => (
                      <div key={p._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 font-black">
                            {p.name}
                            {p.requiresPrescription && (
                              <Badge className="rounded-full border-amber-200 bg-amber-50 text-amber-700">{t("pharm.rx")}</Badge>
                            )}
                            {!p.isActive && (
                              <Badge variant="outline" className="rounded-full text-muted-foreground">{t("admin.hide")}</Badge>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                            {p.category ? `${p.category} · ` : ""}
                            {t("pharm.quantity")}: {p.quantity}
                          </p>
                        </div>
                        <p className="font-black text-primary">{formatPrice(p.price, lang, t)}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          disabled={busy === `tp-${p._id}`}
                          onClick={() =>
                            run(
                              `tp-${p._id}`,
                              () => updateProduct({ productId: p._id, isActive: !p.isActive }),
                              t("vendor.saved"),
                            )
                          }
                        >
                          {t(p.isActive ? "admin.hide" : "admin.show")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="rounded-full text-destructive"
                          disabled={busy === `dp-${p._id}`}
                          onClick={() =>
                            run(`dp-${p._id}`, () => deleteProduct({ productId: p._id }), t("admin.delete"))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {tab === "orders" && isPharmacy && (
              <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
                <h2 className="flex items-center gap-2 text-lg font-black">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  {t("vendor.tabs.orders")}
                </h2>
                <div className="mt-4 space-y-3">
                  {orders === undefined ? (
                    <Skeleton className="h-24 rounded-2xl" />
                  ) : orders.length === 0 ? (
                    <p className="rounded-2xl bg-secondary/50 px-4 py-10 text-center text-sm text-muted-foreground">
                      {t("orders.empty")}
                    </p>
                  ) : (
                    orders.map((o) => (
                      <div key={o._id} className="rounded-2xl border border-border/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="font-black">{o.orderNumber}</p>
                            <StatusBadge status={o.status} />
                          </div>
                          <p className="font-black text-primary">{formatPrice(o.total, lang, t)}</p>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-muted-foreground">
                          {o.patientName} {o.patientPhone ? `· ${o.patientPhone}` : ""} · {formatDate(new Date(o.createdAt).toISOString().slice(0, 10), lang)} · {t("orders.cod")}
                        </p>
                        <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3">
                          {o.items.map((item) => (
                            <div key={item._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="min-w-0 truncate font-semibold">
                                {item.productName} × {item.quantity}
                              </span>
                              <span className="flex items-center gap-2">
                                <span className="font-bold">{formatPrice(item.price * item.quantity, lang, t)}</span>
                                {item.requiresPrescription && (
                                  <span className="flex items-center gap-1">
                                    {item.prescriptionStatus === "pending" ? (
                                      <>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="h-7 rounded-full px-2 text-[11px]"
                                          disabled={busy === `rx-${item._id}`}
                                          onClick={() => openPrescription(item._id)}
                                        >
                                          <Eye className="h-3 w-3" />
                                          {t("orders.viewRx")}
                                        </Button>
                                        <Button
                                          size="sm"
                                          className="h-7 rounded-full px-2 text-[11px] bg-emerald-700"
                                          disabled={busy === `arx-${item._id}`}
                                          onClick={() =>
                                            run(`arx-${item._id}`, () => setPrescriptionStatus({ itemId: item._id, status: "approved" }), t("vendor.saved"))
                                          }
                                        >
                                          {t("orders.approveRx")}
                                        </Button>
                                        <Button
                                          variant="destructive"
                                          size="sm"
                                          className="h-7 rounded-full px-2 text-[11px]"
                                          disabled={busy === `rrx-${item._id}`}
                                          onClick={() =>
                                            run(`rrx-${item._id}`, () => setPrescriptionStatus({ itemId: item._id, status: "rejected" }), t("vendor.saved"))
                                          }
                                        >
                                          {t("orders.rejectRx")}
                                        </Button>
                                      </>
                                    ) : (
                                      <Badge
                                        className={cn(
                                          "rounded-full",
                                          item.prescriptionStatus === "approved"
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-rose-200 bg-rose-50 text-rose-700",
                                        )}
                                      >
                                        {item.prescriptionStatus === "approved" ? t("orders.rxApproved") : t("orders.rxRejected")}
                                      </Badge>
                                    )}
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                        {o.note && <p className="mt-2 rounded-xl bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">{o.note}</p>}
                        {ORDER_NEXT[o.status]?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                            {ORDER_NEXT[o.status].map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant={s === "cancelled" ? "destructive" : "default"}
                                className="rounded-full"
                                disabled={busy === `os-${o._id}-${s}`}
                                onClick={() =>
                                  run(
                                    `os-${o._id}-${s}`,
                                    () =>
                                      updateOrderStatus({
                                        orderId: o._id,
                                        status: s as "confirmed" | "preparing" | "ready" | "completed" | "cancelled",
                                      }),
                                    t("vendor.saved"),
                                  )
                                }
                              >
                                {t(`orders.status.${s}`)}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {tab === "tests" && !isPharmacy && (
              <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
                <h2 className="flex items-center gap-2 text-lg font-black">
                  <FlaskRound className="h-5 w-5 text-primary" />
                  {t("vendor.tabs.tests")}
                </h2>
                <div className="mt-4 rounded-2xl border border-border/70 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-black">
                    <FilePlus2 className="h-4 w-4 text-primary" />
                    {t("lab.addTest")}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("lab.testName")} *</Label>
                      <Input value={tForm.name} onChange={(e) => setTForm({ ...tForm, name: e.target.value })} className="rounded-xl" />
                    </label>
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("lab.resultTime")}</Label>
                      <Input value={tForm.resultTime} onChange={(e) => setTForm({ ...tForm, resultTime: e.target.value })} className="rounded-xl" />
                    </label>
                    <label className="block sm:col-span-2">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("lab.testDescription")}</Label>
                      <Textarea value={tForm.description} onChange={(e) => setTForm({ ...tForm, description: e.target.value })} className="rounded-xl" rows={2} />
                    </label>
                    <label className="block">
                      <Label className="mb-1 text-xs font-bold text-muted-foreground">{t("pharm.price")} ({t("common.currency")}) *</Label>
                      <Input dir="ltr" type="number" className="rounded-xl text-end" value={tForm.price} onChange={(e) => setTForm({ ...tForm, price: e.target.value })} />
                    </label>
                  </div>
                  <Button className="mt-3 rounded-full" size="sm" disabled={testBusy} onClick={saveTest}>
                    {testBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {t("admin.add")}
                  </Button>
                </div>
                <div className="mt-4 space-y-2">
                  {myTests === undefined ? (
                    <Skeleton className="h-16 rounded-2xl" />
                  ) : myTests.length === 0 ? (
                    <p className="rounded-2xl bg-secondary/50 px-4 py-8 text-center text-sm text-muted-foreground">
                      {t("lab.tests.empty")}
                    </p>
                  ) : (
                    myTests.map((test) => (
                      <div key={test._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 font-black">
                            {test.name}
                            {!test.isActive && (
                              <Badge variant="outline" className="rounded-full text-muted-foreground">{t("admin.hide")}</Badge>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                            {test.description ? `${test.description} · ` : ""}
                            {test.resultTime ? t("lab.resultTime") + ": " + test.resultTime : ""}
                          </p>
                        </div>
                        <p className="font-black text-primary">{formatPrice(test.price, lang, t)}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          disabled={busy === `tt-${test._id}`}
                          onClick={() =>
                            run(
                              `tt-${test._id}`,
                              () => updateTest({ testId: test._id, isActive: !test.isActive }),
                              t("vendor.saved"),
                            )
                          }
                        >
                          {t(test.isActive ? "admin.hide" : "admin.show")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="rounded-full text-destructive"
                          disabled={busy === `dt-${test._id}`}
                          onClick={() => run(`dt-${test._id}`, () => deleteTest({ testId: test._id }), t("admin.delete"))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {tab === "bookings" && !isPharmacy && (
              <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
                <h2 className="flex items-center gap-2 text-lg font-black">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  {t("vendor.tabs.bookings")}
                </h2>
                <div className="mt-4 space-y-3">
                  {bookings === undefined ? (
                    <Skeleton className="h-24 rounded-2xl" />
                  ) : bookings.length === 0 ? (
                    <p className="rounded-2xl bg-secondary/50 px-4 py-10 text-center text-sm text-muted-foreground">
                      {t("lab.bookings.empty")}
                    </p>
                  ) : (
                    bookings.map((b) => (
                      <div key={b._id} className="rounded-2xl border border-border/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="font-black">{b.testName}</p>
                            <StatusBadge status={b.status} />
                          </div>
                          <p className="font-black text-primary">{formatPrice(b.price, lang, t)}</p>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-muted-foreground">
                          {b.patientName} {b.patientPhone ? `· ${b.patientPhone}` : ""} · {formatDate(b.date, lang)}
                          {b.startTime ? ` · ${formatTime(b.startTime, lang, t)}` : ""} · {b.bookingNumber}
                        </p>
                        {b.patientNote && <p className="mt-2 rounded-xl bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">{b.patientNote}</p>}
                        {BOOKING_NEXT[b.status]?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                            {BOOKING_NEXT[b.status].map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant={s === "cancelled" ? "destructive" : "default"}
                                className="rounded-full"
                                disabled={busy === `bs-${b._id}-${s}`}
                                onClick={() =>
                                  run(
                                    `bs-${b._id}-${s}`,
                                    () =>
                                      updateBookingStatus({
                                        bookingId: b._id,
                                        status: s as "confirmed" | "sample_collected" | "processing" | "completed" | "cancelled",
                                      }),
                                    t("vendor.saved"),
                                  )
                                }
                              >
                                {t(`lab.status.${s}`)}
                              </Button>
                            ))}
                          </div>
                        )}
                        {(b.status === "processing" || b.status === "completed") && (
                          <div className="mt-3 border-t border-border/60 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Button variant="outline" size="sm" className="rounded-full" onClick={() => setResultFor(b._id)}>
                                <Upload className="h-4 w-4" />
                                {t("lab.uploadResult")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="rounded-full"
                                disabled={resultsLoading === b._id}
                                onClick={() => toggleResults(b._id)}
                              >
                                {resultsLoading === b._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                                {t("lab.viewResults")} ({b.resultCount})
                              </Button>
                            </div>
                            {resultFor === b._id && (
                              <div className="mt-3 rounded-2xl bg-secondary/40 p-3">
                                <Label className="mb-1 block text-xs font-bold text-muted-foreground">{t("lab.resultNotes")}</Label>
                                <Input value={resultNotes} onChange={(e) => setResultNotes(e.target.value)} className="rounded-xl" />
                                <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
                                  {resultBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                  {t("lab.resultFile")}
                                  <input
                                    type="file"
                                    accept="application/pdf,image/*"
                                    className="hidden"
                                    disabled={resultBusy}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) uploadResultFile(b._id, f);
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                            {resultsByBooking[b._id]?.length > 0 && (
                              <div className="mt-3 space-y-1.5">
                                {resultsByBooking[b._id].map((r) => (
                                  <div key={r._id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-sm">
                                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                                      <FileText className="h-4 w-4 shrink-0 text-primary" />
                                      <span className="truncate">{r.fileName ?? t("lab.results.file")}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 rounded-full"
                                        disabled={busy === `result-${r._id}`}
                                        onClick={() => openResult(r._id)}
                                      >
                                        <Download className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 rounded-full text-destructive"
                                        disabled={busy === `dr-${r._id}`}
                                        onClick={() =>
                                          run(`dr-${r._id}`, () => deleteResult({ resultId: r._id }), t("admin.delete"))
                                        }
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {tab === "results" && !isPharmacy && (
              <Card className="mt-4 rounded-3xl border-border/70 p-6 shadow-soft">
                <h2 className="flex items-center gap-2 text-lg font-black">
                  <FileText className="h-5 w-5 text-primary" />
                  {t("vendor.tabs.results")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{t("lab.results.privacy")}</p>
                <div className="mt-4 space-y-3">
                  {bookings === undefined ? (
                    <Skeleton className="h-24 rounded-2xl" />
                  ) : bookings.length === 0 ? (
                    <p className="rounded-2xl bg-secondary/50 px-4 py-10 text-center text-sm text-muted-foreground">
                      {t("lab.bookings.empty")}
                    </p>
                  ) : (
                    bookings.map((b) => (
                      <div key={b._id} className="rounded-2xl border border-border/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="font-black">{b.testName}</p>
                            <StatusBadge status={b.status} />
                          </div>
                          <p className="text-xs font-semibold text-muted-foreground">{b.bookingNumber}</p>
                        </div>
                        {(b.status === "processing" || b.status === "completed") && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setResultFor(b._id)}>
                              <Upload className="h-4 w-4" />
                              {t("lab.uploadResult")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="rounded-full"
                              disabled={resultsLoading === b._id}
                              onClick={() => toggleResults(b._id)}
                            >
                              {resultsLoading === b._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                              {t("lab.viewResults")} ({b.resultCount})
                            </Button>
                          </div>
                        )}
                        {resultFor === b._id && (
                          <div className="mt-3 rounded-2xl bg-secondary/40 p-3">
                            <Label className="mb-1 block text-xs font-bold text-muted-foreground">{t("lab.resultNotes")}</Label>
                            <Input value={resultNotes} onChange={(e) => setResultNotes(e.target.value)} className="rounded-xl" />
                            <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
                              {resultBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                              {t("lab.resultFile")}
                              <input
                                type="file"
                                accept="application/pdf,image/*"
                                className="hidden"
                                disabled={resultBusy}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) uploadResultFile(b._id, f);
                                }}
                              />
                            </label>
                          </div>
                        )}
                        {resultsByBooking[b._id]?.length > 0 && (
                          <div className="mt-3 space-y-1.5">
                            {resultsByBooking[b._id].map((r) => (
                              <div key={r._id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-sm">
                                <span className="flex min-w-0 items-center gap-2 font-semibold">
                                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                                  <span className="truncate">{r.fileName ?? t("lab.results.file")}</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    disabled={busy === `result-${r._id}`}
                                    onClick={() => openResult(r._id)}
                                  >
                                    <Download className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full text-destructive"
                                    disabled={busy === `dr-${r._id}`}
                                    onClick={() =>
                                      run(`dr-${r._id}`, () => deleteResult({ resultId: r._id }), t("admin.delete"))
                                    }
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}
