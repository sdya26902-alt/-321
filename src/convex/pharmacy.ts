import { ConvexError, v } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { genBookingNumber, notify, requireRole, requireUser } from "./lib/helpers";
import { assertFeatureEnabled } from "./lib/features";
import {
  ACCOUNT_STATUS,
  APPROVAL_STATUS,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
  PRESCRIPTION_STATUS,
  ROLES,
} from "./schema";

/**
 * Pharmacy service — products catalogue, COD orders, and Rx-only items that
 * require a prescription upload (never sold directly without verification).
 */

export type ProductView = Doc<"pharmacy_products"> & {
  pharmacyName: string;
  pharmacyApproved: boolean;
};

async function requirePharmacyOwner(
  ctx: QueryCtx,
  pharmacyId: Doc<"pharmacies">["_id"],
) {
  const auth = await requireUser(ctx);
  const pharmacy = await ctx.db.get(pharmacyId);
  if (pharmacy === null || pharmacy.userId !== auth.user._id) {
    throw new ConvexError("not_authorized");
  }
  return { auth, pharmacy };
}

async function assertPharmacyApproved(ctx: QueryCtx, pharmacyId: Doc<"pharmacies">["_id"]) {
  const pharmacy = await ctx.db.get(pharmacyId);
  if (pharmacy === null) throw new ConvexError("not_found");
  if (pharmacy.status !== APPROVAL_STATUS.APPROVED) {
    throw new ConvexError("not_found");
  }
  const user = await ctx.db.get(pharmacy.userId);
  if (user === null || user.status === ACCOUNT_STATUS.SUSPENDED) {
    throw new ConvexError("not_found");
  }
  return pharmacy;
}

// ---------------------------------------------------------------------------
// Public catalogue
// ---------------------------------------------------------------------------

/** Active products of an approved pharmacy. */
export const listProducts = query({
  args: { pharmacyId: v.id("pharmacies") },
  handler: async (ctx, { pharmacyId }) => {
    assertFeatureEnabled("pharmacies");
    const pharmacy = await assertPharmacyApproved(ctx, pharmacyId);
    const rows = await ctx.db
      .query("pharmacy_products")
      .withIndex("by_pharmacy", (q) =>
        q.eq("pharmacyId", pharmacyId).eq("isActive", true),
      )
      .collect();
    rows.sort((a, b) => a.name.localeCompare(b.name, "ar"));
    return rows.map((p) => ({
      ...p,
      pharmacyName: pharmacy.name,
      pharmacyApproved: true,
    }));
  },
});

export const getProduct = query({
  args: { id: v.id("pharmacy_products") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("pharmacies");
    const p = await ctx.db.get(id);
    if (p === null) throw new ConvexError("not_found");
    const pharmacy = await assertPharmacyApproved(ctx, p.pharmacyId);
    if (!p.isActive) throw new ConvexError("not_found");
    return { ...p, pharmacyName: pharmacy.name, pharmacyApproved: true };
  },
});

// ---------------------------------------------------------------------------
// Pharmacy owner — products CRUD
// ---------------------------------------------------------------------------

export const getUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("pharmacies");
    await requireRole(ctx, [ROLES.PHARMACY, ROLES.PATIENT, ROLES.LABORATORY]);
    return await ctx.storage.generateUploadUrl();
  },
});

export const addProduct = mutation({
  args: {
    name: v.string(),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.number(),
    image: v.optional(v.string()),
    quantity: v.number(),
    requiresPrescription: v.boolean(),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PHARMACY]);
    if (args.name.trim().length < 2) throw new ConvexError("invalid_input");
    if (args.price < 0 || args.quantity < 0) throw new ConvexError("invalid_input");
    const pharmacy = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (pharmacy === null) throw new ConvexError("not_found");
    const id = await ctx.db.insert("pharmacy_products", {
      pharmacyId: pharmacy._id,
      name: args.name.trim(),
      category: args.category?.trim() || undefined,
      description: args.description?.trim() || undefined,
      price: args.price,
      image: args.image,
      quantity: args.quantity,
      requiresPrescription: args.requiresPrescription,
      isActive: true,
      createdAt: Date.now(),
    });
    return { productId: id };
  },
});

