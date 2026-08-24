import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/helpers";

export const listMine = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 50 }) => {
    const auth = await requireUser(ctx);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .order("desc")
      .take(limit);
    return rows.map((n) => ({
      _id: n._id,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      relatedId: n.relatedId ?? null,
      isRead: n.isRead,
      readAt: n.readAt ?? null,
      createdAt: n.createdAt,
    }));
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .filter((q) => q.eq(q.field("isRead"), false))
      .collect();
    return rows.length;
  },
});

export const markRead = mutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, { id }) => {
    const auth = await requireUser(ctx);
    const notification = await ctx.db.get(id);
    if (notification === null || notification.userId !== auth.user._id)
      throw new Error("not found");
    if (!notification.isRead) {
      await ctx.db.patch(id, { isRead: true, readAt: Date.now() });
    }
    return { ok: true };
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .filter((q) => q.eq(q.field("isRead"), false))
      .collect();
    const now = Date.now();
    for (const row of rows) await ctx.db.patch(row._id, { isRead: true, readAt: now });
    return { ok: true };
  },
});

/** Delete one of the signed-in user's own notifications. */
export const remove = mutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, { id }) => {
    const auth = await requireUser(ctx);
    const notification = await ctx.db.get(id);
    if (notification === null || notification.userId !== auth.user._id)
      throw new Error("not found");
    await ctx.db.delete(id);
    return { ok: true };
  },
});
