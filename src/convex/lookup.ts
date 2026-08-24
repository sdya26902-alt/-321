import { v } from "convex/values";
import { query } from "./_generated/server";

export const specialties = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("specialties")
      .order("asc")
      .collect()
      .then((rows) => rows.sort((a, b) => a.sortOrder - b.sortOrder));
  },
});

export const governorates = query({
  args: { includeInactive: v.optional(v.boolean()) },
  handler: async (ctx, { includeInactive }) => {
    const rows = await ctx.db.query("governorates").collect();
    return rows
      .filter((g) => includeInactive || g.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },
});

export const areasForGovernorate = query({
  args: { governorateId: v.optional(v.id("governorates")) },
  handler: async (ctx, { governorateId }) => {
    if (governorateId === undefined) return [];
    return await ctx.db
      .query("areas")
      .withIndex("by_governorate", (q) => q.eq("governorateId", governorateId))
      .collect()
      .then((rows) => rows.sort((a, b) => a.sortOrder - b.sortOrder));
  },
});

export const allAreas = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("areas").collect();
    return rows.sort((a, b) => a.sortOrder - b.sortOrder);
  },
});
