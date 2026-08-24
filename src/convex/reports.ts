import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/helpers";
import { REPORT_STATUS } from "./schema";

/** Patient/doctor reports a problem. */
export const create = mutation({
  args: {
    subject: v.string(),
    message: v.string(),
  },
  handler: async (ctx, { subject, message }) => {
    const auth = await requireUser(ctx);
    const subjectClean = subject.trim();
    const messageClean = message.trim();
    if (subjectClean.length < 3 || messageClean.length < 5)
      throw new ConvexError("invalid_input");
    await ctx.db.insert("reports", {
      userId: auth.user._id,
      subject: subjectClean,
      message: messageClean,
      status: REPORT_STATUS.OPEN,
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const rows = await ctx.db
      .query("reports")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .order("desc")
      .collect();
    return rows;
  },
});
