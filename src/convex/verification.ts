import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, GenericId, v } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { notify } from "./lib/helpers";
import {
  ACCOUNT_STATUS,
  APPROVAL_STATUS,
  DOCUMENT_TYPE,
  NOTIFICATION_TYPE,
  ROLES,
  VERIFICATION_STATUS,
} from "./schema";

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
// Doctor identity verification — document upload (owner) + review (admin).
//
// Security model:
//  - Files are stored in Convex storage, which is private by default.
//  - Signed URLs are only produced by owner/admin-gated queries below;
//    public queries (search, getProfile, Directory…) never return them.
// ---------------------------------------------------------------------------

async function requireAdmin(ctx: MutationCtx): Promise<GenericId<"users">> {
  const id = await getAuthUserId(ctx);
  if (id === null) throw new ConvexError("not_authorized");
  const user = await ctx.db.get(id);
  if (user === null || user.role !== ROLES.ADMIN) throw new ConvexError("not_authorized");
  const adminUser = await ctx.db
    .query("admin_users")
    .withIndex("by_user", (q) => q.eq("userId", id))
    .first();
  if (adminUser === null) throw new ConvexError("not_authorized");
  return id;
}

async function requireDoctor(ctx: MutationCtx) {
  const auth = await getAuthUserId(ctx);
  if (auth === null) throw new ConvexError("not_authenticated");
  const user = await ctx.db.get(auth);
  if (user === null) throw new ConvexError("not_authenticated");
  if (user.status === ACCOUNT_STATUS.SUSPENDED) throw new ConvexError("suspended");
  if (user.role !== ROLES.DOCTOR) throw new ConvexError("not_authorized");
  const doctor = await ctx.db
    .query("doctors")
    .withIndex("by_user", (q) => q.eq("userId", user._id))
    .first();
  if (doctor === null) throw new ConvexError("not_found");
  return { user, doctor };
}

/** Doctor's own documents + verification status (owner only). */
export const myDocuments = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getAuthUserId(ctx);
    if (auth === null) throw new ConvexError("not_authenticated");
    const user = await ctx.db.get(auth);
    if (user === null || user.role !== ROLES.DOCTOR) {
      throw new ConvexError("not_authorized");
    }
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");

    const rows = await ctx.db
      .query("doctor_documents")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    const documents = [];
    for (const row of rows.sort((a, b) => b.uploadedAt - a.uploadedAt)) {
      const url = await ctx.storage.getUrl(row.storageId);
      documents.push({
        _id: row._id,
        docType: row.docType,
        label: row.label,
        fileName: row.fileName,
        mimeType: row.mimeType,
        size: row.size,
        status: row.status,
        reviewedAt: row.reviewedAt,
        uploadedAt: row.uploadedAt,
        url,
      });
    }
    return {
      doctor: {
        _id: doctor._id,
        fullName: doctor.fullName,
        status: doctor.status,
        rejectionReason: doctor.rejectionReason,
        verifiedAt: doctor.verifiedAt,
      },
      documents,
    };
  },
});

