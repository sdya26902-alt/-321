import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, GenericId, v } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { dateInDays, notify } from "./lib/helpers";
import {
  ACCOUNT_STATUS,
  APPROVAL_STATUS,
  NOTIFICATION_TYPE,
  ROLES,
} from "./schema";

async function requireAdmin(ctx: MutationCtx): Promise<GenericId<"users">> {
  const userId = await getAdminUserId(ctx);
  if (userId === null) throw new ConvexError("not_authorized");
  return userId;
}

async function getAdminUserId(ctx: MutationCtx): Promise<GenericId<"users"> | null> {
  const id = await getAuthUserId(ctx);
  if (id === null) return null;
  const user = await ctx.db.get(id);
  if (user === null || user.role !== ROLES.ADMIN) return null;
  const adminUser = await ctx.db
    .query("admin_users")
    .withIndex("by_user", (q) => q.eq("userId", id))
    .first();
  return adminUser !== null ? id : null;
}

/**
 * Read-only admin gate (queries cannot use requireAdmin's MutationCtx).
 * Every admin query below must pass this — otherwise any signed-in or
 * anonymous caller could read patient PII, revenue, reports, or audit logs.
 */
async function requireAdminQuery(ctx: QueryCtx): Promise<GenericId<"users">> {
  const id = await getAuthUserId(ctx);
  if (id === null) throw new ConvexError("not_authorized");
  const user = await ctx.db.get(id);
  if (user === null || user.role !== ROLES.ADMIN) {
    throw new ConvexError("not_authorized");
  }
  const adminUser = await ctx.db
    .query("admin_users")
    .withIndex("by_user", (q) => q.eq("userId", id))
    .first();
  if (adminUser === null) throw new ConvexError("not_authorized");
  return id;
}

async function audit(
  ctx: MutationCtx,
  adminId: GenericId<"users">,
  action: string,
  targetType: string,
  targetId: string,
  details?: string,
) {
  await ctx.db.insert("audit_logs", {
    adminId,
    action,
    targetType,
    targetId,
    details,
    createdAt: Date.now(),
  });
}

// ---------------------------------------------------------------------------
// Dashboard stats
// ---------------------------------------------------------------------------

export const stats = query({
  args: {},
  handler: async (ctx) => {
    await requireAdminQuery(ctx);
    const patients = await ctx.db
      .query("users")
      .withIndex("role", (q) => q.eq("role", ROLES.PATIENT))
      .collect();
    const doctors = await ctx.db.query("doctors").collect();
    const clinics = await ctx.db.query("clinics").collect();
    const appointments = await ctx.db.query("appointments").collect();
    const reviews = await ctx.db.query("reviews").collect();
    const reports = await ctx.db.query("reports").collect();
    const pharmacies = await ctx.db.query("pharmacies").collect();
    const laboratories = await ctx.db.query("laboratories").collect();
    const payments = await ctx.db.query("payments").collect();

    const completed = appointments.filter((a) => a.status === "completed");
    const revenue = completed.reduce((s, a) => s + a.fee, 0);
    const paidPayments = payments.filter((p) => p.status === "paid");

    // Appointments per day for the last 14 days.
    const today = dateInDays(0);
    const days: { key: string; count: number; completed: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      days.push({
        key,
        count: appointments.filter((a) => a.date === key).length,
        completed: appointments.filter(
          (a) => a.date === key && a.status === "completed",
        ).length,
      });
    }

    // Status distribution.
    const statusCounts = {
      pending: appointments.filter((a) => a.status === "pending").length,
      confirmed: appointments.filter((a) => a.status === "confirmed").length,
      completed: completed.length,
      cancelled: appointments.filter((a) => a.status === "cancelled").length,
      no_show: appointments.filter((a) => a.status === "no_show").length,
    };

    return {
      totalPatients: patients.length,
      totalDoctors: doctors.length,
      pendingDoctors: doctors.filter((d) => d.status === APPROVAL_STATUS.PENDING).length,
      pendingVerifications: doctors.filter((d) => d.status === APPROVAL_STATUS.PENDING).length,
      suspendedDoctors: doctors.filter((d) => d.status === "suspended").length,
      totalClinics: clinics.length,
      pendingClinics: clinics.filter((c) => c.status === APPROVAL_STATUS.PENDING).length,
      totalAppointments: appointments.length,
      completedAppointments: completed.length,
      cancelledAppointments: statusCounts.cancelled,
      totalRevenue: revenue,
      totalReviews: reviews.length,
      openReports: reports.filter((r) => r.status === "open").length,
      totalPharmacies: pharmacies.length,
      pendingPharmacies: pharmacies.filter((p) => p.status === APPROVAL_STATUS.PENDING).length,
      totalLaboratories: laboratories.length,
      pendingLaboratories: laboratories.filter((l) => l.status === APPROVAL_STATUS.PENDING).length,
      totalPayments: payments.length,
      paidRevenue: paidPayments.reduce((s, p) => s + p.amount, 0),
      totalProducts: (await ctx.db.query("pharmacy_products").collect()).length,
      totalOrders: (await ctx.db.query("orders").collect()).length,
      totalLabTests: (await ctx.db.query("lab_tests").collect()).length,
      totalLabBookings: (await ctx.db.query("lab_bookings").collect()).length,
      pendingLabBookings: (await ctx.db
        .query("lab_bookings")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .collect()).length,
      totalConsultations: (await ctx.db.query("consultations").collect()).length,
      days,
      statusCounts,
      avgRating:
        doctors.length > 0
          ? Math.round((doctors.reduce((s, d) => s + d.rating, 0) / doctors.length) * 10) / 10
          : 0,
    };
  },
});

