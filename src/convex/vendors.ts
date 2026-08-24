import { ConvexError, v } from "convex/values";
import { mutation, query, QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { requireUser } from "./lib/helpers";
import { featureEnabled } from "./lib/features";
import { ACCOUNT_STATUS, APPROVAL_STATUS, ROLES } from "./schema";

export type VendorKind = "pharmacy" | "laboratory";
type VendorRow = Doc<"pharmacies"> | Doc<"laboratories">;

export type VendorSearchResult = {
  id: Doc<"pharmacies">["_id"] | Doc<"laboratories">["_id"];
  kind: VendorKind;
  name: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  isVerified: boolean;
  area?: { ar: string; en: string; ku: string } | null;
  governorate?: { ar: string; en: string; ku: string } | null;
  lat?: number;
  lng?: number;
};

async function vendorResult(
  ctx: QueryCtx,
  row: VendorRow,
  kind: VendorKind,
): Promise<VendorSearchResult> {
  const area = row.areaId ? await ctx.db.get(row.areaId) : null;
  const governorate = area ? await ctx.db.get(area.governorateId) : null;
  return {
    id: row._id,
    kind,
    name: row.name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    address: row.address,
    isVerified: row.isVerified,
    area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
    governorate: governorate
      ? { ar: governorate.nameAr, en: governorate.nameEn, ku: governorate.nameKu }
      : null,
    lat: row.lat,
    lng: row.lng,
  };
}

/**
 * Public discovery — find a pharmacy / laboratory near you.
 * Only approved profiles of non-suspended accounts are listed.
 */
export const search = query({
  args: {
    kind: v.optional(
      v.union(v.literal("pharmacy"), v.literal("laboratory")),
    ),
    governorateId: v.optional(v.id("governorates")),
    areaId: v.optional(v.id("areas")),
    query: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Vendor discovery is disabled in the v1 MVP; approved vendors are still
    // stored but never surfaced until the feature flag is turned on.
    const enabledKinds: VendorKind[] = [];
    if (featureEnabled("pharmacies")) enabledKinds.push("pharmacy");
    if (featureEnabled("laboratories")) enabledKinds.push("laboratory");
    if (enabledKinds.length === 0) return [];
    const requestedKinds: VendorKind[] =
      args.kind === undefined ? ["pharmacy", "laboratory"] : [args.kind];
    if (!requestedKinds.some((k) => enabledKinds.includes(k))) return [];

    const tables: {
      table: "pharmacies" | "laboratories";
      kind: VendorKind;
    }[] =
      args.kind === undefined
        ? [
            { table: "pharmacies", kind: "pharmacy" },
            { table: "laboratories", kind: "laboratory" },
          ]
        : args.kind === "pharmacy"
          ? [{ table: "pharmacies", kind: "pharmacy" }]
          : [{ table: "laboratories", kind: "laboratory" }];

    const results: VendorSearchResult[] = [];
    for (const { table, kind } of tables) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_status", (q) => q.eq("status", APPROVAL_STATUS.APPROVED))
        .collect();
      for (const row of rows) {
        const user = await ctx.db.get(row.userId);
        if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) continue;

        if (args.areaId) {
          if (row.areaId !== args.areaId) continue;
        } else if (args.governorateId) {
          const area = row.areaId ? await ctx.db.get(row.areaId) : null;
          if (area === null || area.governorateId !== args.governorateId) continue;
        }

        if (args.query) {
          const q = args.query.trim().toLowerCase();
          const nameMatch =
            row.name.toLowerCase().includes(q) ||
            (row.address ?? "").toLowerCase().includes(q);
          if (!nameMatch) continue;
        }

        results.push(await vendorResult(ctx, row, kind));
      }
    }

    results.sort((a, b) => {
      if (b.isVerified !== a.isVerified) return b.isVerified ? 1 : -1;
      return a.name.localeCompare(b.name, "ar");
    });
    return results;
  },
});

/**
 * Public vendor detail page — a single approved pharmacy/laboratory.
 * Only approved profiles of non-suspended accounts are shown; anything
 * else (pending/rejected, suspended owner) returns null.
 */
