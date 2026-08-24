import { httpActionGeneric, httpRouter } from "convex/server";
import { auth } from "./auth";
import { internal } from "./_generated/api";

const http = httpRouter();

auth.addHttpRoutes(http);

/**
 * Payment provider webhook — the single server-side verification entry point.
 *
 * Security & idempotency:
 *  - Requests are rejected with 401 unless `x-webhook-secret` matches the
 *    admin-set secret (settings key `paymentWebhookSecret`). While unset, the
 *    endpoint is inert (401) — nothing can be forged through it.
 *  - The webhook only calls an internal mutation (`applyWebhookPayment`) that
 *    looks the payment up by reference and no-ops when it is already paid, so
 *    duplicate deliveries never double-charge or duplicate commissions.
 *  - No payment secrets, CVVs, or card numbers are ever accepted or logged.
 */
http.route({
  path: "/api/payment/webhook",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    const headers = { "content-type": "application/json" };

    const secret = await ctx.runQuery(internal.payment.getWebhookSecret);
    const header = request.headers.get("x-webhook-secret");
    if (secret === null || !header || header !== secret) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers,
      });
    }

    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(JSON.stringify({ error: "invalid_body" }), {
        status: 400,
        headers,
      });
    }

    const reference = typeof payload.reference === "string" ? payload.reference : null;
    if (reference === null) {
      return new Response(JSON.stringify({ error: "missing_reference" }), {
        status: 400,
        headers,
      });
    }

    try {
      const result = await ctx.runMutation(internal.payments.applyWebhookPayment, {
        reference,
        transactionId:
          typeof payload.transactionId === "string" ? payload.transactionId : undefined,
        status: typeof payload.status === "string" ? payload.status : undefined,
      });
      return new Response(JSON.stringify(result), { status: 200, headers });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown";
      return new Response(JSON.stringify({ error: message }), { status: 404, headers });
    }
  }),
});

export default http;
