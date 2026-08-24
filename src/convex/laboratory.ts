import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { dateInDays, genBookingNumber, notify, requireRole, requireUser } from "./lib/helpers";
import { assertFeatureEnabled } from "./lib/features";
import {
  ACCOUNT_STATUS,
  APPROVAL_STATUS,
  LAB_BOOKING_STATUS,
  NOTIFICATION_TYPE,
  ROLES,
} from "./schema";

/**
 * Laboratory service — test catalogue, patient lab bookings, and secure result
 * files. Results live in Convex storage (private); URLs are only handed to the
 * owning patient, the laboratory, and admins.
 */

async function assertLabApproved(ctx: QueryCtx, laboratoryId: Doc<"laboratories">["_id"]) {
  const lab = await ctx.db.get(laboratoryId);
  if (lab === null) throw new ConvexError("not_found");
  if (lab.status !== APPROVAL_STATUS.APPROVED) throw new ConvexError("not_found");
  const user = await ctx.db.get(lab.userId);
  if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) {
    throw new ConvexError("not_found");
  }
  return lab;
}

async function requireLabOwner(ctx: QueryCtx, laboratoryId: Doc<"laboratories">["_id"]) {
  const auth = await requireUser(ctx);
  const lab = await ctx.db.get(laboratoryId);
  if (lab === null || lab.userId !== auth.user._id) {
    throw new ConvexError("not_authorized");
  }
  return { auth, lab };
}

// ---------------------------------------------------------------------------
// Public test catalogue
// ---------------------------------------------------------------------------

export const listTests = query({
  args: { laboratoryId: v.id("laboratories") },
  handler: async (ctx, { laboratoryId }) => {
    assertFeatureEnabled("laboratories");
    const lab = await assertLabApproved(ctx, laboratoryId);
    const rows = await ctx.db
      .query("lab_tests")
      .withIndex("by_laboratory", (q) =>
        q.eq("laboratoryId", laboratoryId).eq("isActive", true),
      )
      .collect();
    rows.sort((a, b) => a.name.localeCompare(b.name, "ar"));
    return rows.map((t) => ({ ...t, laboratoryName: lab.name }));
  },
});

// ---------------------------------------------------------------------------
// Laboratory owner — tests CRUD
// ---------------------------------------------------------------------------

export const myTests = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY]);
    const lab = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (lab === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("lab_tests")
      .withIndex("by_laboratory", (q) => q.eq("laboratoryId", lab._id))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return rows;
  },
});

export const addTest = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    price: v.number(),
    resultTime: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY]);
    if (args.name.trim().length < 2) throw new ConvexError("invalid_input");
    if (args.price < 0) throw new ConvexError("invalid_input");
    const lab = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (lab === null) throw new ConvexError("not_found");
    const id = await ctx.db.insert("lab_tests", {
      laboratoryId: lab._id,
      name: args.name.trim(),
      description: args.description?.trim() || undefined,
      price: args.price,
      resultTime: args.resultTime?.trim() || undefined,
      isActive: true,
      createdAt: Date.now(),
    });
    return { testId: id };
  },
});

export const updateTest = mutation({
  args: {
    testId: v.id("lab_tests"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.optional(v.number()),
    resultTime: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("laboratories");
    const test = await ctx.db.get(args.testId);
    if (test === null) throw new ConvexError("not_found");
    await requireLabOwner(ctx, test.laboratoryId);
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined && args.name.trim().length >= 2)
      patch.name = args.name.trim();
    if (args.description !== undefined)
      patch.description = args.description.trim() || undefined;
    if (args.price !== undefined) {
      if (args.price < 0) throw new ConvexError("invalid_input");
      patch.price = args.price;
    }
    if (args.resultTime !== undefined) patch.resultTime = args.resultTime.trim() || undefined;
    if (args.isActive !== undefined) patch.isActive = args.isActive;
    await ctx.db.patch(args.testId, patch);
    return { ok: true };
  },
});