export const get = query({
  args: {
    kind: v.union(v.literal("pharmacy"), v.literal("laboratory")),
    id: v.union(v.id("pharmacies"), v.id("laboratories")),
  },
  handler: async (ctx, args) => {
    if (args.kind === "pharmacy" && !featureEnabled("pharmacies")) return null;
    if (args.kind === "laboratory" && !featureEnabled("laboratories")) return null;
    const row = await ctx.db.get(args.id);
    if (row === null) return null;
    // `id` is a union of both tables, but Convex ids embed a table prefix so
    // `db.get` only resolves rows from the matching table. Verify the table
    // matches the `kind` param to reject cross-table ids.
    const tableOfRow = (
      row as unknown as { _tableName: "pharmacies" | "laboratories" }
    )._tableName;
    const rowKind = tableOfRow === "pharmacies" ? "pharmacy" : "laboratory";
    if (rowKind !== args.kind) return null;

    if (row.status !== APPROVAL_STATUS.APPROVED) return null;
    const user = await ctx.db.get(row.userId);
    if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) return null;

    const area = row.areaId ? await ctx.db.get(row.areaId) : null;
    const governorate = area ? await ctx.db.get(area.governorateId) : null;
    return {
      kind: args.kind as VendorKind,
      name: row.name,
      phone: row.phone,
      whatsapp: row.whatsapp,
      address: row.address,
      isVerified: row.isVerified,
      area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
      governorate: governorate
        ? { ar: governorate.nameAr, en: governorate.nameEn, ku: governorate.nameKu }
        : null,
    };
  },
});

/**
 * Pharmacy & laboratory profiles — the second stage of the platform.
 * A signed-in user registers their pharmacy/lab, it lands in `pending`,
 * and an admin approves it from the admin panel. The public discovery
 * surfaces (find a pharmacy / lab near you) come in a later phase.
 */

export const registerPharmacy = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    if (args.name.trim().length < 2) throw new ConvexError("invalid_input");

    const now = Date.now();
    const existing = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    const data = {
      userId: auth.user._id,
      name: args.name.trim(),
      phone: args.phone?.trim() || undefined,
      whatsapp: args.whatsapp?.trim() || undefined,
      address: args.address?.trim() || undefined,
      areaId: args.areaId,
      status: APPROVAL_STATUS.PENDING,
      isVerified: false,
      updatedAt: now,
    };

    let profileId;
    if (existing === null) {
      profileId = await ctx.db.insert("pharmacies", {
        ...data,
        isDemo: false,
        createdAt: now,
      });
    } else {
      profileId = existing._id;
      await ctx.db.patch(existing._id, data);
    }

    await ctx.db.patch(auth.user._id, {
      role: ROLES.PHARMACY,
      name: args.name.trim(),
      fullName: args.name.trim(),
    });
    return { profileId };
  },
});

export const registerLaboratory = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    if (args.name.trim().length < 2) throw new ConvexError("invalid_input");

    const now = Date.now();
    const existing = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    const data = {
      userId: auth.user._id,
      name: args.name.trim(),
      phone: args.phone?.trim() || undefined,
      whatsapp: args.whatsapp?.trim() || undefined,
      address: args.address?.trim() || undefined,
      areaId: args.areaId,
      status: APPROVAL_STATUS.PENDING,
      isVerified: false,
      updatedAt: now,
    };

    let profileId;
    if (existing === null) {
      profileId = await ctx.db.insert("laboratories", {
        ...data,
        isDemo: false,
        createdAt: now,
      });
    } else {
      profileId = existing._id;
      await ctx.db.patch(existing._id, data);
    }

    await ctx.db.patch(auth.user._id, {
      role: ROLES.LABORATORY,
      name: args.name.trim(),
      fullName: args.name.trim(),
    });
    return { profileId };
  },
});

export const myPharmacy = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const profile = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    const area = profile?.areaId ? await ctx.db.get(profile.areaId) : null;
    return {
      user: auth.user,
      profile,
      area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
    };
  },
});

export const myLaboratory = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const profile = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    const area = profile?.areaId ? await ctx.db.get(profile.areaId) : null;
    return {
      user: auth.user,
      profile,
      area: area ? { ar: area.nameAr, en: area.nameEn, ku: area.nameKu } : null,
    };
  },
});

export const updatePharmacy = mutation({
  args: {
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    const profile = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (profile === null) throw new ConvexError("not_found");
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined && args.name.trim().length >= 2)
      patch.name = args.name.trim();
    if (args.phone !== undefined) patch.phone = args.phone.trim() || undefined;
    if (args.whatsapp !== undefined)
      patch.whatsapp = args.whatsapp.trim() || undefined;
    if (args.address !== undefined)
      patch.address = args.address.trim() || undefined;
    if (args.areaId !== undefined) patch.areaId = args.areaId;
    await ctx.db.patch(profile._id, patch);
    return { ok: true };
  },
});

export const updateLaboratory = mutation({
  args: {
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    const profile = await ctx.db
      .query("laboratories")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (profile === null) throw new ConvexError("not_found");
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined && args.name.trim().length >= 2)
      patch.name = args.name.trim();
    if (args.phone !== undefined) patch.phone = args.phone.trim() || undefined;
    if (args.whatsapp !== undefined)
      patch.whatsapp = args.whatsapp.trim() || undefined;
    if (args.address !== undefined)
      patch.address = args.address.trim() || undefined;
    if (args.areaId !== undefined) patch.areaId = args.areaId;
    await ctx.db.patch(profile._id, patch);
    return { ok: true };
  },
});
