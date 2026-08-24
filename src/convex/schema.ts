import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// ---------------------------------------------------------------------------
// Maw3idi (موعدي) — Medical appointment booking platform
// Schema for the Mosul-first MVP. Governorates/areas tables make expansion to
// the rest of Iraq a data change, not an architecture change.
// ---------------------------------------------------------------------------

export const ROLES = {
  PATIENT: "patient",
  DOCTOR: "doctor",
  PHARMACY: "pharmacy",
  LABORATORY: "laboratory",
  ADMIN: "admin",
} as const;

export const roleValidator = v.union(
  v.literal(ROLES.PATIENT),
  v.literal(ROLES.DOCTOR),
  v.literal(ROLES.PHARMACY),
  v.literal(ROLES.LABORATORY),
  v.literal(ROLES.ADMIN),
);

export const ACCOUNT_STATUS = {
  ACTIVE: "active",
  SUSPENDED: "suspended",
} as const;
export const accountStatusValidator = v.union(
  v.literal(ACCOUNT_STATUS.ACTIVE),
  v.literal(ACCOUNT_STATUS.SUSPENDED),
);

export const APPROVAL_STATUS = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export const CONSULTATION_TYPE = {
  VIDEO: "video",
  AUDIO: "audio",
  CHAT: "chat",
} as const;
export const consultationTypeValidator = v.union(
  v.literal(CONSULTATION_TYPE.VIDEO),
  v.literal(CONSULTATION_TYPE.AUDIO),
  v.literal(CONSULTATION_TYPE.CHAT),
);

// pending → confirmed → in_progress → completed
// "scheduled" is the legacy pre-status value (treated as pending in UI).
export const CONSULTATION_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NO_SHOW: "no_show",
} as const;
export const consultationStatusValidator = v.union(
  v.literal(CONSULTATION_STATUS.PENDING),
  v.literal(CONSULTATION_STATUS.CONFIRMED),
  v.literal(CONSULTATION_STATUS.IN_PROGRESS),
  v.literal(CONSULTATION_STATUS.COMPLETED),
  v.literal(CONSULTATION_STATUS.CANCELLED),
  v.literal(CONSULTATION_STATUS.NO_SHOW),
  v.literal("scheduled"), // legacy
);

export const ORDER_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  PREPARING: "preparing",
  READY: "ready",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
} as const;
export const orderStatusValidator = v.union(
  v.literal(ORDER_STATUS.PENDING),
  v.literal(ORDER_STATUS.CONFIRMED),
  v.literal(ORDER_STATUS.PREPARING),
  v.literal(ORDER_STATUS.READY),
  v.literal(ORDER_STATUS.COMPLETED),
  v.literal(ORDER_STATUS.CANCELLED),
);

export const LAB_BOOKING_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  SAMPLE_COLLECTED: "sample_collected",
  PROCESSING: "processing",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
} as const;
export const labBookingStatusValidator = v.union(
  v.literal(LAB_BOOKING_STATUS.PENDING),
  v.literal(LAB_BOOKING_STATUS.CONFIRMED),
  v.literal(LAB_BOOKING_STATUS.SAMPLE_COLLECTED),
  v.literal(LAB_BOOKING_STATUS.PROCESSING),
  v.literal(LAB_BOOKING_STATUS.COMPLETED),
  v.literal(LAB_BOOKING_STATUS.CANCELLED),
);

export const PRESCRIPTION_STATUS = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;
export const prescriptionStatusValidator = v.union(
  v.literal(PRESCRIPTION_STATUS.PENDING),
  v.literal(PRESCRIPTION_STATUS.APPROVED),
  v.literal(PRESCRIPTION_STATUS.REJECTED),
);
export const approvalStatusValidator = v.union(
  v.literal(APPROVAL_STATUS.PENDING),
  v.literal(APPROVAL_STATUS.APPROVED),
  v.literal(APPROVAL_STATUS.REJECTED),
);

// Doctor identity-verification lifecycle (document review).
// pending   → waiting for admin document review
// approved  → verified; visible in search + can receive bookings
// rejected  → docs rejected; doctor can re-upload and be re-reviewed
// suspended → account suspended by admin; hidden from search + no bookings
export const VERIFICATION_STATUS = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  SUSPENDED: "suspended",
} as const;
export const verificationStatusValidator = v.union(
  v.literal(VERIFICATION_STATUS.PENDING),
  v.literal(VERIFICATION_STATUS.APPROVED),
  v.literal(VERIFICATION_STATUS.REJECTED),
  v.literal(VERIFICATION_STATUS.SUSPENDED),
);

