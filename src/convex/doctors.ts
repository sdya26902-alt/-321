import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { requireRole, requireUser, weekdayOf, dateInDays } from "./lib/helpers";
import { getEffectiveWorkingDays } from "./slots";
import { ACCOUNT_STATUS, APPROVAL_STATUS, ROLES } from "./schema";

export type SpecialtyText = { ar: string; en: string; ku: string };
export type AreaText = { ar: string; en: string; ku: string };

export type DoctorSearchResult = {
  doctorId: Doc<"doctors">["_id"];
  doctorName: string;
  gender: "male" | "female";
  photoUrl?: string;
  rating: number;
  ratingCount: number;
  isFeatured: boolean;
  yearsExperience?: number;
  specialtyId: Doc<"specialties">["_id"];
  specialty: SpecialtyText;
  clinicId: Doc<"clinics">["_id"];
  clinicName: string;
  address?: string;
  area?: AreaText | null;
  governorate?: AreaText | null;
  fee: number;
  isVerified: boolean;
  lat?: number;
  lng?: number;
  availableOn?: boolean;
  bio?: string;
};

async function doctorResult(
  ctx: QueryCtx,
  doctor: Doc<"doctors">,
  clinic: Doc<"clinics">,
  opts?: { date?: string },
): Promise<DoctorSearchResult> {
  const specialty = await ctx.db.get(doctor.specialtyId);
  const area = clinic.areaId ? await ctx.db.get(clinic.areaId) : null;
  const governorate = area ? await ctx.db.get(area.governorateId) : null;
  let availableOn: boolean | undefined;
  if (opts?.date) {
    const days = await getEffectiveWorkingDays(ctx, clinic._id);
    availableOn = days.includes(weekdayOf(opts.date));
  }
  return {
    doctorId: doctor._id,
    doctorName: doctor.fullName,
    gender: doctor.gender,
    photoUrl: doctor.photoUrl,
    rating: doctor.rating,
    ratingCount: doctor.ratingCount,
    isFeatured: doctor.isFeatured,
    yearsExperience: doctor.yearsExperience,
    specialtyId: doctor.specialtyId,
    specialty: specialty
      ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
      : { ar: "", en: "", ku: "" },
    clinicId: clinic._id,
    clinicName: clinic.name,
    address: clinic.address,
    area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
    governorate: governorate
      ? { ar: governorate.nameAr, en: governorate.nameEn, ku: governorate.nameKu }
      : null,
    fee: clinic.consultationFee,
    isVerified: clinic.isVerified,
    lat: clinic.lat,
    lng: clinic.lng,
    availableOn,
    bio: doctor.bio,
  };
}

/** Public doctor search with the patient-facing filters. */
export const search = query({
  args: {
    specialtyId: v.optional(v.id("specialties")),
    governorateId: v.optional(v.id("governorates")),
    areaId: v.optional(v.id("areas")),
    gender: v.optional(v.union(v.literal("male"), v.literal("female"))),
    minRating: v.optional(v.number()),
    maxFee: v.optional(v.number()),
    availableOn: v.optional(v.string()), // "yyyy-mm-dd"
    query: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const doctors = await ctx.db
      .query("doctors")
      .withIndex("by_status", (q) => q.eq("status", APPROVAL_STATUS.APPROVED))
      .collect();

    const results: DoctorSearchResult[] = [];
    for (const d of doctors) {
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic === null || clinic.status !== APPROVAL_STATUS.APPROVED) continue;
      const user = await ctx.db.get(d.userId);
      if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) continue;

      if (args.specialtyId && d.specialtyId !== args.specialtyId) continue;
      if (args.gender && d.gender !== args.gender) continue;
      if (args.minRating && d.rating < args.minRating) continue;
      if (args.maxFee && clinic.consultationFee > args.maxFee) continue;

      if (args.areaId) {
        if (clinic.areaId !== args.areaId) continue;
      } else if (args.governorateId) {
        const area = clinic.areaId ? await ctx.db.get(clinic.areaId) : null;
        if (area === null || area.governorateId !== args.governorateId) continue;
      }

      if (args.query) {
        const q = args.query.trim().toLowerCase();
        const nameMatch =
          d.fullName.toLowerCase().includes(q) ||
          clinic.name.toLowerCase().includes(q);
        if (!nameMatch) continue;
      }

      if (args.availableOn) {
        const wd = weekdayOf(args.availableOn);
        const days = await getEffectiveWorkingDays(ctx, clinic._id);
        if (!days.includes(wd)) continue;
      }

      results.push(
        await doctorResult(ctx, d, clinic, { date: args.availableOn }),
      );
    }

    results.sort((a, b) => {
      if (b.isFeatured !== a.isFeatured) return b.isFeatured ? 1 : -1;
      return b.rating - a.rating;
    });
    return results;
  },
});