export const activity = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 30 }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("audit_logs").order("desc").take(limit);
    const out = [];
    for (const r of rows) {
      const admin = r.adminId ? await ctx.db.get(r.adminId) : null;
      out.push({
        ...r,
        adminName: admin?.fullName ?? admin?.name ?? null,
      });
    }
    return out;
  },
});

// ---------------------------------------------------------------------------
// Doctors management
// ---------------------------------------------------------------------------

export const listDoctors = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
        v.literal("suspended"),
      ),
    ),
    query: v.optional(v.string()),
  },
  handler: async (ctx, { status, query: q }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("doctors").collect();
    const out = [];
    for (const d of rows) {
      if (status && d.status !== status) continue;
      if (q) {
        const needle = q.trim().toLowerCase();
        if (!d.fullName.toLowerCase().includes(needle)) continue;
      }
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q2) => q2.eq("doctorId", d._id))
        .first();
      const user = await ctx.db.get(d.userId);
      const specialty = await ctx.db.get(d.specialtyId);
      out.push({
        _id: d._id,
        fullName: d.fullName,
        gender: d.gender,
        status: d.status,
        specialty: specialty
          ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
          : null,
        rating: d.rating,
        ratingCount: d.ratingCount,
        isFeatured: d.isFeatured,
        isDemo: d.isDemo,
        createdAt: d.createdAt,
        clinicName: clinic?.name ?? null,
        clinicStatus: clinic?.status ?? null,
        isVerified: clinic?.isVerified ?? false,
        userStatus: user?.status ?? null,
        phone: user?.phone ?? null,
        userId: user?._id ?? null,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setDoctorApproval = mutation({
  args: {
    doctorId: v.id("doctors"),
    status: v.union(
      v.literal(APPROVAL_STATUS.APPROVED),
      v.literal(APPROVAL_STATUS.REJECTED),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { doctorId, status, reason }) => {
    const adminId = await requireAdmin(ctx);
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null) throw new ConvexError("not_found");
    await ctx.db.patch(doctorId, { status, rejectionReason: reason?.trim(), updatedAt: Date.now() });
    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .first();
    if (clinic !== null) await ctx.db.patch(clinic._id, { status, updatedAt: Date.now() });

    await notify(
      ctx,
      doctor.userId,
      status === APPROVAL_STATUS.APPROVED
        ? NOTIFICATION_TYPE.DOCTOR_APPROVED
        : NOTIFICATION_TYPE.SYSTEM,
      status === APPROVAL_STATUS.APPROVED
        ? {
            ar: "مبروك! تمت الموافقة على حسابك الطبي 🎉",
            en: "Congratulations! Your doctor account was approved 🎉",
            ku: "پیرۆزە! هەژماری پزیشکییەکەت پەسەندکرا 🎉",
          }
        : {
            ar: "عذراً، لم تتم الموافقة على طلب انضمامك",
            en: "Sorry, your doctor application was not approved",
            ku: "ببورە، داواکارییەکەت پەسەندنەکرا",
          },
      "/doctor",
    );
    await audit(ctx, adminId, "setDoctorApproval", "doctors", doctorId, `${status}${reason ? `: ${reason}` : ""}`);
    return { ok: true };
  },
});

export const toggleDoctorFeatured = mutation({
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, { doctorId }) => {
    const adminId = await requireAdmin(ctx);
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null) throw new ConvexError("not_found");
    await ctx.db.patch(doctorId, { isFeatured: !doctor.isFeatured });
    await audit(ctx, adminId, "toggleDoctorFeatured", "doctors", doctorId, String(!doctor.isFeatured));
    return { ok: true };
  },
});