export const DOCUMENT_TYPE = {
  LICENSE: "license", // شهادة مزاولة المهنة
  ID: "id", // هوية رسمية
  PHOTO: "photo", // صورة شخصية
  OTHER: "other", // مستند إضافي يحدده Admin
} as const;
export const documentTypeValidator = v.union(
  v.literal(DOCUMENT_TYPE.LICENSE),
  v.literal(DOCUMENT_TYPE.ID),
  v.literal(DOCUMENT_TYPE.PHOTO),
  v.literal(DOCUMENT_TYPE.OTHER),
);

export const APPOINTMENT_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NO_SHOW: "no_show",
} as const;
export const appointmentStatusValidator = v.union(
  v.literal(APPOINTMENT_STATUS.PENDING),
  v.literal(APPOINTMENT_STATUS.CONFIRMED),
  v.literal(APPOINTMENT_STATUS.COMPLETED),
  v.literal(APPOINTMENT_STATUS.CANCELLED),
  v.literal(APPOINTMENT_STATUS.NO_SHOW),
);

// unpaid → no payment expected/recorded yet (pay at clinic)
// pending → online payment initiated, awaiting gateway confirmation
// paid    → confirmed paid (at clinic or online)
// failed  → online payment attempt failed
// refunded→ money returned
//
// Legacy values paid_at_clinic / paid_online (from before the unified statuses)
// are treated as "paid" everywhere in the UI; new writes use the set below.
export const PAYMENT_STATUS = {
  UNPAID: "unpaid",
  PENDING: "pending",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
} as const;
export const paymentStatusValidator = v.union(
  v.literal(PAYMENT_STATUS.UNPAID),
  v.literal(PAYMENT_STATUS.PENDING),
  v.literal(PAYMENT_STATUS.PAID),
  v.literal(PAYMENT_STATUS.FAILED),
  v.literal(PAYMENT_STATUS.REFUNDED),
);

export const PAYMENT_METHOD = {
  CASH: "cash",
  ZAIN_CASH: "zain_cash",
  CARD: "card",
} as const;
export const paymentMethodValidator = v.union(
  v.literal(PAYMENT_METHOD.CASH),
  v.literal(PAYMENT_METHOD.ZAIN_CASH),
  v.literal(PAYMENT_METHOD.CARD),
);

// Card networks / wallet providers supported (gateway to be connected).
export const PAYMENT_PROVIDER = {
  ZAINCASH: "zaincash",
  MASTERCARD: "mastercard",
  VISA: "visa",
} as const;
export const paymentProviderValidator = v.union(
  v.literal(PAYMENT_PROVIDER.ZAINCASH),
  v.literal(PAYMENT_PROVIDER.MASTERCARD),
  v.literal(PAYMENT_PROVIDER.VISA),
);

export const SLOT_STATUS = {
  AVAILABLE: "available",
  BOOKED: "booked",
  BLOCKED: "blocked",
} as const;
export const slotStatusValidator = v.union(
  v.literal(SLOT_STATUS.AVAILABLE),
  v.literal(SLOT_STATUS.BOOKED),
  v.literal(SLOT_STATUS.BLOCKED),
);

