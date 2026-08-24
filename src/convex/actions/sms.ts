"use node";

/**
 * Twilio SMS sender — runs in Node.js runtime so it can read process.env
 * and make outbound HTTP requests.
 *
 * Environment variables required (set via Convex dashboard → Settings → Environment Variables):
 *   TWILIO_ACCOUNT_SID   – Your Twilio Account SID
 *   TWILIO_AUTH_TOKEN    – Your Twilio Auth Token
 *   TWILIO_PHONE_NUMBER  – Your Twilio phone number (e.g. +1234567890)
 *
 * To go live:
 *   1. Sign up at https://www.twilio.com
 *   2. Buy a phone number that supports SMS to Iraq
 *   3. Set the three env vars above in Convex dashboard
 *   4. In the Admin Dashboard → OTP Settings, switch channel from "demo" to "sms"
 */

import { action } from "../_generated/server";
import { v } from "convex/values";

interface TwilioResponse {
  sid?: string;
  status?: string;
  error_code?: number;
  error_message?: string;
  code?: number;
  message?: string;
}

async function sendTwilioSms(
  to: string,
  body: string,
): Promise<{ success: boolean; sid?: string; error?: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return {
      success: false,
      error: "Twilio credentials not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in Convex environment variables.",
    };
  }

  // Ensure the number is in E.164 format for Iraq
  const formattedTo = formatIraqiPhone(to);

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const params = new URLSearchParams();
  params.append("To", formattedTo);
  params.append("From", fromNumber);
  params.append("Body", body);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const data: TwilioResponse = await response.json();

    if (!response.ok) {
      console.error("[Twilio SMS] Failed:", data);
      return {
        success: false,
        error: data.message || data.error_message || `HTTP ${response.status}`,
      };
    }

    console.log(`[Twilio SMS] Sent to ${formattedTo}, SID: ${data.sid}`);
    return { success: true, sid: data.sid };
  } catch (err) {
    console.error("[Twilio SMS] Network error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

/**
 * Format Iraqi phone numbers to E.164 format for Twilio.
 * Accepts: 07XXXXXXXXX, +9647XXXXXXXXX, 9647XXXXXXXXX
 * Returns: +9647XXXXXXXXX
 */
function formatIraqiPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("964")) {
    return `+${digits}`;
  }
  if (digits.startsWith("07")) {
    return `+964${digits.slice(1)}`;
  }
  return `+${digits}`;
}

/** Check if Twilio credentials are configured. */
export const checkTwilioConfig = action({
  args: {},
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;
    return {
      configured: !!(accountSid && authToken && fromNumber),
      hasSid: !!accountSid,
      hasToken: !!authToken,
      hasFrom: !!fromNumber,
      from: fromNumber ?? null,
    };
  },
});

/** Send a single SMS via Twilio. Returns success/failure. */
export const sendSms = action({
  args: {
    to: v.string(),
    body: v.string(),
  },
  handler: async (_ctx, { to, body }) => {
    return sendTwilioSms(to, body);
  },
});