export const deleteTest = mutation({
  args: { testId: v.id("lab_tests") },
  handler: async (ctx, { testId }) => {
    assertFeatureEnabled("laboratories");
    const test = await ctx.db.get(testId);
    if (test === null) throw new ConvexError("not_found");
    await requireLabOwner(ctx, test.laboratoryId);
    await ctx.db.delete(testId);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export const book = mutation({
  args: {
    testId: v.id("lab_tests"),
    date: v.string(), // "yyyy-mm-dd"
    startTime: v.optional(v.string()), // "HH:MM"
    patientNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    if (!DATE_RE.test(args.date)) throw new ConvexError("invalid_input");
    if (args.date < dateInDays(0)) throw new ConvexError("past_date");
    if (args.startTime !== undefined && !TIME_RE.test(args.startTime)) {
      throw new ConvexError("invalid_input");
    }
    const test = await ctx.db.get(args.testId);
    if (test === null || !test.isActive) throw new ConvexError("not_found");
    const lab = await assertLabApproved(ctx, test.laboratoryId);
    const now = Date.now();
    const bookingId = await ctx.db.insert("lab_bookings", {
      bookingNumber: await genBookingNumber(ctx),
      patientId: auth.user._id,
      laboratoryId: lab._id,
      testId: test._id,
      testName: test.name,
      price: test.price,
      date: args.date,
      startTime: args.startTime,
      status: LAB_BOOKING_STATUS.PENDING,
      patientNote: args.patientNote?.trim() || undefined,
      createdAt: now,
    });
    await notify(
      ctx,
      auth.user._id,
      NOTIFICATION_TYPE.LAB_BOOKING_CREATED,
      {
        ar: "تم تسجيل حجز الفحص المختبري ✅",
        en: "Your lab test booking was received ✅",
        ku: "بڕیارەکانی پشکنینی تاقیگە تۆمارکرا ✅",
      },
      "/lab-bookings",
      bookingId,
    );
    await notify(
      ctx,
      lab.userId,
      NOTIFICATION_TYPE.LAB_BOOKING_CREATED,
      {
        ar: `حجز فحص جديد: ${test.name}`,
        en: `New lab booking: ${test.name}`,
        ku: `بڕیاری پشکنینی نوێ: ${test.name}`,
      },
      "/laboratory",
      bookingId,
    );
    return { bookingId };
  },
});

export type LabBookingView = {
  _id: Doc<"lab_bookings">["_id"];
  bookingNumber: string;
  testId: Doc<"lab_tests">["_id"];
  testName: string;
  price: number;
  date: string;
  startTime?: string;
  status: string;
  patientNote?: string;
  createdAt: number;
  laboratoryId: Doc<"laboratories">["_id"];
  laboratoryName: string;
  patientId: Doc<"users">["_id"];
  patientName: string;
  patientPhone?: string;
  resultCount: number;
};

async function enrichBooking(ctx: QueryCtx, b: Doc<"lab_bookings">): Promise<LabBookingView> {
  const lab = await ctx.db.get(b.laboratoryId);
  const patient = await ctx.db.get(b.patientId);
  const results = await ctx.db
    .query("lab_results")
    .withIndex("by_booking", (q) => q.eq("labBookingId", b._id))
    .collect();
  return {
    _id: b._id,
    bookingNumber: b.bookingNumber,
    testId: b.testId,
    testName: b.testName,
    price: b.price,
    date: b.date,
    startTime: b.startTime,
    status: b.status,
    patientNote: b.patientNote,
    createdAt: b.createdAt,
    laboratoryId: b.laboratoryId,
    laboratoryName: lab?.name ?? "—",
    patientId: b.patientId,
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    patientPhone: patient?.phone,
    resultCount: results.length,
  };
}

export const myBookings = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const rows = await ctx.db
      .query("lab_bookings")
      .withIndex("by_patient", (q) => q.eq("patientId", auth.user._id))
      .collect();
    rows.sort((a, b) => `${b.date} ${b.startTime ?? ""}`.localeCompare(`${a.date} ${a.startTime ?? ""}`));
    return await Promise.all(rows.map((b) => enrichBooking(ctx, b)));
  },
});