export const NOTIFICATION_TYPE = {
  BOOKING_CREATED: "booking_created",
  BOOKING_CONFIRMED: "booking_confirmed",
  REMINDER: "reminder",
  CANCELLED: "cancelled",
  RESCHEDULED: "rescheduled",
  DOCTOR_APPROVED: "doctor_approved",
  VERIFICATION_REJECTED: "verification_rejected",
  PAYMENT_RECORDED: "payment_recorded",
  STATEMENT_UPDATED: "statement_updated",
  SETTLEMENT_CREATED: "settlement_created",
  SETTLEMENT_COMPLETED: "settlement_completed",
  SYSTEM: "system",
  NEW_BOOKING: "new_booking",
  REVIEW_RECEIVED: "review_received",
  ORDER_CREATED: "order_created",
  ORDER_UPDATED: "order_updated",
  LAB_BOOKING_CREATED: "lab_booking_created",
  LAB_BOOKING_UPDATED: "lab_booking_updated",
  RESULT_UPLOADED: "result_uploaded",
} as const;
export const notificationTypeValidator = v.union(
  v.literal(NOTIFICATION_TYPE.BOOKING_CREATED),
  v.literal(NOTIFICATION_TYPE.BOOKING_CONFIRMED),
  v.literal(NOTIFICATION_TYPE.REMINDER),
  v.literal(NOTIFICATION_TYPE.CANCELLED),
  v.literal(NOTIFICATION_TYPE.RESCHEDULED),
  v.literal(NOTIFICATION_TYPE.DOCTOR_APPROVED),
  v.literal(NOTIFICATION_TYPE.VERIFICATION_REJECTED),
  v.literal(NOTIFICATION_TYPE.PAYMENT_RECORDED),
  v.literal(NOTIFICATION_TYPE.STATEMENT_UPDATED),
  v.literal(NOTIFICATION_TYPE.SETTLEMENT_CREATED),
  v.literal(NOTIFICATION_TYPE.SETTLEMENT_COMPLETED),
  v.literal(NOTIFICATION_TYPE.SYSTEM),
  v.literal(NOTIFICATION_TYPE.NEW_BOOKING),
  v.literal(NOTIFICATION_TYPE.REVIEW_RECEIVED),
  v.literal(NOTIFICATION_TYPE.ORDER_CREATED),
  v.literal(NOTIFICATION_TYPE.ORDER_UPDATED),
  v.literal(NOTIFICATION_TYPE.LAB_BOOKING_CREATED),
  v.literal(NOTIFICATION_TYPE.LAB_BOOKING_UPDATED),
  v.literal(NOTIFICATION_TYPE.RESULT_UPLOADED),
);

// Maw3idi platform commission on completed bookings (default 1,000 IQD,
// configurable by admin via the `commissionPerBooking` setting).
// pending   → appointment completed, fee not collected yet
// earned    → fee collected (paid) → commission due to Maw3idi
// cancelled → appointment cancelled after commission existed
// refunded  → the appointment fee was refunded
// settled   → covered by a completed admin settlement
export const COMMISSION_STATUS = {
  PENDING: "pending",
  EARNED: "earned",
  CANCELLED: "cancelled",
  REFUNDED: "refunded",
  SETTLED: "settled",
} as const;
export const commissionStatusValidator = v.union(
  v.literal(COMMISSION_STATUS.PENDING),
  v.literal(COMMISSION_STATUS.EARNED),
  v.literal(COMMISSION_STATUS.CANCELLED),
  v.literal(COMMISSION_STATUS.REFUNDED),
  v.literal(COMMISSION_STATUS.SETTLED),
);

export const SETTLEMENT_STATUS = {
  PENDING: "pending",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
} as const;
export const settlementStatusValidator = v.union(
  v.literal(SETTLEMENT_STATUS.PENDING),
  v.literal(SETTLEMENT_STATUS.COMPLETED),
  v.literal(SETTLEMENT_STATUS.CANCELLED),
);

// How the settlement money is handed to the doctor (manual for MVP — no real
// transfers; the structure is ready to plug Zain Cash / bank APIs later).
export const SETTLEMENT_METHOD = {
  CASH: "cash",
  BANK_TRANSFER: "bank_transfer",
  ZAIN_CASH: "zain_cash",
  OTHER: "other",
} as const;
export const settlementMethodValidator = v.union(
  v.literal(SETTLEMENT_METHOD.CASH),
  v.literal(SETTLEMENT_METHOD.BANK_TRANSFER),
  v.literal(SETTLEMENT_METHOD.ZAIN_CASH),
  v.literal(SETTLEMENT_METHOD.OTHER),
);

export const REPORT_STATUS = {
  OPEN: "open",
  IN_PROGRESS: "in_progress",
  RESOLVED: "resolved",
} as const;
export const reportStatusValidator = v.union(
  v.literal(REPORT_STATUS.OPEN),
  v.literal(REPORT_STATUS.IN_PROGRESS),
  v.literal(REPORT_STATUS.RESOLVED),
);

export const LANGUAGES = ["ar", "en", "ku"] as const;
export const languageValidator = v.union(
  v.literal("ar"),
  v.literal("en"),
  v.literal("ku"),
);