export const toggleUserStatus = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const adminId = await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (user === null) throw new ConvexError("not_found");
    const next =
      user.status === ACCOUNT_STATUS.SUSPENDED
        ? ACCOUNT_STATUS.ACTIVE
        : ACCOUNT_STATUS.SUSPENDED;
    await ctx.db.patch(userId, { status: next });
    await audit(ctx, adminId, "toggleUserStatus", "users", userId, next);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Patients management
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Pharmacies management
// ---------------------------------------------------------------------------

export const listPharmacies = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),
    query: v.optional(v.string()),
  },
  handler: async (ctx, { status, query: q }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("pharmacies").collect();
    const out = [];
    for (const p of rows) {
      if (status && p.status !== status) continue;
      const user = await ctx.db.get(p.userId);
      if (q) {
        const needle = q.trim().toLowerCase();
        const name = `${p.name}`.toLowerCase();
        const phone = `${user?.phone ?? ""}`;
        if (!name.includes(needle) && !phone.includes(needle)) continue;
      }
      out.push({
        _id: p._id,
        name: p.name,
        phone: p.phone ?? user?.phone ?? null,
        whatsapp: p.whatsapp ?? null,
        address: p.address ?? null,
        status: p.status,
        isVerified: p.isVerified,
        isDemo: p.isDemo ?? false,
        userStatus: user?.status ?? null,
        userId: user?._id ?? null,
        createdAt: p.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setPharmacyStatus = mutation({
  args: {
    pharmacyId: v.id("pharmacies"),
    status: v.union(
      v.literal(APPROVAL_STATUS.APPROVED),
      v.literal(APPROVAL_STATUS.REJECTED),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { pharmacyId, status, reason }) => {
    const adminId = await requireAdmin(ctx);
    const pharmacy = await ctx.db.get(pharmacyId);
    if (pharmacy === null) throw new ConvexError("not_found");
    await ctx.db.patch(pharmacyId, {
      status,
      rejectionReason: reason?.trim(),
      updatedAt: Date.now(),
    });
    await audit(ctx, adminId, "setPharmacyStatus", "pharmacies", pharmacyId, `${status}${reason ? `: ${reason}` : ""}`);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Laboratories management
// ---------------------------------------------------------------------------

export const listLaboratories = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),
    query: v.optional(v.string()),
  },
  handler: async (ctx, { status, query: q }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("laboratories").collect();
    const out = [];
    for (const l of rows) {
      if (status && l.status !== status) continue;
      const user = await ctx.db.get(l.userId);
      if (q) {
        const needle = q.trim().toLowerCase();
        const name = `${l.name}`.toLowerCase();
        const phone = `${user?.phone ?? ""}`;
        if (!name.includes(needle) && !phone.includes(needle)) continue;
      }
      out.push({
        _id: l._id,
        name: l.name,
        phone: l.phone ?? user?.phone ?? null,
        whatsapp: l.whatsapp ?? null,
        address: l.address ?? null,
        status: l.status,
        isVerified: l.isVerified,
        isDemo: l.isDemo ?? false,
        userStatus: user?.status ?? null,
        userId: user?._id ?? null,
        createdAt: l.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setLaboratoryStatus = mutation({
  args: {
    laboratoryId: v.id("laboratories"),
    status: v.union(
      v.literal(APPROVAL_STATUS.APPROVED),
      v.literal(APPROVAL_STATUS.REJECTED),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { laboratoryId, status, reason }) => {
    const adminId = await requireAdmin(ctx);
    const lab = await ctx.db.get(laboratoryId);
    if (lab === null) throw new ConvexError("not_found");
    await ctx.db.patch(laboratoryId, {
      status,
      rejectionReason: reason?.trim(),
      updatedAt: Date.now(),
    });
    await audit(ctx, adminId, "setLaboratoryStatus", "laboratories", laboratoryId, `${status}${reason ? `: ${reason}` : ""}`);
    return { ok: true };
  },
});

export const listPatients = query({
  args: { query: v.optional(v.string()) },
  handler: async (ctx, { query: q }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db
      .query("users")
      .withIndex("role", (q2) => q2.eq("role", ROLES.PATIENT))
      .collect();
    const out = [];
    for (const u of rows) {
      if (q) {
        const needle = q.trim().toLowerCase();
        const name = `${u.fullName ?? u.name ?? ""}`.toLowerCase();
        const phone = `${u.phone ?? ""}`;
        if (!name.includes(needle) && !phone.includes(needle)) continue;
      }
      const appointments = await ctx.db
        .query("appointments")
        .withIndex("by_patient", (q2) => q2.eq("patientId", u._id))
        .collect();
      out.push({
        _id: u._id,
        name: u.fullName ?? u.name ?? "مريض",
        phone: u.phone,
        status: u.status,
        createdAt: u._creationTime,
        appointmentCount: appointments.length,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

// ---------------------------------------------------------------------------
// Clinics management
// ---------------------------------------------------------------------------

export const listClinics = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("clinics").collect();
    const out = [];
    for (const c of rows) {
      if (status && c.status !== status) continue;
      const doctor = await ctx.db.get(c.doctorId);
      const area = c.areaId ? await ctx.db.get(c.areaId) : null;
      out.push({
        _id: c._id,
        name: c.name,
        doctorName: doctor?.fullName ?? "—",
        address: c.address,
        area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
        consultationFee: c.consultationFee,
        status: c.status,
        isVerified: c.isVerified,
        isFeatured: c.isFeatured,
        isDemo: c.isDemo,
        createdAt: c.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setClinicStatus = mutation({
  args: {
    clinicId: v.id("clinics"),
    status: v.union(
      v.literal(APPROVAL_STATUS.APPROVED),
      v.literal(APPROVAL_STATUS.REJECTED),
    ),
  },
  handler: async (ctx, { clinicId, status }) => {
    const adminId = await requireAdmin(ctx);
    const clinic = await ctx.db.get(clinicId);
    if (clinic === null) throw new ConvexError("not_found");
    await ctx.db.patch(clinicId, { status, updatedAt: Date.now() });
    await ctx.db.patch(clinic.doctorId, { status, updatedAt: Date.now() });
    await audit(ctx, adminId, "setClinicStatus", "clinics", clinicId, status);
    return { ok: true };
  },
});

export const toggleClinicVerified = mutation({
  args: { clinicId: v.id("clinics") },
  handler: async (ctx, { clinicId }) => {
    const adminId = await requireAdmin(ctx);
    const clinic = await ctx.db.get(clinicId);
    if (clinic === null) throw new ConvexError("not_found");
    await ctx.db.patch(clinicId, { isVerified: !clinic.isVerified });
    await audit(ctx, adminId, "toggleClinicVerified", "clinics", clinicId, String(!clinic.isVerified));
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Specialties / locations
// ---------------------------------------------------------------------------

export const createSpecialty = mutation({
  args: {
    nameAr: v.string(),
    nameEn: v.string(),
    nameKu: v.string(),
    icon: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    if (args.nameAr.trim().length < 2) throw new ConvexError("invalid_input");
    const slug =
      args.nameEn.trim().toLowerCase().replace(/\s+/g, "-") ||
      `spec-${Date.now()}`;
    const rows = await ctx.db.query("specialties").collect();
    const id = await ctx.db.insert("specialties", {
      nameAr: args.nameAr.trim(),
      nameEn: args.nameEn.trim() || args.nameAr.trim(),
      nameKu: args.nameKu.trim() || args.nameAr.trim(),
      slug,
      icon: args.icon,
      sortOrder: rows.length,
    });
    await audit(ctx, adminId, "createSpecialty", "specialties", id);
    return { ok: true };
  },
});

export const updateSpecialty = mutation({
  args: {
    id: v.id("specialties"),
    nameAr: v.string(),
    nameEn: v.string(),
    nameKu: v.string(),
    icon: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    await ctx.db.patch(args.id, {
      nameAr: args.nameAr.trim(),
      nameEn: args.nameEn.trim(),
      nameKu: args.nameKu.trim(),
      icon: args.icon,
    });
    await audit(ctx, adminId, "updateSpecialty", "specialties", args.id);
    return { ok: true };
  },
});

export const deleteSpecialty = mutation({
  args: { id: v.id("specialties") },
  handler: async (ctx, { id }) => {
    const adminId = await requireAdmin(ctx);
    const doctors = await ctx.db
      .query("doctors")
      .withIndex("by_specialty", (q) => q.eq("specialtyId", id).eq("status", APPROVAL_STATUS.APPROVED))
      .collect();
    if (doctors.length > 0) throw new ConvexError("specialty_in_use");
    await ctx.db.delete(id);
    await audit(ctx, adminId, "deleteSpecialty", "specialties", id);
    return { ok: true };
  },
});

export const createGovernorate = mutation({
  args: { nameAr: v.string(), nameEn: v.string(), nameKu: v.string() },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    const rows = await ctx.db.query("governorates").collect();
    const slug = args.nameEn.trim().toLowerCase().replace(/\s+/g, "-");
    const id = await ctx.db.insert("governorates", {
      nameAr: args.nameAr.trim(),
      nameEn: args.nameEn.trim() || args.nameAr.trim(),
      nameKu: args.nameKu.trim() || args.nameAr.trim(),
      slug,
      sortOrder: rows.length,
      isActive: true,
    });
    await audit(ctx, adminId, "createGovernorate", "governorates", id);
    return { ok: true };
  },
});

export const toggleGovernorate = mutation({
  args: { id: v.id("governorates") },
  handler: async (ctx, { id }) => {
    const adminId = await requireAdmin(ctx);
    const gov = await ctx.db.get(id);
    if (gov === null) throw new ConvexError("not_found");
    await ctx.db.patch(id, { isActive: !gov.isActive });
    await audit(ctx, adminId, "toggleGovernorate", "governorates", id);
    return { ok: true };
  },
});

export const createArea = mutation({
  args: {
    governorateId: v.id("governorates"),
    nameAr: v.string(),
    nameEn: v.string(),
    nameKu: v.string(),
  },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    const rows = await ctx.db
      .query("areas")
      .withIndex("by_governorate", (q) => q.eq("governorateId", args.governorateId))
      .collect();
    const slug = args.nameEn.trim().toLowerCase().replace(/\s+/g, "-");
    const id = await ctx.db.insert("areas", {
      governorateId: args.governorateId,
      nameAr: args.nameAr.trim(),
      nameEn: args.nameEn.trim() || args.nameAr.trim(),
      nameKu: args.nameKu.trim() || args.nameAr.trim(),
      slug,
      sortOrder: rows.length,
    });
    await audit(ctx, adminId, "createArea", "areas", id);
    return { ok: true };
  },
});

export const deleteArea = mutation({
  args: { id: v.id("areas") },
  handler: async (ctx, { id }) => {
    const adminId = await requireAdmin(ctx);
    await ctx.db.delete(id);
    await audit(ctx, adminId, "deleteArea", "areas", id);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Appointments / reports / reviews overview
// ---------------------------------------------------------------------------

export const listAppointments = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("appointments").collect();
    const out = [];
    for (const a of rows) {
      if (status && a.status !== status) continue;
      const doctor = await ctx.db.get(a.doctorId);
      const patient = await ctx.db.get(a.patientId);
      const clinic = await ctx.db.get(a.clinicId);
      out.push({
        _id: a._id,
        bookingNumber: a.bookingNumber,
        date: a.date,
        startTime: a.startTime,
        status: a.status,
        paymentStatus: a.paymentStatus,
        fee: a.fee,
        doctorName: doctor?.fullName ?? "—",
        patientName: patient?.fullName ?? patient?.name ?? "مريض",
        patientPhone: patient?.phone,
        clinicName: clinic?.name ?? "—",
        createdAt: a.createdAt,
      });
    }
    out.sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
    return out;
  },
});

export const listReports = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("reports").collect();
    const out = [];
    for (const r of rows) {
      if (status && r.status !== status) continue;
      const user = await ctx.db.get(r.userId);
      out.push({
        _id: r._id,
        subject: r.subject,
        message: r.message,
        status: r.status,
        adminNote: r.adminNote,
        userName: user?.fullName ?? user?.name ?? "—",
        userPhone: user?.phone,
        createdAt: r.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const updateReport = mutation({
  args: {
    id: v.id("reports"),
    status: v.union(v.literal("open"), v.literal("in_progress"), v.literal("resolved")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { id, status, note }) => {
    const adminId = await requireAdmin(ctx);
    await ctx.db.patch(id, { status, adminNote: note?.trim() || undefined, updatedAt: Date.now() });
    await audit(ctx, adminId, "updateReport", "reports", id, status);
    return { ok: true };
  },
});

export const listReviews = query({
  args: {},
  handler: async (ctx) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("reviews").order("desc").take(200);
    const out = [];
    for (const r of rows) {
      const doctor = await ctx.db.get(r.doctorId);
      const patient = await ctx.db.get(r.patientId);
      out.push({
        _id: r._id,
        rating: r.rating,
        comment: r.comment,
        status: r.status,
        doctorName: doctor?.fullName ?? "—",
        patientName: patient?.fullName ?? patient?.name ?? "مريض",
        createdAt: r.createdAt,
      });
    }
    return out;
  },
});

export const toggleReview = mutation({
  args: { id: v.id("reviews") },
  handler: async (ctx, { id }) => {
    const adminId = await requireAdmin(ctx);
    const review = await ctx.db.get(id);
    if (review === null) throw new ConvexError("not_found");
    const next = review.status === "visible" ? "hidden" : "visible";
    await ctx.db.patch(id, { status: next });
    await audit(ctx, adminId, "toggleReview", "reviews", id, next);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Products (pharmacies) management
// ---------------------------------------------------------------------------

export const listProducts = query({
  args: {
    pharmacyId: v.optional(v.id("pharmacies")),
    query: v.optional(v.string()),
  },
  handler: async (ctx, { pharmacyId, query: q }) => {
    await requireAdminQuery(ctx);
    const rows = pharmacyId
      ? await ctx.db
          .query("pharmacy_products")
          .withIndex("by_pharmacy", (qq) => qq.eq("pharmacyId", pharmacyId))
          .collect()
      : await ctx.db.query("pharmacy_products").collect();
    const out = [];
    for (const p of rows) {
      if (q) {
        const needle = q.trim().toLowerCase();
        if (!p.name.toLowerCase().includes(needle)) continue;
      }
      const pharmacy = await ctx.db.get(p.pharmacyId);
      out.push({
        _id: p._id,
        name: p.name,
        category: p.category,
        price: p.price,
        quantity: p.quantity,
        requiresPrescription: p.requiresPrescription,
        isActive: p.isActive,
        pharmacyId: p.pharmacyId,
        pharmacyName: pharmacy?.name ?? "—",
        createdAt: p.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const toggleProductActive = mutation({
  args: { productId: v.id("pharmacy_products") },
  handler: async (ctx, { productId }) => {
    const adminId = await requireAdmin(ctx);
    const product = await ctx.db.get(productId);
    if (product === null) throw new ConvexError("not_found");
    await ctx.db.patch(productId, { isActive: !product.isActive, updatedAt: Date.now() });
    await audit(ctx, adminId, "toggleProductActive", "pharmacy_products", productId, String(!product.isActive));
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Orders (pharmacies) management
// ---------------------------------------------------------------------------

export const listOrders = query({
  args: {
    status: v.optional(v.string()),
    pharmacyId: v.optional(v.id("pharmacies")),
  },
  handler: async (ctx, { status, pharmacyId }) => {
    await requireAdminQuery(ctx);
    const rows = pharmacyId
      ? await ctx.db
          .query("orders")
          .withIndex("by_pharmacy", (qq) => qq.eq("pharmacyId", pharmacyId))
          .collect()
      : await ctx.db.query("orders").collect();
    const out = [];
    for (const o of rows) {
      if (status && o.status !== status) continue;
      const pharmacy = await ctx.db.get(o.pharmacyId);
      const patient = await ctx.db.get(o.patientId);
      const items = await ctx.db
        .query("order_items")
        .withIndex("by_order", (qq) => qq.eq("orderId", o._id))
        .collect();
      out.push({
        _id: o._id,
        orderNumber: o.orderNumber,
        status: o.status,
        total: o.total,
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt,
        pharmacyName: pharmacy?.name ?? "—",
        patientName: patient?.fullName ?? patient?.name ?? "مريض",
        patientPhone: patient?.phone,
        itemCount: items.length,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setOrderStatus = mutation({
  args: {
    orderId: v.id("orders"),
    status: v.union(
      v.literal("confirmed"),
      v.literal("preparing"),
      v.literal("ready"),
      v.literal("completed"),
      v.literal("cancelled"),
    ),
  },
  handler: async (ctx, { orderId, status }) => {
    const adminId = await requireAdmin(ctx);
    const o = await ctx.db.get(orderId);
    if (o === null) throw new ConvexError("not_found");
    if (o.status === "cancelled" || o.status === "completed") {
      throw new ConvexError("cannot_update");
    }
    await ctx.db.patch(orderId, { status, updatedAt: Date.now() });
    if (status === "cancelled") {
      const items = await ctx.db
        .query("order_items")
        .withIndex("by_order", (qq) => qq.eq("orderId", orderId))
        .collect();
      for (const item of items) {
        const product = await ctx.db.get(item.productId);
        if (product !== null) {
          await ctx.db.patch(product._id, { quantity: product.quantity + item.quantity });
        }
      }
      await ctx.db.patch(orderId, { cancelledBy: "admin" });
    }
    await audit(ctx, adminId, "setOrderStatus", "orders", orderId, status);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Laboratory tests / bookings / results management
// ---------------------------------------------------------------------------

export const listLabTests = query({
  args: {
    laboratoryId: v.optional(v.id("laboratories")),
    query: v.optional(v.string()),
  },
  handler: async (ctx, { laboratoryId, query: q }) => {
    await requireAdminQuery(ctx);
    const rows = laboratoryId
      ? await ctx.db
          .query("lab_tests")
          .withIndex("by_laboratory", (qq) => qq.eq("laboratoryId", laboratoryId))
          .collect()
      : await ctx.db.query("lab_tests").collect();
    const out = [];
    for (const t of rows) {
      if (q) {
        const needle = q.trim().toLowerCase();
        if (!t.name.toLowerCase().includes(needle)) continue;
      }
      const lab = await ctx.db.get(t.laboratoryId);
      out.push({
        _id: t._id,
        name: t.name,
        description: t.description,
        price: t.price,
        resultTime: t.resultTime,
        isActive: t.isActive,
        laboratoryId: t.laboratoryId,
        laboratoryName: lab?.name ?? "—",
        createdAt: t.createdAt,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const toggleTestActive = mutation({
  args: { testId: v.id("lab_tests") },
  handler: async (ctx, { testId }) => {
    const adminId = await requireAdmin(ctx);
    const test = await ctx.db.get(testId);
    if (test === null) throw new ConvexError("not_found");
    await ctx.db.patch(testId, { isActive: !test.isActive, updatedAt: Date.now() });
    await audit(ctx, adminId, "toggleTestActive", "lab_tests", testId, String(!test.isActive));
    return { ok: true };
  },
});

export const listLabBookings = query({
  args: {
    status: v.optional(v.string()),
    laboratoryId: v.optional(v.id("laboratories")),
  },
  handler: async (ctx, { status, laboratoryId }) => {
    await requireAdminQuery(ctx);
    const rows = laboratoryId
      ? await ctx.db
          .query("lab_bookings")
          .withIndex("by_laboratory", (qq) => qq.eq("laboratoryId", laboratoryId))
          .collect()
      : await ctx.db.query("lab_bookings").collect();
    const out = [];
    for (const b of rows) {
      if (status && b.status !== status) continue;
      const lab = await ctx.db.get(b.laboratoryId);
      const patient = await ctx.db.get(b.patientId);
      const results = await ctx.db
        .query("lab_results")
        .withIndex("by_booking", (qq) => qq.eq("labBookingId", b._id))
        .collect();
      out.push({
        _id: b._id,
        bookingNumber: b.bookingNumber,
        testName: b.testName,
        price: b.price,
        date: b.date,
        startTime: b.startTime,
        status: b.status,
        createdAt: b.createdAt,
        laboratoryName: lab?.name ?? "—",
        patientName: patient?.fullName ?? patient?.name ?? "مريض",
        patientPhone: patient?.phone,
        resultCount: results.length,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  },
});

export const setLabBookingStatus = mutation({
  args: {
    bookingId: v.id("lab_bookings"),
    status: v.union(
      v.literal("confirmed"),
      v.literal("sample_collected"),
      v.literal("processing"),
      v.literal("completed"),
      v.literal("cancelled"),
    ),
  },
  handler: async (ctx, { bookingId, status }) => {
    const adminId = await requireAdmin(ctx);
    const b = await ctx.db.get(bookingId);
    if (b === null) throw new ConvexError("not_found");
    if (b.status === "cancelled" || b.status === "completed") {
      throw new ConvexError("cannot_update");
    }
    await ctx.db.patch(bookingId, {
      status,
      updatedAt: Date.now(),
      ...(status === "cancelled" ? { cancelledBy: "admin" } : {}),
    });
    await audit(ctx, adminId, "setLabBookingStatus", "lab_bookings", bookingId, status);
    return { ok: true };
  },
});

export const listLabResults = query({
  args: {},
  handler: async (ctx) => {
    await requireAdminQuery(ctx);
    const rows = await ctx.db.query("lab_results").collect();
    const out = [];
    for (const r of rows) {
      const b = await ctx.db.get(r.labBookingId);
      const lab = await ctx.db.get(r.laboratoryId);
      const patient = await ctx.db.get(r.patientId);
      out.push({
        _id: r._id,
        fileName: r.fileName,
        mimeType: r.mimeType,
        size: r.size,
        uploadedAt: r.uploadedAt,
        bookingNumber: b?.bookingNumber ?? "—",
        testName: b?.testName ?? "—",
        laboratoryName: lab?.name ?? "—",
        patientName: patient?.fullName ?? patient?.name ?? "مريض",
      });
    }
    out.sort((a, b) => b.uploadedAt - a.uploadedAt);
    return out;
  },
});