/** Storage upload URL — owner doctor only. */
export const getUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireDoctor(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Record an uploaded document (owner doctor only). */
export const addDocument = mutation({
  args: {
    docType: v.union(
      v.literal(DOCUMENT_TYPE.LICENSE),
      v.literal(DOCUMENT_TYPE.ID),
      v.literal(DOCUMENT_TYPE.PHOTO),
      v.literal(DOCUMENT_TYPE.OTHER),
    ),
    label: v.optional(v.string()),
    storageId: v.id("_storage"),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    size: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { doctor } = await requireDoctor(ctx);
    if (doctor.status === VERIFICATION_STATUS.SUSPENDED) {
      throw new ConvexError("suspended");
    }
    if (args.docType === DOCUMENT_TYPE.OTHER && !(args.label ?? "").trim()) {
      throw new ConvexError("invalid_input");
    }
    const exists = await ctx.storage.getUrl(args.storageId);
    if (exists === null) throw new ConvexError("not_found");

    const docId = await ctx.db.insert("doctor_documents", {
      doctorId: doctor._id,
      docType: args.docType,
      label: args.docType === DOCUMENT_TYPE.OTHER ? args.label?.trim() : undefined,
      storageId: args.storageId,
      fileName: args.fileName,
      mimeType: args.mimeType,
      size: args.size,
      status: "pending",
      uploadedAt: Date.now(),
    });

    // Re-submission after a rejection puts the doctor back into review.
    if (doctor.status === VERIFICATION_STATUS.REJECTED) {
      await ctx.db.patch(doctor._id, {
        status: VERIFICATION_STATUS.PENDING,
        rejectionReason: undefined,
        updatedAt: Date.now(),
      });
    }
    return { docId };
  },
});

/** Delete a document the doctor uploaded (owner only). */
export const deleteDocument = mutation({
  args: { docId: v.id("doctor_documents") },
  handler: async (ctx, { docId }) => {
    const { doctor } = await requireDoctor(ctx);
    const row = await ctx.db.get(docId);
    if (row === null || row.doctorId !== doctor._id) {
      throw new ConvexError("not_found");
    }
    await ctx.db.delete(docId);
    await ctx.storage.delete(row.storageId);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Admin review
// ---------------------------------------------------------------------------

export type AdminVerificationRow = {
  _id: string;
  doctorId: string;
  fullName: string;
  gender: "male" | "female";
  status: string;
  rejectionReason: string | null;
  verifiedAt: number | null;
  phone: string | null;
  userStatus: string | null;
  createdAt: number;
  specialty: { ar: string; en: string; ku: string } | null;
  clinicName: string | null;
  clinicStatus: string | null;
  docCount: number;
  documents: {
    _id: string;
    docType: string;
    label: string | null;
    fileName: string | null;
    uploadedAt: number;
    status: string;
  }[];
};

/** Doctors + their documents for the admin verification queue. */
export const adminListVerifications = query({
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
    const adminId = await getAuthUserId(ctx);
    if (adminId === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(adminId);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const adminUser = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q2) => q2.eq("userId", adminId))
      .first();
    if (adminUser === null) throw new ConvexError("not_authorized");

    const doctors = await ctx.db.query("doctors").collect();
    const out: AdminVerificationRow[] = [];
    for (const d of doctors) {
      if (status && d.status !== status) continue;
      if (q) {
        const needle = q.trim().toLowerCase();
        if (!d.fullName.toLowerCase().includes(needle)) continue;
      }
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q2) => q2.eq("doctorId", d._id))
        .first();
      const owner = await ctx.db.get(d.userId);
      const specialty = await ctx.db.get(d.specialtyId);
      const documents = await ctx.db
        .query("doctor_documents")
        .withIndex("by_doctor", (q2) => q2.eq("doctorId", d._id))
        .collect();
      out.push({
        _id: d._id,
        doctorId: d._id,
        fullName: d.fullName,
        gender: d.gender,
        status: d.status,
        rejectionReason: d.rejectionReason ?? null,
        verifiedAt: d.verifiedAt ?? null,
        phone: owner?.phone ?? null,
        userStatus: owner?.status ?? null,
        createdAt: d.createdAt,
        specialty: specialty
          ? { ar: specialty.nameAr, en: specialty.nameEn, ku: specialty.nameKu }
          : null,
        clinicName: clinic?.name ?? null,
        clinicStatus: clinic?.status ?? null,
        docCount: documents.length,
        documents: documents
          .sort((a, b) => b.uploadedAt - a.uploadedAt)
          .map((doc) => ({
            _id: doc._id,
            docType: doc.docType,
            label: doc.label ?? null,
            fileName: doc.fileName ?? null,
            uploadedAt: doc.uploadedAt,
            status: doc.status,
          })),
      });
    }
    out.sort((a, b) => {
      const rank = { pending: 0, rejected: 1, suspended: 2, approved: 3 };
      if (rank[a.status as keyof typeof rank] !== rank[b.status as keyof typeof rank]) {
        return rank[a.status as keyof typeof rank] - rank[b.status as keyof typeof rank];
      }
      return b.createdAt - a.createdAt;
    });
    return out;
  },
});

/** Signed URLs for a doctor's documents — admin only, fetched on demand. */
export const adminGetDocumentUrls = query({
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, { doctorId }) => {
    const adminId = await getAuthUserId(ctx);
    if (adminId === null) throw new ConvexError("not_authorized");
    const user = await ctx.db.get(adminId);
    if (user === null || user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    const adminUser = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q) => q.eq("userId", adminId))
      .first();
    if (adminUser === null) throw new ConvexError("not_authorized");

    const rows = await ctx.db
      .query("doctor_documents")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .collect();
    const documents = [];
    for (const row of rows.sort((a, b) => b.uploadedAt - a.uploadedAt)) {
      const url = await ctx.storage.getUrl(row.storageId);
      documents.push({
        _id: row._id,
        docType: row.docType,
        label: row.label,
        fileName: row.fileName,
        mimeType: row.mimeType,
        size: row.size,
        status: row.status,
        uploadedAt: row.uploadedAt,
        url,
      });
    }
    return documents;
  },
});