export const updateProduct = mutation({
  args: {
    productId: v.id("pharmacy_products"),
    name: v.optional(v.string()),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.optional(v.number()),
    image: v.optional(v.string()),
    quantity: v.optional(v.number()),
    requiresPrescription: v.optional(v.boolean()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("pharmacies");
    const product = await ctx.db.get(args.productId);
    if (product === null) throw new ConvexError("not_found");
    await requirePharmacyOwner(ctx, product.pharmacyId);
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined && args.name.trim().length >= 2)
      patch.name = args.name.trim();
    if (args.category !== undefined) patch.category = args.category.trim() || undefined;
    if (args.description !== undefined)
      patch.description = args.description.trim() || undefined;
    if (args.price !== undefined) {
      if (args.price < 0) throw new ConvexError("invalid_input");
      patch.price = args.price;
    }
    if (args.image !== undefined) patch.image = args.image || undefined;
    if (args.quantity !== undefined) {
      if (args.quantity < 0) throw new ConvexError("invalid_input");
      patch.quantity = args.quantity;
    }
    if (args.requiresPrescription !== undefined)
      patch.requiresPrescription = args.requiresPrescription;
    if (args.isActive !== undefined) patch.isActive = args.isActive;
    await ctx.db.patch(args.productId, patch);
    return { ok: true };
  },
});

export const deleteProduct = mutation({
  args: { productId: v.id("pharmacy_products") },
  handler: async (ctx, { productId }) => {
    assertFeatureEnabled("pharmacies");
    const product = await ctx.db.get(productId);
    if (product === null) throw new ConvexError("not_found");
    await requirePharmacyOwner(ctx, product.pharmacyId);
    await ctx.db.delete(productId);
    return { ok: true };
  },
});

/** Products owned by the signed-in pharmacy (all statuses). */
export const myProducts = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PHARMACY]);
    const pharmacy = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (pharmacy === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("pharmacy_products")
      .withIndex("by_pharmacy", (q) => q.eq("pharmacyId", pharmacy._id))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return rows;
  },
});

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

const ITEM_ARG = v.object({
  productId: v.id("pharmacy_products"),
  quantity: v.number(),
  // For Rx-only products the patient uploads their prescription first
  // (pharmacy.getUploadUrl) and passes the storage id here.
  prescriptionStorageId: v.optional(v.id("_storage")),
  prescriptionFileName: v.optional(v.string()),
});

/** Patient places an order — cash on delivery only for the MVP. */
export const createOrder = mutation({
  args: {
    pharmacyId: v.id("pharmacies"),
    items: v.array(ITEM_ARG),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const pharmacy = await assertPharmacyApproved(ctx, args.pharmacyId);
    if (args.items.length === 0) throw new ConvexError("invalid_input");

    let total = 0;
    const snapshots: {
      productId: Doc<"pharmacy_products">["_id"];
      productName: string;
      price: number;
      quantity: number;
      requiresPrescription: boolean;
      prescriptionStorageId?: Id<"_storage">;
      prescriptionFileName?: string;
    }[] = [];

    for (const item of args.items) {
      if (item.quantity <= 0 || !Number.isInteger(item.quantity)) {
        throw new ConvexError("invalid_input");
      }
      const product = await ctx.db.get(item.productId);
      if (product === null || product.pharmacyId !== pharmacy._id || !product.isActive) {
        throw new ConvexError("product_unavailable");
      }
      if (product.quantity < item.quantity) throw new ConvexError("out_of_stock");
      if (product.requiresPrescription && !item.prescriptionStorageId) {
        throw new ConvexError("prescription_required");
      }
      total += product.price * item.quantity;
      snapshots.push({
        productId: product._id,
        productName: product.name,
        price: product.price,
        quantity: item.quantity,
        requiresPrescription: product.requiresPrescription,
        prescriptionStorageId: item.prescriptionStorageId,
        prescriptionFileName: item.prescriptionFileName,
      });
      // Reserve stock atomically inside this mutation (prevent overselling).
      await ctx.db.patch(product._id, { quantity: product.quantity - item.quantity });
    }

    const now = Date.now();
    const orderId = await ctx.db.insert("orders", {
      orderNumber: await genBookingNumber(ctx),
      patientId: auth.user._id,
      pharmacyId: pharmacy._id,
      status: ORDER_STATUS.PENDING,
      total,
      paymentMethod: "cod",
      note: args.note?.trim() || undefined,
      createdAt: now,
    });
    for (const s of snapshots) {
      await ctx.db.insert("order_items", {
        orderId,
        pharmacyId: pharmacy._id,
        productId: s.productId,
        productName: s.productName,
        price: s.price,
        quantity: s.quantity,
        requiresPrescription: s.requiresPrescription,
        prescriptionStorageId: s.prescriptionStorageId,
        prescriptionFileName: s.prescriptionFileName,
        prescriptionStatus: s.requiresPrescription
          ? PRESCRIPTION_STATUS.PENDING
          : PRESCRIPTION_STATUS.APPROVED,
        createdAt: now,
      });
    }

    await notify(
      ctx,
      pharmacy.userId,
      NOTIFICATION_TYPE.ORDER_CREATED,
      {
        ar: `طلب جديد برقم ${(await ctx.db.get(orderId))?.orderNumber ?? ""}`,
        en: `New order ${(await ctx.db.get(orderId))?.orderNumber ?? ""}`,
        ku: `داواکاری نوێ ${(await ctx.db.get(orderId))?.orderNumber ?? ""}`,
      },
      "/pharmacy",
      orderId,
    );
    return { orderId, orderNumber: (await ctx.db.get(orderId))?.orderNumber };
  },
});

