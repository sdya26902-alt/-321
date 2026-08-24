import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { ACCOUNT_STATUS, LANGUAGES, ROLES } from "./schema";
import { requireUser } from "./lib/helpers";

/** Current user + their patient row (area, address, notes) for the patient app. */
export const myProfile = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const patient = await ctx.db
      .query("patients")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    return {
      user: auth.user,
      patient,
    };
  },
});

/**
 * Called by the client right after a successful phone-OTP sign-in.
 * Idempotent: fills in the default role (patient), language and phone on the
 * auth user, and creates the patient profile row the first time.
 * Seeded doctor/admin accounts already have a role and are left untouched.
 */
export const ensureProfile = mutation({
  args: {},
  handler: async (ctx) => {
    const auth = await requireUser(ctx);
    const { user } = auth;
    const patch: Record<string, unknown> = {};

    if (user.role === undefined) patch.role = ROLES.PATIENT;
    if (user.language === undefined) patch.language = "ar";
    if (user.status === undefined) patch.status = ACCOUNT_STATUS.ACTIVE;

    if (user.phone === undefined) {
      // Recover the phone from the auth account used to sign in.
      const accounts = await ctx.db
        .query("authAccounts")
        .filter((q) => q.eq(q.field("userId"), user._id))
        .collect();
      const phoneAccount = accounts.find((a) => a.provider === "phone-otp");
      if (phoneAccount) patch.phone = phoneAccount.providerAccountId;
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(user._id, patch);
    }

    const finalRole = (patch.role as string) ?? user.role;
    if (finalRole === ROLES.PATIENT) {
      const existing = await ctx.db
        .query("patients")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();
      if (existing === null) {
        await ctx.db.insert("patients", {
          userId: user._id,
          createdAt: Date.now(),
        });
      }
    }
    return { ok: true };
  },
});

export const updateProfile = mutation({
  args: {
    fullName: v.optional(v.string()),
    gender: v.optional(v.union(v.literal("male"), v.literal("female"))),
    dob: v.optional(v.string()),
    language: v.optional(v.union(...LANGUAGES.map((l) => v.literal(l)))),
    emergencyPhone: v.optional(v.string()),
    address: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const auth = await requireUser(ctx);
    const patch: Record<string, unknown> = {};
    if (args.fullName !== undefined && args.fullName.trim().length > 0) {
      patch.fullName = args.fullName.trim();
      patch.name = args.fullName.trim();
    }
    if (args.gender !== undefined) patch.gender = args.gender;
    if (args.dob !== undefined) patch.dob = args.dob;
    if (args.language !== undefined) patch.language = args.language;

    if (args.fullName !== undefined && args.fullName.trim().length === 0) {
      throw new ConvexError("invalid_input");
    }
    await ctx.db.patch(auth.user._id, patch);

    const patient = await ctx.db
      .query("patients")
      .withIndex("by_user", (q) => q.eq("userId", auth.user._id))
      .first();
    if (patient !== null) {
      const patientPatch: Record<string, unknown> = {};
      if (args.emergencyPhone !== undefined)
        patientPatch.emergencyPhone = args.emergencyPhone.trim() || undefined;
      if (args.address !== undefined)
        patientPatch.address = args.address.trim() || undefined;
      if (args.areaId !== undefined) patientPatch.areaId = args.areaId;
      if (args.notes !== undefined)
        patientPatch.notes = args.notes.trim() || undefined;
      if (Object.keys(patientPatch).length > 0) {
        await ctx.db.patch(patient._id, patientPatch);
      }
    }
    return { ok: true };
  },
});