/** Featured doctors for the landing page. */
export const featured = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 6 }) => {
    const doctors = await ctx.db
      .query("doctors")
      .withIndex("by_status", (q) => q.eq("status", APPROVAL_STATUS.APPROVED))
      .collect();

    const rows: DoctorSearchResult[] = [];
    for (const d of doctors) {
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic === null || clinic.status !== APPROVAL_STATUS.APPROVED) continue;
      const user = await ctx.db.get(d.userId);
      if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) continue;
      rows.push(await doctorResult(ctx, d, clinic));
    }
    rows.sort((a, b) => {
      if (b.isFeatured !== a.isFeatured) return b.isFeatured ? 1 : -1;
      return b.rating - a.rating;
    });
    return rows.slice(0, limit);
  },
});

/** Full public doctor profile page payload. */
export const getProfile = query({
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, { doctorId }) => {
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .first();
    if (clinic === null) throw new ConvexError("not_found");

    const specialty = await ctx.db.get(doctor.specialtyId);
    const area = clinic.areaId ? await ctx.db.get(clinic.areaId) : null;
    const governorate = area ? await ctx.db.get(area.governorateId) : null;
    const user = await ctx.db.get(doctor.userId);

    // Approved doctors are public; owners may preview their own pending card.
    // Suspended doctors are never publicly viewable.
    const viewer = await requireUser(ctx).catch(() => null);
    const isOwner = viewer !== null && viewer.user._id === doctor.userId;
    if (doctor.status === "suspended" && !isOwner) {
      throw new ConvexError("not_authorized");
    }
    if (clinic.status !== APPROVAL_STATUS.APPROVED && !isOwner) {
      throw new ConvexError("not_authorized");
    }

    return {
      doctor: {
        _id: doctor._id,
        fullName: doctor.fullName,
        gender: doctor.gender,
        bio: doctor.bio,
        photoUrl: doctor.photoUrl,
        yearsExperience: doctor.yearsExperience,
        registrationNumber: doctor.registrationNumber,
        rating: doctor.rating,
        ratingCount: doctor.ratingCount,
        isFeatured: doctor.isFeatured,
        status: doctor.status,
        createdAt: doctor.createdAt,
      },
      clinic: {
        _id: clinic._id,
        name: clinic.name,
        phone: clinic.phone,
        whatsapp: clinic.whatsapp,
        address: clinic.address,
        lat: clinic.lat,
        lng: clinic.lng,
        description: clinic.description,
        consultationFee: clinic.consultationFee,
        workingDays: clinic.workingDays,
        workStart: clinic.workStart,
        workEnd: clinic.workEnd,
        slotDurationMinutes: clinic.slotDurationMinutes,
        maxPerSlot: clinic.maxPerSlot,
        status: clinic.status,
        isVerified: clinic.isVerified,
        isFeatured: clinic.isFeatured,
      },
      specialty: specialty
        ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
        : null,
      area: area
        ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu }
        : null,
      governorate: governorate
        ? { ar: governorate.nameAr, en: governorate.nameEn, ku: governorate.nameKu }
        : null,
      ownerUserId: doctor.userId,
      isSuspended: user?.status === ACCOUNT_STATUS.SUSPENDED,
    };
  },
});

/** The signed-in doctor's own profile + clinic (for the doctor app). */
export const myProfile = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) return null;
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    const specialty = await ctx.db.get(doctor.specialtyId);
    const availability =
      clinic === null
        ? []
        : await ctx.db
            .query("doctor_availability")
            .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
            .collect();
    return {
      user: auth.user,
      doctor,
      clinic,
      specialty: specialty
        ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
        : null,
      availability,
    };
  },
});