export type OrderView = {
  _id: Doc<"orders">["_id"];
  orderNumber: string;
  status: string;
  total: number;
  paymentMethod: string;
  note?: string;
  createdAt: number;
  pharmacyId: Doc<"pharmacies">["_id"];
  pharmacyName: string;
  patientId: Doc<"users">["_id"];
  patientName: string;
  patientPhone?: string;
  items: {
    _id: Doc<"order_items">["_id"];
    productId: Doc<"pharmacy_products">["_id"];
    productName: string;
    price: number;
    quantity: number;
    requiresPrescription: boolean;
    prescriptionStatus: string;
    prescriptionFileName?: string;
  }[];
};

async function enrichOrder(ctx: QueryCtx, o: Doc<"orders">): Promise<OrderView> {
  const pharmacy = await ctx.db.get(o.pharmacyId);
  const patient = await ctx.db.get(o.patientId);
  const items = await ctx.db
    .query("order_items")
    .withIndex("by_order", (q) => q.eq("orderId", o._id))
    .collect();
  return {
    _id: o._id,
    orderNumber: o.orderNumber,
    status: o.status,
    total: o.total,
    paymentMethod: o.paymentMethod,
    note: o.note,
    createdAt: o.createdAt,
    pharmacyId: o.pharmacyId,
    pharmacyName: pharmacy?.name ?? "—",
    patientId: o.patientId,
    patientName: patient?.fullName ?? patient?.name ?? "مريض",
    patientPhone: patient?.phone,
    items: items.map((i) => ({
      _id: i._id,
      productId: i.productId,
      productName: i.productName,
      price: i.price,
      quantity: i.quantity,
      requiresPrescription: i.requiresPrescription,
      prescriptionStatus: i.prescriptionStatus,
      prescriptionFileName: i.prescriptionFileName,
    })),
  };
}

export const myOrders = query({
  args: {},
  handler: async (ctx) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const rows = await ctx.db
      .query("orders")
      .withIndex("by_patient", (q) => q.eq("patientId", auth.user._id))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return await Promise.all(rows.map((o) => enrichOrder(ctx, o)));
  },
});

export const getOrder = query({
  args: { id: v.id("orders") },
  handler: async (ctx, { id }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireUser(ctx);
    const o = await ctx.db.get(id);
    if (o === null) throw new ConvexError("not_found");
    const pharmacy = await ctx.db.get(o.pharmacyId);
    const isPharmacy = pharmacy?.userId === auth.user._id;
    if (o.patientId !== auth.user._id && !isPharmacy && auth.user.role !== ROLES.ADMIN) {
      throw new ConvexError("not_authorized");
    }
    return await enrichOrder(ctx, o);
  },
});

export const listOrders = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PHARMACY]);
    const pharmacy = await ctx.db
      .query("pharmacies")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (pharmacy === null) throw new ConvexError("not_found");
    const rows = await ctx.db
      .query("orders")
      .withIndex("by_pharmacy", (q) => q.eq("pharmacyId", pharmacy._id))
      .collect();
    const filtered = status ? rows.filter((o) => o.status === status) : rows;
    filtered.sort((a, b) => b.createdAt - a.createdAt);
    return await Promise.all(filtered.map((o) => enrichOrder(ctx, o)));
  },
});

