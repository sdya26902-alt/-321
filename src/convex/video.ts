import { ConvexError } from "convex/values";

/**
 * VideoProvider abstraction — the seam where a real video provider plugs in
 * later (Daily / Twilio Video / Agora / Vonage). No provider is connected in
 * the MVP, so createRoom returns an explicit placeholder and never pretends a
 * real call exists. To connect one: implement the three methods below, read
 * the provider's API key from process.env (Keys tab), and swap `active`.
 */

export type RoomInfo = {
  url: string;
  mock: true;
  provider: string;
};

export type VideoProvider = {
  id: string;
  /** Create a secure room for the given booking number. */
  createRoom: (bookingNumber: string) => Promise<RoomInfo>;
  /** Revoke/end an active room. */
  endRoom: (roomUrl: string) => Promise<void>;
  /** Check whether a room is still live. */
  isRoomLive: (roomUrl: string) => Promise<boolean>;
};

const placeholder: VideoProvider = {
  id: "placeholder",
  createRoom: async (bookingNumber) => ({
    url: `https://video.maw3idi.example/room/${bookingNumber}`,
    mock: true,
    provider: "placeholder",
  }),
  endRoom: async () => {},
  isRoomLive: async () => false,
};

/** The active provider. Set to a real adapter once credentials exist. */
export const activeVideoProvider: VideoProvider = placeholder;

/**
 * Create a room for a consultation. Until a real provider is connected this
 * returns a deterministic placeholder URL clearly marked mock — the frontend
 * must show it as "القادمة قريبًا" and never claim a live call.
 */
export async function createConsultationRoom(
  bookingNumber: string,
): Promise<RoomInfo> {
  if (activeVideoProvider.id === "placeholder") {
    return placeholder.createRoom(bookingNumber);
  }
  try {
    return await activeVideoProvider.createRoom(bookingNumber);
  } catch {
    throw new ConvexError("video_provider_failed");
  }
}