/** Doctor registration — creates a pending doctor + clinic for admin review. */
export const register = mutation({
  args: {
    fullName: v.string(),
    gender: v.union(v.literal("male"), v.literal("female")),
    specialtyId: v.id("specialties"),
    bio: v.optional(v.string()),
    yearsExperience: v.optional(v.number()),
    registrationNumber: v.optional(v.string()),
    clinicName: v.string(),
    clinicPhone: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
    description: v.optional(v.string()),
    consultationFee: v.number(),
    workingDays: v.array(v.number()),
    workStart: v.string(),
    workEnd: v.string(),
    slotDurationMinutes: v.number(),
    maxPerSlot: v.optional(v.number()),
    maxPerDay: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    if (args.fullName.trim().length < 3) throw new ConvexError("invalid_input");
    if (args.clinicName.trim().length < 2) throw new ConvexError("invalid_input");
    if (args.consultationFee < 0) throw new ConvexError("invalid_input");
    if (args.workingDays.length === 0) throw new ConvexError("invalid_input");
    if (args.slotDurationMinutes < 10) throw new ConvexError("invalid_input");

    const existing = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (existing !== null) throw new ConvexError("already_doctor");

    const now = Date.now();
    const doctorId = await ctx.db.insert("doctors", {
      userId: auth.user._id,
      specialtyId: args.specialtyId,
      fullName: args.fullName.trim(),
      gender: args.gender,
      bio: args.bio?.trim() || undefined,
      yearsExperience: args.yearsExperience,
      registrationNumber: args.registrationNumber?.trim() || undefined,
      status: APPROVAL_STATUS.PENDING,
      rating: 0,
      ratingCount: 0,
      isFeatured: false,
      createdAt: now,
    });

    await ctx.db.insert("clinics", {
      doctorId,
      name: args.clinicName.trim(),
      phone: args.clinicPhone?.trim() || undefined,
      address: args.address?.trim() || undefined,
      areaId: args.areaId,
      description: args.description?.trim() || undefined,
      consultationFee: args.consultationFee,
      workingDays: args.workingDays,
      workStart: args.workStart,
      workEnd: args.workEnd,
      slotDurationMinutes: args.slotDurationMinutes,
      maxPerSlot: args.maxPerSlot ?? 1,
      maxPerDay: args.maxPerDay ?? 0,
      status: APPROVAL_STATUS.PENDING,
      isVerified: false,
      isFeatured: false,
      createdAt: now,
    });

    await ctx.db.patch(auth.user._id, {
      role: ROLES.DOCTOR,
      name: args.fullName.trim(),
      fullName: args.fullName.trim(),
    });
    return { doctorId };
  },
});

export const updateMyProfile = mutation({
  args: {
    fullName: v.optional(v.string()),
    bio: v.optional(v.string()),
    yearsExperience: v.optional(v.number()),
    registrationNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const patch: Record<string, unknown> = {};
    if (args.fullName !== undefined && args.fullName.trim().length >= 3) {
      patch.fullName = args.fullName.trim();
      await ctx.db.patch(auth.user._id, {
        name: args.fullName.trim(),
        fullName: args.fullName.trim(),
      });
    }
    if (args.bio !== undefined) patch.bio = args.bio.trim() || undefined;
    if (args.yearsExperience !== undefined)
      patch.yearsExperience = args.yearsExperience;
    if (args.registrationNumber !== undefined)
      patch.registrationNumber = args.registrationNumber.trim() || undefined;
    patch.updatedAt = Date.now();
    await ctx.db.patch(doctor._id, patch);
    return { ok: true };
  },
});

export const updateClinic = mutation({
  args: {
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    description: v.optional(v.string()),
    consultationFee: v.optional(v.number()),
    workingDays: v.optional(v.array(v.number())),
    workStart: v.optional(v.string()),
    workEnd: v.optional(v.string()),
    slotDurationMinutes: v.optional(v.number()),
    maxPerSlot: v.optional(v.number()),
    maxPerDay: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null) throw new ConvexError("not_found");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined && args.name.trim().length >= 2)
      patch.name = args.name.trim();
    if (args.phone !== undefined) patch.phone = args.phone.trim() || undefined;
    if (args.whatsapp !== undefined)
      patch.whatsapp = args.whatsapp.trim() || undefined;
    if (args.address !== undefined)
      patch.address = args.address.trim() || undefined;
    if (args.areaId !== undefined) patch.areaId = args.areaId;
    if (args.lat !== undefined) patch.lat = args.lat;
    if (args.lng !== undefined) patch.lng = args.lng;
    if (args.description !== undefined)
      patch.description = args.description.trim() || undefined;
    if (args.consultationFee !== undefined && args.consultationFee >= 0)
      patch.consultationFee = args.consultationFee;
    if (args.workingDays !== undefined && args.workingDays.length > 0)
      patch.workingDays = args.workingDays;
    if (args.workStart !== undefined) patch.workStart = args.workStart;
    if (args.workEnd !== undefined) patch.workEnd = args.workEnd;
    if (args.slotDurationMinutes !== undefined && args.slotDurationMinutes >= 10)
      patch.slotDurationMinutes = args.slotDurationMinutes;
    if (args.maxPerSlot !== undefined && args.maxPerSlot >= 1)
      patch.maxPerSlot = args.maxPerSlot;
    if (args.maxPerDay !== undefined && args.maxPerDay >= 0)
      patch.maxPerDay = args.maxPerDay;
    patch.updatedAt = Date.now();
    await ctx.db.patch(clinic._id, patch);
    return { ok: true };
  },
});