const schema = defineSchema(
  {
    // Default Convex Auth tables (sessions, accounts, verification codes)
    ...authTables,

    // Base auth/user table, extended for the platform roles.
    users: defineTable({
      name: v.optional(v.string()),
      image: v.optional(v.string()),
      email: v.optional(v.string()),
      emailVerificationTime: v.optional(v.number()),
      isAnonymous: v.optional(v.boolean()),

      // Maw3idi extensions
      role: v.optional(roleValidator), // patient | doctor | admin
      phone: v.optional(v.string()), // normalized Iraqi phone (digits only)
      status: v.optional(accountStatusValidator), // active | suspended
      language: v.optional(languageValidator), // ar | en | ku
      gender: v.optional(v.union(v.literal("male"), v.literal("female"))),
      dob: v.optional(v.string()), // yyyy-mm-dd
      fullName: v.optional(v.string()),
    })
      .index("email", ["email"])
      .index("phone", ["phone"])
      .index("role", ["role"]),

    patients: defineTable({
      userId: v.id("users"),
      emergencyPhone: v.optional(v.string()),
      address: v.optional(v.string()),
      areaId: v.optional(v.id("areas")),
      notes: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_area", ["areaId"]),

    doctors: defineTable({
      userId: v.id("users"),
      specialtyId: v.id("specialties"),
      fullName: v.string(),
      gender: v.union(v.literal("male"), v.literal("female")),
      bio: v.optional(v.string()),
      photoUrl: v.optional(v.string()), // storage-backed photo URL
      registrationNumber: v.optional(v.string()), // نقابة / وزارة registration
      yearsExperience: v.optional(v.number()),
      status: verificationStatusValidator, // pending | approved | rejected | suspended
      rejectionReason: v.optional(v.string()),
      verifiedAt: v.optional(v.number()),
      verifiedById: v.optional(v.id("users")),
      rating: v.number(), // aggregate 0..5
      ratingCount: v.number(),
      isFeatured: v.boolean(),
      isDemo: v.optional(v.boolean()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_user", ["userId"])
      .index("by_specialty", ["specialtyId", "status"])
      .index("by_status", ["status"])
      .index("by_rating", ["rating"]),

    // Maw3idi commission per completed booking (anti-duplicate: one row per
    // appointment, keyed by the by_appointment index).
    commissions: defineTable({
      appointmentId: v.id("appointments"), // unique per appointment
      doctorId: v.id("doctors"),
      clinicId: v.id("clinics"),
      patientId: v.id("users"),
      fee: v.number(), // appointment fee snapshot (IQD)
      amount: v.number(), // Maw3idi commission (IQD)
      status: commissionStatusValidator,
      appointmentStatus: v.string(), // snapshot of the appointment status
      settlementId: v.optional(v.id("settlements")),
      settledAt: v.optional(v.number()),
      settledById: v.optional(v.id("users")),
      createdAt: v.number(),
    })
      .index("by_appointment", ["appointmentId"])
      .index("by_doctor", ["doctorId", "createdAt"])
      .index("by_status", ["status"]),

    // Manual financial settlements paid to doctors (admin-created for MVP).
    // No real transfers are executed — rows are ready to be wired to
    // Zain Cash / bank transfer providers later.
    settlements: defineTable({
      doctorId: v.id("doctors"),
      amount: v.number(), // IQD paid to the doctor
      date: v.string(), // "yyyy-mm-dd" settlement date
      paymentMethod: settlementMethodValidator,
      reference: v.optional(v.string()),
      notes: v.optional(v.string()),
      adminId: v.id("users"), // created by
      status: settlementStatusValidator, // pending | completed | cancelled
      createdAt: v.number(),
      completedAt: v.optional(v.number()),
      cancelledAt: v.optional(v.number()),
    })
      .index("by_doctor", ["doctorId", "date"])
      .index("by_status", ["status"])
      .index("by_admin", ["adminId", "createdAt"]),

    // Doctor identity documents (license, ID, photo, extra). Files live in
    // Convex storage — private by default; URLs are only ever handed out by
    // owner/admin-gated queries, never embedded in public data.
    doctor_documents: defineTable({
      doctorId: v.id("doctors"),
      docType: documentTypeValidator, // license | id | photo | other
      label: v.optional(v.string()),
      storageId: v.id("_storage"),
      fileName: v.optional(v.string()),
      mimeType: v.optional(v.string()),
      size: v.optional(v.number()),
      status: v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
      reviewedAt: v.optional(v.number()),
      reviewedBy: v.optional(v.id("users")),
      uploadedAt: v.number(),
    })
      .index("by_doctor", ["doctorId"])
      .index("by_status", ["status"]),

    clinics: defineTable({
      doctorId: v.id("doctors"), // owner doctor
      name: v.string(), // clinic / center name
      phone: v.optional(v.string()),
      whatsapp: v.optional(v.string()),
      address: v.optional(v.string()),
      areaId: v.optional(v.id("areas")),
      lat: v.optional(v.number()),
      lng: v.optional(v.number()),
      description: v.optional(v.string()),
      consultationFee: v.number(), // IQD
      // Default schedule (used when no doctor_availability rows exist)
      workingDays: v.array(v.number()), // 0=Sun .. 6=Sat
      workStart: v.string(), // "HH:MM" 24h
      workEnd: v.string(), // "HH:MM" 24h
      slotDurationMinutes: v.number(),
      maxPerSlot: v.number(), // patients per time slot (default 1)
      maxPerDay: v.number(), // max patients per day (0 = unlimited)
      status: approvalStatusValidator, // pending | approved | rejected
      isVerified: v.boolean(),
      isFeatured: v.boolean(),
      isDemo: v.optional(v.boolean()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_doctor", ["doctorId"])
      .index("by_area", ["areaId", "status"])
      .index("by_status", ["status"])
      .index("by_featured", ["isFeatured", "status"]),

    specialties: defineTable({
      nameAr: v.string(),
      nameEn: v.string(),
      nameKu: v.string(),
      slug: v.string(),
      icon: v.optional(v.string()), // lucide icon name
      sortOrder: v.number(),
    }).index("by_slug", ["slug"]),

    governorates: defineTable({
      nameAr: v.string(),
      nameEn: v.string(),
      nameKu: v.string(),
      slug: v.string(),
      sortOrder: v.number(),
      isActive: v.boolean(),
    }).index("by_slug", ["slug"]),

    areas: defineTable({
      governorateId: v.id("governorates"),
      nameAr: v.string(),
      nameEn: v.string(),
      nameKu: v.string(),
      slug: v.string(),
      sortOrder: v.number(),
    })
      .index("by_governorate", ["governorateId"])
      .index("by_slug", ["slug"]),

    // Doctor-defined weekly schedule template (one row per day-of-week).
    // Slots are materialized from these rows into appointment_slots.
    doctor_availability: defineTable({
      clinicId: v.id("clinics"),
      dayOfWeek: v.number(), // 0=Sun .. 6=Sat
      startTime: v.string(), // "HH:MM"
      endTime: v.string(), // "HH:MM"
      isActive: v.boolean(),
      createdAt: v.number(),
    })
      .index("by_clinic_day", ["clinicId", "dayOfWeek"])
      .index("by_clinic", ["clinicId"]),

    appointment_slots: defineTable({
      clinicId: v.id("clinics"),
      doctorId: v.id("doctors"),
      date: v.string(), // "yyyy-mm-dd"
      startTime: v.string(), // "HH:MM"
      endTime: v.string(), // "HH:MM"
      status: slotStatusValidator, // available | booked | blocked
      maxBookings: v.number(),
      bookedCount: v.number(),
      createdAt: v.number(),
    })
      .index("by_clinic_date", ["clinicId", "date", "startTime"])
      .index("by_doctor_date", ["doctorId", "date"])
      .index("by_date", ["date"]),

    appointments: defineTable({
      bookingNumber: v.string(), // e.g. MW-8F3K2A
      patientId: v.id("users"),
      doctorId: v.id("doctors"),
      clinicId: v.id("clinics"),
      slotId: v.id("appointment_slots"),
      date: v.string(), // "yyyy-mm-dd"
      startTime: v.string(), // "HH:MM"
      endTime: v.string(), // "HH:MM"
      fee: v.number(), // IQD, snapshot at booking time
      status: appointmentStatusValidator,
      paymentStatus: paymentStatusValidator,
      paymentMethod: v.optional(paymentMethodValidator),
      paymentProvider: v.optional(paymentProviderValidator),
      paymentReference: v.optional(v.string()),
      paidAt: v.optional(v.number()),
      paidById: v.optional(v.id("users")), // doctor owner or admin who recorded the payment
      cancellationReason: v.optional(v.string()),
      rescheduledFromId: v.optional(v.id("appointments")),
      rescheduledToId: v.optional(v.id("appointments")),
      patientNote: v.optional(v.string()),
      reviewed: v.boolean(), // patient rated this appointment
      reminderSent: v.optional(v.boolean()), // 24h reminder sent
      reminder1hSent: v.optional(v.boolean()), // 1h reminder sent
      cancelledBy: v.optional(v.union(v.literal("patient"), v.literal("doctor"))),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_patient", ["patientId", "date"])
      .index("by_doctor", ["doctorId", "date"])
      .index("by_clinic", ["clinicId", "date"])
      .index("by_status", ["status"])
      .index("by_booking_number", ["bookingNumber"]),

    reviews: defineTable({
      appointmentId: v.id("appointments"),
      patientId: v.id("users"),
      doctorId: v.id("doctors"),
      rating: v.number(), // 1..5
      comment: v.optional(v.string()),
      status: v.union(v.literal("visible"), v.literal("hidden")),
      createdAt: v.number(),
    })
      .index("by_doctor", ["doctorId", "createdAt"])
      .index("by_appointment", ["appointmentId"])
      .index("by_patient", ["patientId"]),

    notifications: defineTable({
      userId: v.id("users"),
      type: notificationTypeValidator,
      title: v.string(),
      body: v.string(),
      link: v.optional(v.string()),
      isRead: v.boolean(),
      readAt: v.optional(v.number()),
      relatedId: v.optional(v.string()), // e.g. appointment / settlement / doctor id
      createdAt: v.number(),
    })
      .index("by_user", ["userId", "createdAt"])
      .index("by_user_unread", ["userId", "isRead"])
      .index("by_related", ["relatedId"]),

    // One row per payment attempt/record for an appointment.
    // Payment records — one row per attempt for an appointment.
    // NOTE: never store CVV / PIN / full card numbers here or anywhere else.
    payments: defineTable({
      appointmentId: v.id("appointments"),
      userId: v.id("users"), // the payer (patient)
      patientId: v.id("users"), // legacy alias for the payer
      doctorId: v.id("doctors"),
      amount: v.number(), // IQD
      currency: v.string(), // "IQD"
      method: paymentMethodValidator, // cash | zain_cash | card
      provider: v.optional(paymentProviderValidator), // zaincash | mastercard | visa
      status: v.union(
        v.literal("unpaid"),
        v.literal("pending"),
        v.literal("paid"),
        v.literal("failed"),
        v.literal("refunded"),
        v.literal("cancelled"),
      ),
      reference: v.optional(v.string()), // our payment reference (e.g. PAY-XXXXXX)
      transactionId: v.optional(v.string()), // provider-side transaction id
      paidById: v.optional(v.id("users")), // doctor/admin who confirmed the payment
      paidAt: v.optional(v.number()),
      refundedAt: v.optional(v.number()),
      refundReference: v.optional(v.string()),
      metadata: v.optional(v.any()), // provider/webhook payload (no card data)
      createdAt: v.number(),
    })
      .index("by_appointment", ["appointmentId"])
      .index("by_doctor", ["doctorId", "createdAt"])
      .index("by_status", ["status"])
      .index("by_reference", ["reference"]),

    reports: defineTable({
      userId: v.id("users"),
      subject: v.string(),
      message: v.string(),
      status: reportStatusValidator,
      adminNote: v.optional(v.string()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_user", ["userId", "createdAt"])
      .index("by_status", ["status"]),

    admin_users: defineTable({
      userId: v.id("users"),
      role: v.union(v.literal("superadmin"), v.literal("admin")),
      createdAt: v.number(),
    }).index("by_user", ["userId"]),

    subscriptions: defineTable({
      clinicId: v.id("clinics"),
      plan: v.union(v.literal("free"), v.literal("basic"), v.literal("pro")),
      status: v.union(v.literal("active"), v.literal("expired"), v.literal("cancelled")),
      pricePerMonth: v.number(), // IQD
      startsAt: v.number(),
      endsAt: v.optional(v.number()),
      createdAt: v.number(),
    })
      .index("by_clinic", ["clinicId", "status"])
      .index("by_status", ["status"]),

    audit_logs: defineTable({
      adminId: v.optional(v.id("users")),
      action: v.string(),
      targetType: v.string(),
      targetId: v.string(),
      details: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_admin", ["adminId", "createdAt"])
      .index("by_target", ["targetType", "targetId"]),

    // Online consultation — booking + payment fully wired; the video/audio/chat
    // session itself is a placeholder until a provider is connected (see
    // src/convex/video.ts). meetingUrl is where the generated room link is
    // stored once the provider is connected.
    consultations: defineTable({
      bookingNumber: v.string(),
      patientId: v.id("users"),
      doctorId: v.id("doctors"),
      clinicId: v.id("clinics"),
      date: v.string(), // "yyyy-mm-dd"
      startTime: v.string(), // "HH:MM"
      endTime: v.string(), // "HH:MM"
      durationMinutes: v.number(),
      fee: v.number(), // IQD
      type: consultationTypeValidator, // video | audio | chat
      status: consultationStatusValidator,
      paymentStatus: paymentStatusValidator,
      paymentMethod: v.optional(paymentMethodValidator),
      paymentProvider: v.optional(paymentProviderValidator),
      paymentReference: v.optional(v.string()),
      paidAt: v.optional(v.number()),
      meetingUrl: v.optional(v.string()), // video provider link (later)
      patientNote: v.optional(v.string()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_patient", ["patientId", "date"])
      .index("by_doctor", ["doctorId", "date"])
      .index("by_status", ["status"]),

    // Per-doctor consultation offering (fee, duration, allowed session types,
    // on/off switch). One row per doctor; created lazily with defaults.
    consultation_settings: defineTable({
      doctorId: v.id("doctors"),
      enabled: v.boolean(),
      fee: v.number(), // IQD
      durationMinutes: v.number(),
      types: v.array(consultationTypeValidator), // which session types are offered
      updatedAt: v.optional(v.number()),
    }).index("by_doctor", ["doctorId"]),

    // Weekly availability template for online consultations (per doctor).
    consultation_availability: defineTable({
      doctorId: v.id("doctors"),
      dayOfWeek: v.number(), // 0=Sun .. 6=Sat
      startTime: v.string(), // "HH:MM"
      endTime: v.string(), // "HH:MM"
      isActive: v.boolean(),
      createdAt: v.number(),
    })
      .index("by_doctor_day", ["doctorId", "dayOfWeek"])
      .index("by_doctor", ["doctorId"]),

    // Pharmacy profile — approval flow managed by admin.
    pharmacies: defineTable({
      userId: v.id("users"),
      name: v.string(),
      phone: v.optional(v.string()),
      whatsapp: v.optional(v.string()),
      address: v.optional(v.string()),
      areaId: v.optional(v.id("areas")),
      lat: v.optional(v.number()),
      lng: v.optional(v.number()),
      description: v.optional(v.string()),
      image: v.optional(v.string()), // storage-backed image url
      workingDays: v.optional(v.array(v.number())), // 0=Sun .. 6=Sat
      workStart: v.optional(v.string()), // "HH:MM"
      workEnd: v.optional(v.string()), // "HH:MM"
      status: approvalStatusValidator, // pending | approved | rejected
      rejectionReason: v.optional(v.string()),
      isVerified: v.boolean(),
      isDemo: v.optional(v.boolean()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_user", ["userId"])
      .index("by_status", ["status"]),

    // Laboratory profile — same approval flow.
    laboratories: defineTable({
      userId: v.id("users"),
      name: v.string(),
      phone: v.optional(v.string()),
      whatsapp: v.optional(v.string()),
      address: v.optional(v.string()),
      areaId: v.optional(v.id("areas")),
      lat: v.optional(v.number()),
      lng: v.optional(v.number()),
      description: v.optional(v.string()),
      workingDays: v.optional(v.array(v.number())), // 0=Sun .. 6=Sat
      workStart: v.optional(v.string()), // "HH:MM"
      workEnd: v.optional(v.string()), // "HH:MM"
      status: approvalStatusValidator, // pending | approved | rejected
      rejectionReason: v.optional(v.string()),
      isVerified: v.boolean(),
      isDemo: v.optional(v.boolean()),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_user", ["userId"])
      .index("by_status", ["status"]),

    // Pharmacy catalogue item.
    pharmacy_products: defineTable({
      pharmacyId: v.id("pharmacies"),
      name: v.string(),
      category: v.optional(v.string()),
      description: v.optional(v.string()),
      price: v.number(), // IQD
      image: v.optional(v.string()),
      quantity: v.number(),
      requiresPrescription: v.boolean(), // Rx-only: needs a prescription upload
      isActive: v.boolean(),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_pharmacy", ["pharmacyId", "isActive"])
      .index("by_category", ["category"]),

    // Patient order — cash on delivery only for the MVP.
    orders: defineTable({
      orderNumber: v.string(), // e.g. MW-4F7K2A
      patientId: v.id("users"),
      pharmacyId: v.id("pharmacies"),
      status: orderStatusValidator,
      total: v.number(), // IQD (server-computed)
      paymentMethod: v.literal("cod"),
      note: v.optional(v.string()),
      cancelledBy: v.optional(v.union(v.literal("patient"), v.literal("pharmacy"), v.literal("admin"))),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_patient", ["patientId", "createdAt"])
      .index("by_pharmacy", ["pharmacyId", "createdAt"])
      .index("by_status", ["status"])
      .index("by_order_number", ["orderNumber"]),

    order_items: defineTable({
      orderId: v.id("orders"),
      pharmacyId: v.id("pharmacies"),
      productId: v.id("pharmacy_products"),
      productName: v.string(), // snapshot
      price: v.number(), // snapshot IQD
      quantity: v.number(),
      requiresPrescription: v.boolean(),
      prescriptionStorageId: v.optional(v.id("_storage")),
      prescriptionFileName: v.optional(v.string()),
      prescriptionStatus: prescriptionStatusValidator,
      prescriptionNote: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_order", ["orderId"])
      .index("by_pharmacy", ["pharmacyId"]),

    // Laboratory tests (catalogue per lab).
    lab_tests: defineTable({
      laboratoryId: v.id("laboratories"),
      name: v.string(),
      description: v.optional(v.string()),
      price: v.number(), // IQD
      resultTime: v.optional(v.string()), // e.g. "24 ساعة" / "same day"
      isActive: v.boolean(),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_laboratory", ["laboratoryId", "isActive"]),

    // Patient lab-test booking.
    lab_bookings: defineTable({
      bookingNumber: v.string(),
      patientId: v.id("users"),
      laboratoryId: v.id("laboratories"),
      testId: v.id("lab_tests"),
      testName: v.string(), // snapshot
      price: v.number(), // snapshot IQD
      date: v.string(), // "yyyy-mm-dd"
      startTime: v.optional(v.string()), // "HH:MM" (optional — walk-in labs)
      status: labBookingStatusValidator,
      patientNote: v.optional(v.string()),
      cancelledBy: v.optional(v.union(v.literal("patient"), v.literal("laboratory"), v.literal("admin"))),
      createdAt: v.number(),
      updatedAt: v.optional(v.number()),
    })
      .index("by_patient", ["patientId", "date"])
      .index("by_laboratory", ["laboratoryId", "date"])
      .index("by_status", ["status"])
      .index("by_order_number", ["bookingNumber"]),

    // Lab result files — private Convex storage; URLs only handed out to the
    // owning patient, the laboratory, and admins (never public).
    lab_results: defineTable({
      labBookingId: v.id("lab_bookings"),
      patientId: v.id("users"),
      laboratoryId: v.id("laboratories"),
      storageId: v.id("_storage"),
      fileName: v.optional(v.string()),
      mimeType: v.optional(v.string()),
      size: v.optional(v.number()),
      notes: v.optional(v.string()),
      uploadedBy: v.id("users"),
      uploadedAt: v.number(),
    })
      .index("by_booking", ["labBookingId"])
      .index("by_patient", ["patientId", "uploadedAt"])
      .index("by_laboratory", ["laboratoryId", "uploadedAt"]),

    // OTP delivery log — the seam where SMS/WhatsApp providers plug in later.
    // code is only stored in plaintext for the demo channel (the frontend shows
    // it on screen for testing); sms/whatsapp deliveries store codeHash only.
    otp_deliveries: defineTable({
      phone: v.string(),
      code: v.optional(v.string()), // demo channel only
      codeHash: v.optional(v.string()), // sms/whatsapp — SHA-256 of the code
      channel: v.union(v.literal("demo"), v.literal("sms"), v.literal("whatsapp")),
      status: v.union(
        v.literal("pending"),
        v.literal("sent"),
        v.literal("delivered"),
        v.literal("failed"),
        v.literal("expired"),
      ),
      expiresAt: v.number(),
      deliveredAt: v.number(),
      consumed: v.boolean(),
      attempts: v.optional(v.number()), // how many times it was requested
      error: v.optional(v.string()),
    })
      .index("by_phone", ["phone", "deliveredAt"])
      .index("by_phone_active", ["phone", "consumed", "expiresAt"])
      .index("by_status", ["status"]),

    // Key/value app settings (e.g. demoMode, cancellation rules).
    settings: defineTable({
      key: v.string(),
      value: v.any(),
    }).index("by_key", ["key"]),
  },
  {
    schemaValidation: false,
  },
);

export default schema;