export const listBookings = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY]);
    const lab = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (lab === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("lab_bookings")
      .withIndex("by_laboratory", (q) => q.eq("laboratoryId", lab._id))
      .collect();
    const filtered = status ? rows.filter((b) => b.status === status) : rows;
    filtered.sort((a, b) => `${b.date} ${b.startTime ?? ""}`.localeCompare(`${a.date} ${a.startTime ?? ""}`));
    return await Promise.all(filtered.map((b) => enrichBooking(ctx, b)));
  },
});

const NEXT_STATUS: Record<string, string> = {
  confirmed: LAB_BOOKING_STATUS.CONFIRMED,
  sample_collected: LAB_BOOKING_STATUS.SAMPLE_COLLECTED,
  processing: LAB_BOOKING_STATUS.PROCESSING,
  completed: LAB_BOOKING_STATUS.COMPLETED,
  cancelled: LAB_BOOKING_STATUS.CANCELLED,
};

export const updateBookingStatus = mutation({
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
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY]);
    const b = await ctx.db.get(bookingId);
    if (b === null) throw new ConvexError("not_found");
    const lab = await ctx.db.get(b.laboratoryId);
    if (lab === null || lab.userId !== auth.user._id) {
      throw new ConvexError("not_authorized");
    }
    if (b.status === "cancelled" || b.status === "completed") {
      throw new ConvexError("cannot_update");
    }
    await ctx.db.patch(b._id, {
      status: NEXT_STATUS[status] as Doc<"lab_bookings">["status"],
      updatedAt: Date.now(),
      ...(status === "cancelled" ? { cancelledBy: "laboratory" } : {}),
    });
    await notify(
      ctx,
      b.patientId,
      NOTIFICATION_TYPE.LAB_BOOKING_UPDATED,
      {
        ar: `تحديث حالة فحصك (${b.testName}): ${status}`,
        en: `Your lab booking (${b.testName}) status: ${status}`,
        ku: `باری پشکنینی تۆ (${b.testName}): ${status}`,
      },
      "/lab-bookings",
      bookingId,
    );
    return { ok: true };
  },
});