export const getUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, [ROLES.DOCTOR]);
    return await ctx.storage.generateUploadUrl();
  },
});

export const setPhoto = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const url = await ctx.storage.getUrl(storageId);
    if (url === null) throw new ConvexError("not_found");
    await ctx.db.patch(doctor._id, { photoUrl: url, updatedAt: Date.now() });
    await ctx.db.patch(auth.user._id, { image: url });
    return { url };
  },
});

/** Replace the weekly availability template; regenerates future slots lazily. */
export const updateAvailability = mutation({
  args: {
    rows: v.array(
      v.object({
        dayOfWeek: v.number(),
        startTime: v.string(),
        endTime: v.string(),
        isActive: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, { rows }) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null) throw new ConvexError("not_found");

    for (const row of rows) {
      if (row.dayOfWeek < 0 || row.dayOfWeek > 6)
        throw new ConvexError("invalid_input");
      if (row.startTime >= row.endTime) throw new ConvexError("invalid_input");
    }

    const existing = await ctx.db
      .query("doctor_availability")
      .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
      .collect();
    for (const row of existing) await ctx.db.delete(row._id);
    for (const row of rows) {
      await ctx.db.insert("doctor_availability", {
        clinicId: clinic._id,
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        isActive: row.isActive,
        createdAt: Date.now(),
      });
    }

    // Remove unbooked future slots so they regenerate with the new schedule.
    const today = dateInDays(0);
    const futureSlots = await ctx.db
      .query("appointment_slots")
      .filter((q) =>
        q.and(
          q.eq(q.field("clinicId"), clinic._id),
          q.gte(q.field("date"), today),
          q.eq(q.field("status"), "available"),
        ),
      )
      .collect();
    for (const slot of futureSlots) await ctx.db.delete(slot._id);
    return { ok: true };
  },
});

/** Revenue overview for the doctor's clinic. */
export const revenue = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .first();
    if (clinic === null) return null;

    const appointments = await ctx.db
      .query("appointments")
      .withIndex("by_clinic", (q) => q.eq("clinicId", clinic._id))
      .collect();

    const completed = appointments.filter((a) => a.status === "completed");
    const totalRevenue = completed.reduce((sum, a) => sum + a.fee, 0);
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthly = completed.filter((a) => a.date.startsWith(monthKey));
    const monthlyRevenue = monthly.reduce((sum, a) => sum + a.fee, 0);

    // Treat legacy paid_at_clinic/paid_online values as paid too.
    const isPaid = (s: string) =>
      s === "paid" || s === "paid_at_clinic" || s === "paid_online";
    const paidCount = completed.filter((a) => isPaid(a.paymentStatus)).length;
    const unpaid = completed.filter((a) => a.paymentStatus === "unpaid").length;
    const pending = completed.filter((a) => a.paymentStatus === "pending").length;

    // Last 6 months totals for the chart
    const byMonth: {
      key: string;
      label: string;
      amount: number;
      count: number;
    }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const monthApps = completed.filter((a) => a.date.startsWith(key));
      byMonth.push({
        key,
        label: key,
        amount: monthApps.reduce((s, a) => s + a.fee, 0),
        count: monthApps.length,
      });
    }

    return {
      totalRevenue,
      monthlyRevenue,
      totalCompleted: completed.length,
      monthlyCount: monthly.length,
      paidCount,
      unpaid,
      pending,
      byMonth,
      recent: appointments
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 10)
        .map((a) => ({
          _id: a._id,
          bookingNumber: a.bookingNumber,
          date: a.date,
          startTime: a.startTime,
          status: a.status,
          paymentStatus: a.paymentStatus,
          fee: a.fee,
        })),
    };
  },
});