/**
 * Approve / reject / suspend a doctor's verification.
 * - approved  → doctor + clinic become approved, clinic marked verified,
 *               documents marked approved → visible in search, can book.
 * - rejected  → doctor + clinic rejected with a required reason.
 * - suspended → doctor hidden from search + blocked from bookings.
 */
export const adminSetVerification = mutation({
  args: {
    doctorId: v.id("doctors"),
    status: v.union(
      v.literal(VERIFICATION_STATUS.APPROVED),
      v.literal(VERIFICATION_STATUS.REJECTED),
      v.literal(VERIFICATION_STATUS.SUSPENDED),
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { doctorId, status, reason }) => {
    const adminId = await requireAdmin(ctx);
    const doctor = await ctx.db.get(doctorId);
    if (doctor === null) throw new ConvexError("not_found");
    const now = Date.now();

    if (status === VERIFICATION_STATUS.REJECTED && !(reason ?? "").trim()) {
      throw new ConvexError("invalid_input");
    }

    await ctx.db.patch(doctorId, {
      status,
      rejectionReason: status === VERIFICATION_STATUS.REJECTED ? reason?.trim() : undefined,
      verifiedAt: status === VERIFICATION_STATUS.APPROVED ? now : doctor.verifiedAt,
      verifiedById: status === VERIFICATION_STATUS.APPROVED ? adminId : doctor.verifiedById,
      updatedAt: now,
    });

    const clinic = await ctx.db
      .query("clinics")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .first();
    if (clinic !== null) {
      if (status === VERIFICATION_STATUS.APPROVED) {
        await ctx.db.patch(clinic._id, {
          status: APPROVAL_STATUS.APPROVED,
          isVerified: true,
          updatedAt: now,
        });
      } else if (status === VERIFICATION_STATUS.REJECTED) {
        await ctx.db.patch(clinic._id, {
          status: APPROVAL_STATUS.REJECTED,
          updatedAt: now,
        });
      }
    }

    // Mark documents accordingly.
    const docs = await ctx.db
      .query("doctor_documents")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .collect();
    for (const doc of docs) {
      await ctx.db.patch(doc._id, {
        status: status === VERIFICATION_STATUS.APPROVED ? "approved" : "rejected",
        reviewedAt: now,
        reviewedBy: adminId,
      });
    }

    if (status === VERIFICATION_STATUS.APPROVED) {
      await notify(
        ctx,
        doctor.userId,
        NOTIFICATION_TYPE.DOCTOR_APPROVED,
        {
          ar: "مبروك! تم توثيق حسابك الطبي — أنت الآن طبيب موثّق 🎉",
          en: "Congratulations! Your account is verified — you are now a verified doctor 🎉",
          ku: "پیرۆزە! هەژمارەکەت پشتڕاستکرا — ئێستا پزیشکێکی پشتڕاستکراویت 🎉",
        },
        "/doctor/verification",
        doctorId,
      );
    } else if (status === VERIFICATION_STATUS.REJECTED) {
      await notify(
        ctx,
        doctor.userId,
        NOTIFICATION_TYPE.VERIFICATION_REJECTED,
        {
          ar: "لم يتم توثيق حسابك — السبب: " + (reason ?? ""),
          en: "Your verification was rejected — reason: " + (reason ?? ""),
          ku: "پشتڕاستکردنەوەکەت ڕەتکرایەوە — هۆکار: " + (reason ?? ""),
        },
        "/doctor/verification",
        doctorId,
      );
    } else {
      await notify(
        ctx,
        doctor.userId,
        NOTIFICATION_TYPE.SYSTEM,
        {
          ar: "تم تعليق حسابك الطبي — راجع الإدارة",
          en: "Your doctor account has been suspended — contact administration",
          ku: "هەژماری پزیشکییەکەت ڕاگرا — پەیوەندی بە بەڕێوەبەرایەتییەوە بکە",
        },
        "/doctor/verification",
        doctorId,
      );
    }

    await audit(ctx, adminId, "setVerificationStatus", "doctors", doctorId, `${status}${reason ? `: ${reason}` : ""}`);
    return { ok: true };
  },
});
