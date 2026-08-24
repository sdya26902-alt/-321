import { Phone } from "@convex-dev/auth/providers/Phone";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";
import { api } from "../_generated/api";

/**
 * Phone OTP provider for Maw3idi.
 *
 * Login is done with an Iraqi phone number: the user requests a code, the code
 * is "delivered", and the user submits it back to sign in.
 *
 * Delivery seam: `sendVerificationRequest` records the code into the
 * `otp_deliveries` table (channel "demo") and logs it. In demo mode the
 * frontend shows the code via the `api.otp.getDemoOtp` query so the MVP can be
 * tested end-to-end without SMS credentials.
 *
 * To connect a real provider (Twilio / WhatsApp Business / local Iraqi SMS
 * gateways) later: implement `deliverCode(phone, code)` using the provider SDK
 * with `process.env` credentials and change the channel to "sms"/"whatsapp".
 * Remove/disable the demo query before going to production.
 */
export const phoneOtp = Phone({
  id: "phone-otp",
  maxAge: 60 * 15, // 15 minutes

  async generateVerificationToken() {
    const random: RandomReader = {
      read(bytes: Uint8Array) {
        crypto.getRandomValues(bytes);
      },
    };
    return generateRandomString(random, "0123456789", 6);
  },

  async sendVerificationRequest({ identifier: phone, token, expires }, ctx) {
    const now = Date.now();
    try {
      // Unified delivery seam (messaging.deliverOtp): routes through the
      // configured channel (demo | sms | whatsapp) and records the audit row.
      // Switch the `otpChannel` setting to "sms"/"whatsapp" after connecting
      // a provider in messaging.ts.
      await ctx.runMutation(api.messaging.deliverOtp, {
        phone,
        code: token,
        expiresAt: expires.getTime(),
        deliveredAt: now,
      });
    } catch (error) {
      console.error("[Maw3idi OTP] failed to deliver code", error);
      // Pass through structured errors (rate limit / max attempts) so the UI
      // can explain why the code was not sent; fall back to a generic message.
      const data = (error as { data?: unknown })?.data;
      if (
        typeof data === "string" &&
        (data.includes("الانتظار") || data.includes("الحد الأقصى"))
      ) {
        throw new Error(data);
      }
      throw new Error("تعذر إرسال رمز التحقق، حاول مرة أخرى");
    }
  },
});