export const cancelBooking = mutation({
  args: { bookingId: v.id("lab_bookings") },
  handler: async (ctx, { bookingId }) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const b = await ctx.db.get(bookingId);
    if (b === null) throw new ConvexError("not_found");
    if (b.patientId !== auth.user._id) throw new ConvexError("not_authorized");
    if (b.status !== "pending" && b.status !== "confirmed") {
      throw new ConvexError("cannot_cancel");
    }
    await ctx.db.patch(b._id, {
      status: "cancelled",
      cancelledBy: "patient",
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export const getUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("laboratories");
    await requireRole(ctx, [ROLES.LABORATORY]);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Laboratory uploads a result file for a completed (or processing) booking. */
export const uploadResult = mutation({
  args: {
    bookingId: v.id("lab_bookings"),
    storageId: v.id("_storage"),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    size: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY]);
    const b = await ctx.db.get(args.bookingId);
    if (b === null) throw new ConvexError("not_found");
    const lab = await ctx.db.get(b.laboratoryId);
    if (lab === null || lab.userId !== auth.user._id) {
      throw new ConvexError("not_authorized");
    }
    if (b.status !== "completed" && b.status !== "processing") {
      throw new ConvexError("cannot_upload_result");
    }
    const now = Date.now();
    const resultId = await ctx.db.insert("lab_results", {
      labBookingId: b._id,
      patientId: b.patientId,
      laboratoryId: lab._id,
      storageId: args.storageId,
      fileName: args.fileName,
      mimeType: args.mimeType,
      size: args.size,
      notes: args.notes?.trim() || undefined,
      uploadedBy: auth.user._id,
      uploadedAt: now,
    });
    await notify(
      ctx,
      b.patientId,
      NOTIFICATION_TYPE.RESULT_UPLOADED,
      {
        ar: `نتيجة فحصك (${b.testName}) جاهزة 📄`,
        en: `Your lab result (${b.testName}) is ready 📄`,
        ku: `ئەنجامی پشکنینی تۆ (${b.testName}) ئامادەیە 📄`,
      },
      "/lab-results",
      b._id,
    );
    return { resultId };
  },
});

export type ResultView = {
  _id: Doc<"lab_results">["_id"];
  fileName?: string;
  mimeType?: string;
  size?: number;
  notes?: string;
  uploadedAt: number;
  bookingId: Doc<"lab_bookings">["_id"];
  bookingNumber: string;
  testName: string;
  laboratoryName: string;
};

async function enrichResult(ctx: QueryCtx, r: Doc<"lab_results">): Promise<ResultView> {
  const b = await ctx.db.get(r.labBookingId);
  const lab = await ctx.db.get(r.laboratoryId);
  return {
    _id: r._id,
    fileName: r.fileName,
    mimeType: r.mimeType,
    size: r.size,
    notes: r.notes,
    uploadedAt: r.uploadedAt,
    bookingId: r.labBookingId,
    bookingNumber: b?.bookingNumber ?? "—",
    testName: b?.testName ?? "—",
    laboratoryName: lab?.name ?? "—",
  };
}

/** Patient's own results ("نتائج فحوصاتي"). */
export const myResults = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const rows = await ctx.db
      .query("lab_results")
      .withIndex("by_patient", (q) => q.eq("patientId", auth.user._id))
      .collect();
    rows.sort((a, b) => b.uploadedAt - a.uploadedAt);
    return await Promise.all(rows.map((r) => enrichResult(ctx, r)));
  },
});

/** Results for a booking — the laboratory (owner) or the patient (owner). */
export const resultsForBooking = query({
  args: { bookingId: v.id("lab_bookings") },
  handler: async (ctx, { bookingId }) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireUser(ctx);
    const b = await ctx.db.get(bookingId);
    if (b === null) throw new ConvexError("not_found");
    const lab = await ctx.db.get(b.laboratoryId);
    const allowed =
      b.patientId === auth.user._id || lab?.userId === auth.user._id;
    if (!allowed) throw new ConvexError("not_authorized");
    const rows = await ctx.db
      .query("lab_results")
      .withIndex("by_booking", (q) => q.eq("labBookingId", bookingId))
      .collect();
    rows.sort((a, b2) => b2.uploadedAt - a.uploadedAt);
    return await Promise.all(rows.map((r) => enrichResult(ctx, r)));
  },
});

/** Result file URL — only the owning patient, the laboratory, or an admin. */
export const getResultUrl = query({
  args: { resultId: v.id("lab_results") },
  handler: async (ctx, { resultId }) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireUser(ctx);
    const r = await ctx.db.get(resultId);
    if (r === null) throw new ConvexError("not_found");
    const lab = await ctx.db.get(r.laboratoryId);
    const allowed =
      r.patientId === auth.user._id ||
      lab?.userId === auth.user._id ||
      auth.user.role === ROLES.ADMIN;
    if (!allowed) throw new ConvexError("not_authorized");
    return await ctx.storage.getUrl(r.storageId);
  },
});

export const deleteResult = mutation({
  args: { resultId: v.id("lab_results") },
  handler: async (ctx, { resultId }) => {
    assertFeatureEnabled("laboratories");
    const auth = await requireRole(ctx, [ROLES.LABORATORY, ROLES.ADMIN]);
    const r = await ctx.db.get(resultId);
    if (r === null) throw new ConvexError("not_found");
    const lab = await ctx.db.get(r.laboratoryId);
    if (lab?.userId !== auth.user._id && auth.user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    await ctx.storage.delete(r.storageId);
    await ctx.db.delete(resultId);
    return { ok: true };
  },
});
