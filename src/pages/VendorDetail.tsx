// Public vendor detail page (patient view) — approved pharmacy/laboratory
// with products (pharmacy) or tests (lab) + booking/ordering flows.
import { InitialsAvatar } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { errorCode, ERROR_KEYS } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateShort, formatPrice, formatTime, weekdayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  BadgeCheck,
  Banknote,
  CalendarCheck2,
  Clock,
  FileUp,
  FlaskConical,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Phone,
  Pill,
  Plus,
  SearchX,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

function whatsappLink(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "").replace(/^0/, "");
  return `https://wa.me/964${digits}`;
}

type CartItem = {
  productId: string;
  quantity: number;
  prescriptionStorageId?: string;
  prescriptionFileName?: string;
};

function nextDates(count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }
  return out;
}

const TIME_PRESETS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"];

export default function VendorDetail() {
  const { t, lang, pick } = useI18n();
  const navigate = useNavigate();
  const { kind = "", id = "" } = useParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const validKind = kind === "pharmacy" || kind === "laboratory";
  const vendor = useQuery(
    api.vendors.get,
    validKind
      ? {
          kind: kind as "pharmacy" | "laboratory",
          id: id as Id<"pharmacies"> & Id<"laboratories">,
        }
      : "skip",
  );
  const products = useQuery(
    api.pharmacy.listProducts,
    kind === "pharmacy" && id ? { pharmacyId: id as Id<"pharmacies"> } : "skip",
  );
  const tests = useQuery(
    api.laboratory.listTests,
    kind === "laboratory" && id ? { laboratoryId: id as Id<"laboratories"> } : "skip",
  );

  const getUploadUrl = useMutation(api.pharmacy.getUploadUrl);
  const createOrder = useMutation(api.pharmacy.createOrder);
  const bookLabTest = useMutation(api.laboratory.book);

  // Cart (client-side; order is created server-side at checkout)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [note, setNote] = useState("");
  const [uploadingRx, setUploadingRx] = useState<{ productId: string; fileName: string } | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Lab booking state
  const [bookingTest, setBookingTest] = useState<Id<"lab_tests"> | null>(null);
  const [labDate, setLabDate] = useState<string | null>(null);
  const [labTime, setLabTime] = useState<string>("");
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const dates = useMemo(() => nextDates(14), []);
  const isPharmacy = validKind && kind === "pharmacy";

  const addToCart = (productId: string) =>
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId);
      if (existing) return prev.map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { productId, quantity: 1 }];
    });

  const changeQty = (productId: string, delta: number) =>
    setCart((prev) =>
      prev
        .map((c) => (c.productId === productId ? { ...c, quantity: Math.max(1, c.quantity + delta) } : c))
        .filter((c) => c.quantity > 0),
    );

  const removeItem = (productId: string) => setCart((prev) => prev.filter((c) => c.productId !== productId));

  const cartDetails = (cart as CartItem[])
    .map((c) => {
      const p = products?.find((pp) => pp._id === c.productId);
      return p ? { ...c, product: p } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const cartTotal = cartDetails.reduce((s, c) => s + c.product.price * c.quantity, 0);
  const missingRx = cartDetails.filter((c) => c.product.requiresPrescription && !c.prescriptionStorageId);

  const uploadPrescription = async (productId: string, file: File) => {
    setUploadingRx({ productId, fileName: file.name });
    try {
      const uploadUrl = await getUploadUrl();
      const response = await fetch(uploadUrl, { method: "POST", body: file });
      if (!response.ok) throw new Error("upload failed");
      const { storageId } = (await response.json()) as { storageId: string };
      setCart((prev) =>
        prev.map((c) =>
          c.productId === productId ? { ...c, prescriptionStorageId: storageId, prescriptionFileName: file.name } : c,
        ),
      );
      toast.success(t("orders.prescriptionUploaded"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setUploadingRx(null);
    }
  };

  const checkout = async () => {
    if (!isAuthenticated) {
      navigate(`/auth?returnTo=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (missingRx.length > 0) {
      toast.error(t("orders.rxRequired"));
      return;
    }
    setSubmittingOrder(true);
    try {
      const result = await createOrder({
        pharmacyId: id as Id<"pharmacies">,
        items: cartDetails.map((c) => ({
          productId: c.product._id,
          quantity: c.quantity,
          prescriptionStorageId: c.prescriptionStorageId as Id<"_storage"> | undefined,
          prescriptionFileName: c.prescriptionFileName,
        })),
        note: note.trim() || undefined,
      });
      setCart([]);
      setNote("");
      toast.success(`${t("orders.created")} ${result.orderNumber ?? ""}`);
      navigate("/orders");
    } catch (err) {
      const code = errorCode(err);
      toast.error(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setSubmittingOrder(false);
    }
  };

  const confirmLabBooking = async () => {
    if (!isAuthenticated) {
      navigate(`/auth?returnTo=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (bookingTest === null || !labDate) return;
    setSubmittingBooking(true);
    try {
      await bookLabTest({
        testId: bookingTest,
        date: labDate,
        startTime: labTime || undefined,
      });
      setBookingTest(null);
      setLabDate(null);
      setLabTime("");
      toast.success(t("lab.book.success"));
      navigate("/lab-bookings");
    } catch (err) {
      const code = errorCode(err);
      toast.error(code && ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t("common.error"));
    } finally {
      setSubmittingBooking(false);
    }
  };

  if (!validKind || vendor === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <SearchX className="h-10 w-10 text-muted-foreground/50" />
          <p className="text-base font-black">{t("dir.notFound")}</p>
          <p className="text-sm text-muted-foreground">{t("dir.notFound.sub")}</p>
          <Button asChild className="mt-2 rounded-full">
            <Link to="/directory">{t("dir.backToDirectory")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (vendor === undefined || (isPharmacy && products === undefined) || (!isPharmacy && tests === undefined)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="mt-6 h-64 rounded-3xl" />
      </div>
    );
  }

  const wa = whatsappLink(vendor.whatsapp ?? vendor.phone);
  const location = [vendor.area ? pick(vendor.area) : "", vendor.governorate ? pick(vendor.governorate) : ""]
    .filter(Boolean)
    .join(" — ");
  const mapQuery = [vendor.address, vendor.area ? pick(vendor.area) : "الموصل", "العراق"]
    .filter(Boolean)
    .join("، ");
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link
        to={`/directory${isPharmacy ? "?kind=pharmacy" : "?kind=laboratory"}`}
        className="mb-4 inline-block text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        ← {t("dir.title")}
      </Link>

      {/* Header card */}
      <Card className="overflow-hidden rounded-3xl border-border/70 shadow-soft">
        <div className={isPharmacy ? "h-20 bg-gradient-to-l from-emerald-700 to-emerald-500" : "h-20 bg-gradient-to-l from-sky-700 to-sky-500"} />
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
          <InitialsAvatar name={vendor.name} className="-mt-10 h-24 w-24 rounded-3xl border-4 border-card shadow-lift" textClassName="text-2xl" />
          <div className="flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black">{vendor.name}</h1>
              {vendor.isVerified && (
                <Badge className="rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {t("dir.verified")}
                </Badge>
              )}
            </div>
            <p className="mt-1 flex items-center gap-1.5 font-semibold text-primary">
              {isPharmacy ? <Pill className="h-4 w-4" /> : <FlaskConical className="h-4 w-4" />}
              {t(isPharmacy ? "dir.pharmacy" : "dir.laboratory")}
            </p>
            {location && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4 shrink-0 text-primary/70" />
                {location}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Info + contact */}
      <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-black">
          <MapPin className="h-5 w-5 text-primary" />
          {t("dir.location")}
        </h2>
        <div className="space-y-3 text-sm">
          <p className="leading-relaxed text-muted-foreground">
            <span className="me-1 font-bold text-foreground">{t("dir.address")}:</span>
            {vendor.address ?? "—"}
          </p>
          {location && (
            <p className="leading-relaxed text-muted-foreground">
              <span className="me-1 font-bold text-foreground">{t("dir.area")}:</span>
              {location}
            </p>
          )}
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="outline" className="flex-1 rounded-full">
            <a href={mapUrl} target="_blank" rel="noreferrer">
              <Navigation className="h-4 w-4" />
              {t("dir.openMap")}
            </a>
          </Button>
          {vendor.phone && (
            <Button asChild variant="outline" className="flex-1 rounded-full">
              <a href={`tel:${vendor.phone}`} dir="ltr">
                <Phone className="h-4 w-4" />
                {vendor.phone}
              </a>
            </Button>
          )}
          {wa && (
            <Button asChild className="flex-1 rounded-full">
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircle className="h-4 w-4" />
                {t("dir.whatsapp")}
              </a>
            </Button>
          )}
        </div>
      </Card>

      {isPharmacy ? (
        /* ---------- Pharmacy: products + cart ---------- */
        <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-black">
              <Pill className="h-5 w-5 text-primary" />
              {t("pharm.products")}
            </h2>
            {cartDetails.length > 0 && (
              <Badge className="rounded-full bg-primary text-primary-foreground">
                <ShoppingCart className="h-3 w-3" />
                {cartDetails.reduce((s, c) => s + c.quantity, 0)}
              </Badge>
            )}
          </div>

          {!products || products.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-secondary/50 px-4 py-10 text-center text-sm text-muted-foreground">
              {t("pharm.products.empty")}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {products.map((p) => (
                <div key={p._id} className="flex flex-col rounded-2xl border border-border/70 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-black leading-snug">{p.name}</p>
                      {p.category && <p className="mt-0.5 text-xs font-bold text-muted-foreground">{p.category}</p>}
                    </div>
                    <p className="shrink-0 text-sm font-black text-primary">{formatPrice(p.price, lang, t)}</p>
                  </div>
                  {p.description && <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-muted-foreground">{p.description}</p>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                    <span className="text-[11px] font-bold text-muted-foreground">
                      {p.quantity > 0 ? `${t("pharm.inStock")} ${p.quantity}` : t("pharm.outOfStock")}
                    </span>
                    {p.requiresPrescription && (
                      <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        <Lock className="h-2.5 w-2.5" />
                        {t("pharm.rx")}
                      </span>
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="mt-3 w-full rounded-full"
                    disabled={p.quantity <= 0}
                    onClick={() => addToCart(p._id)}
                  >
                    <Plus className="h-4 w-4" />
                    {t("pharm.addToCart")}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Cart */}
          {cartDetails.length > 0 && (
            <div className="mt-6 rounded-2xl border border-primary/30 bg-primary/[0.03] p-4">
              <h3 className="flex items-center gap-2 text-sm font-black">
                <ShoppingCart className="h-4 w-4 text-primary" />
                {t("pharm.cart")}
              </h3>
              <div className="mt-3 space-y-2">
                {cartDetails.map((c) => (
                  <div key={c.productId} className="flex flex-wrap items-center gap-2 rounded-xl bg-background p-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{c.product.name}</p>
                      {c.product.requiresPrescription && (
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {c.prescriptionStorageId ? (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <FileUp className="h-2.5 w-2.5" />
                              {c.prescriptionFileName ?? t("orders.rxUploaded")}
                            </span>
                          ) : (
                            <>
                              <label className="cursor-pointer rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                {uploadingRx?.productId === c.productId ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  t("orders.uploadRx")
                                )}
                                <input
                                  type="file"
                                  accept="application/pdf,image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) uploadPrescription(c.productId, f);
                                  }}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="icon" className="h-7 w-7 rounded-full" onClick={() => changeQty(c.productId, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center text-sm font-black">{c.quantity}</span>
                      <Button variant="outline" size="icon" className="h-7 w-7 rounded-full" onClick={() => changeQty(c.productId, 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                    <p className="w-20 text-end text-sm font-black">{formatPrice(c.product.price * c.quantity, lang, t)}</p>
                    <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-destructive" onClick={() => removeItem(c.productId)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="mt-3">
                <Label className="mb-1 block text-xs font-bold text-muted-foreground">{t("booking.note.optional")}</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("pharm.orderNote")} className="rounded-xl" />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <span className="text-sm font-bold text-muted-foreground">{t("pharm.total")}</span>
                <span className="text-lg font-black text-primary">{formatPrice(cartTotal, lang, t)}</span>
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-xl bg-secondary/60 px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                <Banknote className="h-3.5 w-3.5" />
                {t("orders.codNote")}
              </div>
              {missingRx.length > 0 && (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                  {t("orders.rxRequired")}
                </p>
              )}
              <Button className="mt-3 w-full rounded-full" size="lg" disabled={submittingOrder || missingRx.length > 0} onClick={checkout}>
                {submittingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
                {t("orders.checkout")}
              </Button>
            </div>
          )}
        </Card>
      ) : (
        /* ---------- Laboratory: tests + booking ---------- */
        <Card className="mt-6 rounded-3xl border-border/70 p-6 shadow-soft">
          <h2 className="flex items-center gap-2 text-lg font-black">
            <FlaskConical className="h-5 w-5 text-primary" />
            {t("lab.tests")}
          </h2>
          {!tests || tests.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-secondary/50 px-4 py-10 text-center text-sm text-muted-foreground">
              {t("lab.tests.empty")}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {tests.map((test) => (
                <div key={test._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-black leading-snug">{test.name}</p>
                    {test.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{test.description}</p>}
                    {test.resultTime && (
                      <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                        <Clock className="h-3 w-3 text-primary" />
                        {t("lab.resultTime")}: {test.resultTime}
                      </p>
                    )}
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-black text-primary">{formatPrice(test.price, lang, t)}</p>
                    <Button size="sm" className="mt-1 rounded-full" onClick={() => { setBookingTest(test._id); setLabDate(null); }}>
                      <CalendarCheck2 className="h-4 w-4" />
                      {t("lab.bookNow")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Booking modal */}
          {bookingTest !== null && (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
              <div className="w-full max-w-md rounded-3xl border border-border bg-background p-6 shadow-2xl">
                <h3 className="text-lg font-black">{t("lab.book.title")}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {tests?.find((x) => x._id === bookingTest)?.name}
                </p>

                <p className="mb-2 mt-4 text-xs font-bold text-muted-foreground">{t("doctor.selectDate")}</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {dates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setLabDate(d)}
                      className={cn(
                        "flex min-w-[68px] shrink-0 flex-col items-center rounded-2xl border px-2.5 py-2 text-center transition-colors",
                        labDate === d ? "border-primary bg-primary text-primary-foreground" : "border-border/70 hover:border-primary/40",
                      )}
                    >
                      <span className="text-[10px] font-bold opacity-80">{weekdayLabel(new Date(`${d}T00:00:00`).getDay(), lang, t)}</span>
                      <span className="text-sm font-black">{formatDateShort(d, lang)}</span>
                    </button>
                  ))}
                </div>

                <p className="mb-2 mt-4 text-xs font-bold text-muted-foreground">{t("doctor.selectTime")} ({t("common.optional")})</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLabTime("")}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                      labTime === "" ? "border-primary bg-primary text-primary-foreground" : "border-border/70 text-muted-foreground",
                    )}
                  >
                    {t("lab.anyTime")}
                  </button>
                  {TIME_PRESETS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setLabTime(s)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                        labTime === s ? "border-primary bg-primary text-primary-foreground" : "border-border/70 text-muted-foreground",
                      )}
                    >
                      {formatTime(s, lang, t)}
                    </button>
                  ))}
                </div>

                <div className="mt-5 flex gap-2">
                  <Button className="flex-1 rounded-full" disabled={submittingBooking || labDate === null} onClick={confirmLabBooking}>
                    {submittingBooking ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarCheck2 className="h-4 w-4" />}
                    {t("booking.confirm")}
                  </Button>
                  <Button variant="outline" className="rounded-full" onClick={() => setBookingTest(null)}>
                    {t("common.back")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {!isAuthenticated && !authLoading && (
        <p className="mt-4 rounded-xl bg-secondary/50 px-3 py-2.5 text-xs font-semibold text-muted-foreground">
          {t("booking.signInRequired")}
        </p>
      )}
    </div>
  );
}
