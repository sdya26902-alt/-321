import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { notify, requireRole } from "./lib/helpers";
import { APPOINTMENT_STATUS, NOTIFICATION_TYPE, ROLES } from "./schema";

export type ReviewView = {
  _id: Doc<"reviews">["_id"];
  appointmentId: Doc<"appointments">["_id"];
  patientName: string;
  rating: number;
  comment?: string;
  createdAt: number;
  status: string;
};

async function toView(
  ctx: QueryCtx,
  review: Doc<"reviews">,
): Promise<ReviewView> {
  const patient = await ctx.db.get(review.patientId);
  return {
    _id: review._id,
    appointmentId: review.appointmentId,
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    status: review.status,
  };
}

/** Patient rates a completed appointment. One review per appointment. */
export const create = mutation({
  args: {
    appointmentId: v.id("appointments"),
    rating: v.number(),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, { appointmentId, rating, comment }) => {
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    if (rating < 1 || rating > 5) throw new ConvexError("invalid_input");
    if ((comment ?? "").trim().length > 500) throw new ConvexError("invalid_input");

    const appt = await ctx.db.get(appointmentId);
    if (appt === null) throw new ConvexError("not_found");
    if (appt.patientId !== auth.user._id) throw new ConvexError("not_authorized");
    if (appt.status !== APPOINTMENT_STATUS.COMPLETED)
      throw new ConvexError("not_completed");
    if (appt.reviewed) throw new ConvexError("already_reviewed");

    const existing = await ctx.db
      .query("reviews")
      .withIndex("by_appointment", (q) => q.eq("appointmentId", appointmentId))
      .first();
    if (existing !== null) throw new ConvexError("already_reviewed");

    const doctor = await ctx.db.get(appt.doctorId);
    if (doctor === null) throw new ConvexError("not_found");

    await ctx.db.insert("reviews", {
      appointmentId,
      patientId: auth.user._id,
      doctorId: appt.doctorId,
      rating,
      comment: comment?.trim() || undefined,
      status: "visible",
      createdAt: Date.now(),
    });
    await ctx.db.patch(appt._id, { reviewed: true });

    // Incremental aggregate: keep the doctor's existing rating history and add
    // the new review on top (count never drops when a review is added).
    const oldCount = Math.max(0, doctor.ratingCount);
    const newCount = oldCount + 1;
    const newRating =
      oldCount === 0
        ? rating
        : Math.round(((doctor.rating * oldCount + rating) / newCount) * 10) / 10;
    await ctx.db.patch(appt.doctorId, {
      rating: newRating,
      ratingCount: newCount,
    });

    await notify(
      ctx,
      doctor.userId,
      NOTIFICATION_TYPE.REVIEW_RECEIVED,
      {
        ar: `حصلت على تقييم ${rating} من 5`,
        en: `You received a ${rating}/5 rating`,
        ku: `تۆ پلەی ${rating} لە 5 وەرگرت`,
      },
      "/doctor/reviews",
    );
    return { ok: true };
  },
});

/** Public visible reviews for a doctor profile page. */
export const listForDoctor = query({
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, { doctorId }) => {
    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctorId))
      .filter((q) => q.eq(q.field("status"), "visible"))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return await Promise.all(rows.slice(0, 50).map((r) => toView(ctx, r)));
  },
});

/** Reviews for the signed-in doctor (including hidden ones, flagged). */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireRole(ctx, [ROLES.DOCTOR]);
    const doctor = await ctx.db
      .query("doctors")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (doctor === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_doctor", (q) => q.eq("doctorId", doctor._id))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return await Promise.all(rows.map((r) => toView(ctx, r)));
  },
});
