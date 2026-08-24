import { ConvexError } from "convex/values";

/**
 * MVP feature flags.
 *
 * The v1 product focuses on doctor/clinic appointment booking. The services
 * below are fully built (schema, queries, mutations, pages) but are hidden
 * from the v1 UI and blocked at the API layer. Nothing needs to be rebuilt
 * to bring one back: flip its flag to `true`, restore its routes/nav links
 * in `src/main.tsx` and the shells, and the existing code works again.
 */
export const FEATURE_FLAGS = {
  consultations: false,
  pharmacies: false,
  laboratories: false,
} as const;

export type FeatureKey = keyof typeof FEATURE_FLAGS;

export function featureEnabled(feature: FeatureKey): boolean {
  return FEATURE_FLAGS[feature];
}

/** Throws `feature_disabled` when the service is off in the current build. */
export function assertFeatureEnabled(feature: FeatureKey): void {
  if (!FEATURE_FLAGS[feature]) {
    throw new ConvexError("feature_disabled");
  }
}