async function restoreStock(ctx: MutationCtx, orderId: Doc<"orders">["_id"]) {
  const items = await ctx.db
    .query("order_items")
    .withIndex("by_order", (q) => q.eq("orderId", orderId))
    .collect();
  for (const item of items) {
    const product = await ctx.db.get(item.productId);
    if (product !== null) {
      await ctx.db.patch(product._id, { quantity: product.quantity + item.quantity });
    }
  }
}

/** Pharmacy updates the order status (confirm / preparing / ready / completed)
 *  or cancels it. Cancelling restores the reserved stock. */
export const updateOrderStatus = mutation({
  args: {
    orderId: v.id("orders"),
    status: v.union(
      v.literal(ORDER_STATUS.CONFIRMED),
      v.literal(ORDER_STATUS.PREPARING),
      v.literal(ORDER_STATUS.READY),
      v.literal(ORDER_STATUS.COMPLETED),
      v.literal(ORDER_STATUS.CANCELLED),
    ),
  },
  handler: async (ctx, { orderId, status }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PHARMACY]);
    const o = await ctx.db.get(orderId);
    if (o === null) throw new ConvexError("not_found");
    const pharmacy = await ctx.db.get(o.pharmacyId);
    if (pharmacy === null || pharmacy.userId !== auth.user._id) {
      throw new ConvexError("not_authorized");
    }
    if (o.status === "cancelled" || o.status === "completed") {
      throw new ConvexError("cannot_update");
    }
    await ctx.db.patch(o._id, { status, updatedAt: Date.now() });
    if (status === "cancelled") {
      await restoreStock(ctx, orderId);
      await ctx.db.patch(o._id, { cancelledBy: "pharmacy" });
    }
    await notify(
      ctx,
      o.patientId,
      NOTIFICATION_TYPE.ORDER_UPDATED,
      {
        ar: `تحديث حالة طلبك ${o.orderNumber}: ${status}`,
        en: `Your order ${o.orderNumber} status: ${status}`,
        ku: `باری داواکاری ${o.orderNumber} گۆڕا: ${status}`,
      },
      "/orders",
      orderId,
    );
    return { ok: true };
  },
});

/** Pharmacy approves/rejects a prescription attached to an order item. */
export const setPrescriptionStatus = mutation({
  args: {
    itemId: v.id("order_items"),
    status: v.union(
      v.literal(PRESCRIPTION_STATUS.APPROVED),
      v.literal(PRESCRIPTION_STATUS.REJECTED),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { itemId, status, note }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PHARMACY]);
    const item = await ctx.db.get(itemId);
    if (item === null) throw new ConvexError("not_found");
    const pharmacy = await ctx.db.get(item.pharmacyId);
    if (pharmacy === null || pharmacy.userId !== auth.user._id) {
      throw new ConvexError("not_authorized");
    }
    await ctx.db.patch(itemId, {
      prescriptionStatus: status,
      prescriptionNote: note?.trim() || undefined,
    });
    return { ok: true };
  },
});

/** Patient cancels their own pending order (stock is restored). */
export const cancelOrder = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireRole(ctx, [ROLES.PATIENT]);
    const o = await ctx.db.get(orderId);
    if (o === null) throw new ConvexError("not_found");
    if (o.patientId !== auth.user._id) throw new ConvexError("not_authorized");
    if (o.status !== "pending") throw new ConvexError("cannot_cancel");
    await ctx.db.patch(o._id, {
      status: "cancelled",
      cancelledBy: "patient",
      updatedAt: Date.now(),
    });
    await restoreStock(ctx, orderId);
    return { ok: true };
  },
});

/** Prescription file URL — only the patient who ordered, the pharmacy, or an
 *  admin may open it. Signed storage URL, never public. */
export const getPrescriptionUrl = query({
  args: { itemId: v.id("order_items") },
  handler: async (ctx, { itemId }) => {
    assertFeatureEnabled("pharmacies");
    const auth = await requireUser(ctx);
    const item = await ctx.db.get(itemId);
    if (item === null) throw new ConvexError("not_found");
    const order = await ctx.db.get(item.orderId);
    if (order === null) throw new ConvexError("not_found");
    const pharmacy = await ctx.db.get(item.pharmacyId);
    const allowed =
      order.patientId === auth.user._id ||
      pharmacy?.userId === auth.user._id ||
      auth.user.role === ROLES.ADMIN;
    if (!allowed) throw new ConvexError("not_authorized");
    if (!item.prescriptionStorageId) return null;
    return await ctx.storage.getUrl(item.prescriptionStorageId);
  },
});
