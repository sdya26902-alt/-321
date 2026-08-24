export const ERROR_KEYS: Record<string, string> = {
  not_authenticated: "error.not_authenticated",
  not_authorized: "error.not_authorized",
  suspended: "error.suspended",
  slot_taken: "error.slot_taken",
  past_date: "error.past_date",
  day_full: "error.day_full",
  cannot_cancel: "error.cannot_cancel",
  cannot_reschedule: "error.cannot_reschedule",
  already_reviewed: "error.already_reviewed",
  not_completed: "error.not_completed",
  too_early: "error.too_early",
  invalid_input: "error.invalid_input",
  already_doctor: "error.already_doctor",
  doctor_pending: "error.doctor_pending",
  not_found: "error.not_found",
  specialty_in_use: "error.specialty_in_use",
  provider_not_connected: "pay.providerNotConnected",
  product_unavailable: "error.product_unavailable",
  out_of_stock: "error.out_of_stock",
  prescription_required: "error.prescription_required",
  cannot_upload_result: "error.cannot_upload_result",
  cannot_update: "error.cannot_update",
  feature_disabled: "error.feature_disabled",
};

/** Pull the error code from a Convex error or thrown value. */
export function errorCode(err: unknown): string | null {
  if (err && typeof err === "object") {
    const anyErr = err as { data?: unknown; message?: unknown };
    if (typeof anyErr.data === "string") return anyErr.data;
    if (
      anyErr.data &&
      typeof anyErr.data === "object" &&
      "code" in (anyErr.data as object)
    ) {
      const code = (anyErr.data as { code?: unknown }).code;
      if (typeof code === "string") return code;
    }
    const message = typeof anyErr.message === "string" ? anyErr.message : "";
    const match = message.match(/ConvexError: (\w+)/);
    if (match) return match[1];
  }
  return null;
}
