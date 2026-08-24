import { GenericId } from "convex/values";
import { mutation } from "./_generated/server";
import { dateInDays } from "./lib/helpers";
type Id<T extends string> = GenericId<T>;
import { ACCOUNT_STATUS, APPROVAL_STATUS, PAYMENT_STATUS, ROLES } from "./schema";

/**
 * Demo seed data for the Mosul MVP. Everything created here is flagged
 * `isDemo: true` (or uses a demo phone number) so it can be removed with
 * `seed.deleteDemoData` before going live.
 */

export const DEMO_PHONES = [
  "07701234567", // patient: أحمد الجبوري
  "07704567890", // patient: سارة العبيدي
  "07709876543", // doctor: عمر النعيمي
  "07705678901", // doctor: ليلى الحسني
  "07703456789", // doctor: كرم الدباغ
  "07702345678", // doctor: هبة الطائي
  "07706789012", // doctor: سمير الصفار
  "07707890123", // doctor: رنا العباجي
  "07703334444", // pharmacy: صيدلية النور
  "07704445555", // laboratory: مختبر السلام
  "07701112222", // admin
] as const;

const SPECIALTIES = [
  { ar: "طب عام", en: "General Medicine", ku: "پزیشکی گشتی", icon: "Stethoscope" },
  { ar: "طب الأطفال", en: "Pediatrics", ku: "پزیشکی منداڵان", icon: "Baby" },
  { ar: "النسائية والتوليد", en: "Obstetrics & Gynecology", ku: "نەشتەرگەری ژنان", icon: "HeartPulse" },
  { ar: "أمراض القلب", en: "Cardiology", ku: "نەخۆشییەکانی دڵ", icon: "Heart" },
  { ar: "العظام والمفاصل", en: "Orthopedics", ku: "ئێسک و جومگەکان", icon: "Bone" },
  { ar: "الأمراض الجلدية", en: "Dermatology", ku: "نەخۆشییەکانی پێست", icon: "Sparkles" },
  { ar: "طب العيون", en: "Ophthalmology", ku: "پزیشکی چاو", icon: "Eye" },
  { ar: "الأنف والأذن والحنجرة", en: "ENT", ku: "لووت و گوێ و قوڕگ", icon: "Ear" },
  { ar: "طب الأسنان", en: "Dentistry", ku: "پزیشکی ددان", icon: "Smile" },
  { ar: "الأمراض الباطنية", en: "Internal Medicine", ku: "پزیشکی ناوخۆ", icon: "Activity" },
  { ar: "الصحة النفسية", en: "Psychiatry", ku: "تەندروستی دەروونی", icon: "Brain" },
  { ar: "المخ والأعصاب", en: "Neurology", ku: "دەمار و مێشک", icon: "BrainCircuit" },
];

const AREAS = [
  "حي الزهور",
  "حي الدواسة",
  "حي 17 تموز",
  "حي النور",
  "حي الصناعة",
  "حي الغابات",
  "شارع النجفي",
  "حي الطيران",
  "الفيصلية",
  "حي الميثاق",
];

const AREAS_EN: Record<string, string> = {
  "حي الزهور": "Al-Zuhour",
  "حي الدواسة": "Al-Dawasa",
  "حي 17 تموز": "17 Tammuz",
  "حي النور": "Al-Noor",
  "حي الصناعة": "Al-Sinaa",
  "حي الغابات": "Al-Ghabat",
  "شارع النجفي": "Al-Najafi St",
  "حي الطيران": "Al-Tayaran",
  "الفيصلية": "Al-Faisaliya",
  "حي الميثاق": "Al-Mithaq",
};

export const seedDemo = mutation({
  args: {},
  handler: async (ctx) => {
    // Pharmacy + laboratory demo profiles are seeded independently (before the
    // demoMode guard) so they appear even in deployments that were already
    // seeded — the admin needs them to test the approval flow.
    const now0 = Date.now();
    async function ensureVendorProfile(
      phone: string,
      name: string,
      role: "pharmacy" | "laboratory",
      table: "pharmacies" | "laboratories",
      address: string,
    ) {
      let user = await ctx.db
        .query("users")
        .withIndex("phone", (q) => q.eq("phone", phone))
        .first();
      if (user === null) {
        const userId = await ctx.db.insert("users", {
          name,
          fullName: name,
          phone,
          role,
          status: ACCOUNT_STATUS.ACTIVE,
          language: "ar",
          gender: "male",
        });
        await ctx.db.insert("authAccounts", {
          userId,
          provider: "phone-otp",
          providerAccountId: phone,
        });
        user = await ctx.db.get(userId);
      }
      const profile = await ctx.db
        .query(table)
        .withIndex("by_user", (q) => q.eq("userId", user!._id))
        .first();
      if (profile === null) {
        await ctx.db.insert(table, {
          userId: user!._id,
          name,
          phone,
          whatsapp: phone,
          address,
          status: APPROVAL_STATUS.PENDING,
          isVerified: false,
          isDemo: true,
          createdAt: now0,
        });
      }
    }
    await ensureVendorProfile(
      "07703334444",
      "صيدلية النور",
      ROLES.PHARMACY,
      "pharmacies",
      "حي الزهور، شارع العيادات",
    );
    await ensureVendorProfile(
      "07704445555",
      "مختبر السلام الطبي",
      ROLES.LABORATORY,
      "laboratories",
      "حي الدواسة، قرب مستشفى السلام",
    );

    // Approved demo vendors for the public discovery page (find a pharmacy /
    // lab near you). These are separate from the pending demo accounts above
    // so the admin approval-flow test keeps working. Idempotent: only inserted
    // when missing; areaId is backfilled on later runs once areas exist.
    async function ensureApprovedVendor(
      phone: string,
      name: string,
      role: "pharmacy" | "laboratory",
      table: "pharmacies" | "laboratories",
      address: string,
      areaName: string,
    ) {
      let user = await ctx.db
        .query("users")
        .withIndex("phone", (q) => q.eq("phone", phone))
        .first();
      if (user === null) {
        const userId = await ctx.db.insert("users", {
          name,
          fullName: name,
          phone,
          role,
          status: ACCOUNT_STATUS.ACTIVE,
          language: "ar",
          gender: "male",
        });
        user = await ctx.db.get(userId);
      }
      const areaRow = await ctx.db
        .query("areas")
        .withIndex("by_slug", (q) =>
          q.eq(
            "slug",
            AREAS_EN[areaName].toLowerCase().replace(/\s+/g, "-"),
          ),
        )
        .first();
      const profile = await ctx.db
        .query(table)
        .withIndex("by_user", (q) => q.eq("userId", user!._id))
        .first();
      if (profile === null) {
        await ctx.db.insert(table, {
          userId: user!._id,
          name,
          phone,
          whatsapp: phone,
          address,
          areaId: areaRow?._id,
          status: APPROVAL_STATUS.APPROVED,
          isVerified: true,
          isDemo: true,
          createdAt: now0,
        });
      } else if (profile.areaId === undefined && areaRow !== null) {
        await ctx.db.patch(profile._id, { areaId: areaRow._id });
      }
    }
    await ensureApprovedVendor(
      "07705551111",
      "صيدلية المدينة",
      ROLES.PHARMACY,
      "pharmacies",
      "حي الزهور، شارع العيادات",
      "حي الزهور",
    );
    await ensureApprovedVendor(
      "07705552222",
      "صيدلية الرشيد",
      ROLES.PHARMACY,
      "pharmacies",
      "شارع النجفي، قرب مجمع النور",
      "شارع النجفي",
    );
    await ensureApprovedVendor(
      "07705553333",
      "صيدلية الدواسة",
      ROLES.PHARMACY,
      "pharmacies",
      "حي الدواسة، قرب سوق الدواسة",
      "حي الدواسة",
    );
    await ensureApprovedVendor(
      "07706661111",
      "مختبر السلام للتحليلات الطبية",
      ROLES.LABORATORY,
      "laboratories",
      "حي النور، شارع المستشفى",
      "حي النور",
    );
    await ensureApprovedVendor(
      "07706662222",
      "مختبر النور الطبي",
      ROLES.LABORATORY,
      "laboratories",
      "حي 17 تموز، قرب مستشفى ابن سينا",
      "حي 17 تموز",
    );

    // -- Demo consultations settings for approved demo doctors -----------------
    // Runs before the demoMode guard so already-seeded deployments also get it.
    const demoDoctorRows = await ctx.db.query("doctors").collect();
    let consultSlots = 0;
    for (const d of demoDoctorRows.filter((dd) => dd.isDemo && dd.status === APPROVAL_STATUS.APPROVED)) {
      const hasSettings = await ctx.db
        .query("consultation_settings")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic !== null) {
        if (hasSettings === null) {
          await ctx.db.insert("consultation_settings", {
            doctorId: d._id,
            enabled: true,
            fee: Math.max(clinic.consultationFee, 10000),
            durationMinutes: 20,
            types: ["video", "audio"],
            updatedAt: now0,
          });
        }
        // Backfill missing availability for doctors whose settings were
        // created by an older seed version (settings without hours = doctor
        // visible in search but with no bookable slots).
        const existingAvail = await ctx.db
          .query("consultation_availability")
          .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
          .filter((q) => q.eq(q.field("isActive"), true))
          .collect();
        if (existingAvail.length === 0) {
          for (const day of clinic.workingDays) {
            await ctx.db.insert("consultation_availability", {
              doctorId: d._id,
              dayOfWeek: day,
              startTime: clinic.workStart,
              endTime: clinic.workEnd,
              isActive: true,
              createdAt: now0,
            });
            consultSlots++;
          }
        }
      }
    }

    // -- Demo pharmacy products (approved demo pharmacies) --------------------
    const demoPharmacyRows = await ctx.db
      .query("pharmacies")
      .withIndex("by_status", (q) => q.eq("status", APPROVAL_STATUS.APPROVED))
      .collect();
    const PHARMACY_PRODUCTS = [
      { name: "بانادول أقراص (Panadol)", category: "مسكنات", price: 1500, rx: false, qty: 120, desc: "باراسيتامول 500 ملغ، لتخفيف الألم والحمى." },
      { name: "بروفين 400 ملغ (Brufen)", category: "مسكنات", price: 2500, rx: false, qty: 80, desc: "إيبوبروفين 400 ملغ." },
      { name: "فيتامين D3 5000 وحدة", category: "فيتامينات", price: 6000, rx: false, qty: 60, desc: "مكمل غذائي لدعم صحة العظام." },
      { name: "أوجمنتين 1غ (Augmentin)", category: "مضادات حيوية", price: 8000, rx: true, qty: 40, desc: "أموكسيسيلين/كلافولانات — يتطلب وصفة طبية." },
      { name: "شراب كحة للأطفال", category: "أدوية أطفال", price: 3500, rx: false, qty: 50, desc: "شراب مهدئ للسعال للأطفال." },
      { name: "غسول مطهر لليدين 250 مل", category: "عناية", price: 2000, rx: false, qty: 100, desc: "مطهر كحولي لليدين." },
    ];
    for (const ph of demoPharmacyRows.filter((p) => p.isDemo)) {
      const existingProducts = await ctx.db
        .query("pharmacy_products")
        .withIndex("by_pharmacy", (q) => q.eq("pharmacyId", ph._id))
        .collect();
      if (existingProducts.length > 0) continue;
      for (const [i, p] of PHARMACY_PRODUCTS.entries()) {
        await ctx.db.insert("pharmacy_products", {
          pharmacyId: ph._id,
          name: p.name,
          category: p.category,
          description: p.desc,
          price: p.price,
          quantity: p.qty,
          requiresPrescription: p.rx,
          isActive: true,
          createdAt: now0 + i,
        });
      }
    }

    // -- Demo lab tests (approved demo labs) ----------------------------------
    const demoLabRows = await ctx.db
      .query("laboratories")
      .withIndex("by_status", (q) => q.eq("status", APPROVAL_STATUS.APPROVED))
      .collect();
    const LAB_TESTS = [
      { name: "تعداد الدم الكامل (CBC)", price: 8000, time: "نفس اليوم", desc: "فحص شامل لخلايا الدم (كريات حمراء، بيضاء، صفائح)." },
      { name: "فحص السكر التراكمي (HbA1c)", price: 12000, time: "24 ساعة", desc: "معدل السكر في الدم خلال 3 أشهر." },
      { name: "وظائف الكلى (Urea & Creatinine)", price: 10000, time: "24 ساعة", desc: "تقييم عمل الكليتين." },
      { name: "وظائف الكبد (GOT/GPT)", price: 10000, time: "24 ساعة", desc: "إنزيمات الكبد." },
      { name: "فحص فيتامين D", price: 25000, time: "48 ساعة", desc: "قياس مستوى فيتامين د في الدم." },
      { name: "تحليل البول العام (Urine Analysis)", price: 5000, time: "نفس اليوم", desc: "فحص عام للبول." },
      { name: "فحص الدهون (Lipid Profile)", price: 15000, time: "24 ساعة", desc: "الكوليسترول والدهون الثلاثية." },
    ];
    for (const lab of demoLabRows.filter((l) => l.isDemo)) {
      const existingTests = await ctx.db
        .query("lab_tests")
        .withIndex("by_laboratory", (q) => q.eq("laboratoryId", lab._id))
        .collect();
      if (existingTests.length > 0) continue;
      for (const [i, t] of LAB_TESTS.entries()) {
        await ctx.db.insert("lab_tests", {
          laboratoryId: lab._id,
          name: t.name,
          description: t.desc,
          price: t.price,
          resultTime: t.time,
          isActive: true,
          createdAt: now0 + i,
        });
      }
    }

    // Runs before the demoMode guard so already-seeded deployments also get it:
    // demo clinics are curated + approved, so they should always show the
    // verified badge in search (previously tied to the featured flag only).
    const demoClinicRows = await ctx.db.query("clinics").collect();
    for (const c of demoClinicRows.filter((cc) => cc.isDemo)) {
      if (!c.isVerified || c.status !== APPROVAL_STATUS.APPROVED) {
        await ctx.db.patch(c._id, {
          isVerified: true,
          status: APPROVAL_STATUS.APPROVED,
          updatedAt: now0,
        });
      }
    }

    // Idempotency guard.
    const existing = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "demoMode"))
      .first();
    if (existing?.value === true) return { seeded: false };

    const now = Date.now();

    // -- Base data -----------------------------------------------------------
    for (const [i, s] of SPECIALTIES.entries()) {
      const dup = await ctx.db
        .query("specialties")
        .withIndex("by_slug", (q) => q.eq("slug", s.en.toLowerCase().replace(/\s+/g, "-")))
        .first();
      if (dup === null) {
        await ctx.db.insert("specialties", {
          nameAr: s.ar,
          nameEn: s.en,
          nameKu: s.ku,
          slug: s.en.toLowerCase().replace(/\s+/g, "-"),
          icon: s.icon,
          sortOrder: i,
        });
      }
    }

    let ninevehId = await ctx.db
      .query("governorates")
      .withIndex("by_slug", (q) => q.eq("slug", "nineveh"))
      .first()
      .then((g) => g?._id);
    if (ninevehId === undefined) {
      ninevehId = await ctx.db.insert("governorates", {
        nameAr: "نينوى",
        nameEn: "Nineveh",
        nameKu: "نەینەوا",
        slug: "nineveh",
        sortOrder: 0,
        isActive: true,
      });
    }
    const areaIds: Id<"areas">[] = [];
    for (const [i, name] of AREAS.entries()) {
      const dup = await ctx.db
        .query("areas")
        .withIndex("by_slug", (q) => q.eq("slug", AREAS_EN[name].toLowerCase().replace(/\s+/g, "-")))
        .first();
      if (dup === null) {
        areaIds.push(
          await ctx.db.insert("areas", {
            governorateId: ninevehId,
            nameAr: name,
            nameEn: AREAS_EN[name],
            nameKu: name,
            slug: AREAS_EN[name].toLowerCase().replace(/\s+/g, "-"),
            sortOrder: i,
          }),
        );
      } else {
        areaIds.push(dup._id);
      }
    }

    // -- Users ---------------------------------------------------------------
    async function seedUser(
      phone: string,
      name: string,
      role: "patient" | "doctor" | "admin",
      gender: "male" | "female" = "male",
    ) {
      const existingUser = await ctx.db
        .query("users")
        .withIndex("phone", (q) => q.eq("phone", phone))
        .first();
      if (existingUser !== null) return existingUser._id;
      const userId = await ctx.db.insert("users", {
        name,
        fullName: name,
        phone,
        role,
        status: ACCOUNT_STATUS.ACTIVE,
        language: "ar",
        gender,
      });
      await ctx.db.insert("authAccounts", {
        userId,
        provider: "phone-otp",
        providerAccountId: phone,
      });
      if (role === ROLES.PATIENT) {
        await ctx.db.insert("patients", { userId, createdAt: now });
      }
      return userId;
    }

    const patient1 = await seedUser("07701234567", "أحمد الجبوري", ROLES.PATIENT, "male");
    const patient2 = await seedUser("07704567890", "سارة العبيدي", ROLES.PATIENT, "female");

    const specByName = async (ar: string) => {
      const rows = await ctx.db.query("specialties").collect();
      return rows.find((s) => s.nameAr === ar)!._id;
    };

    interface DoctorSeed {
      phone: string;
      name: string;
      gender: "male" | "female";
      spec: string;
      clinic: string;
      areaIdx: number;
      address: string;
      fee: number;
      days: number[];
      start: string;
      end: string;
      duration: number;
      featured: boolean;
      bio: string;
      years: number;
      reg: string;
      rating: number;
      ratingCount: number;
    }

    const doctorSeeds: DoctorSeed[] = [
      {
        phone: "07709876543", name: "د. عمر النعيمي", gender: "male", spec: "طب عام",
        clinic: "مجمع النور الطبي", areaIdx: 3, address: "شارع النجفي، قرب مستشفى السلام", fee: 15000,
        days: [0, 1, 2, 3, 4, 5], start: "09:00", end: "14:00", duration: 20, featured: true,
        bio: "طبيب عام بخبرة 12 عاماً في الطب الأسري والرعاية الأولية. عضو نقابة أطباء العراق.",
        years: 12, reg: "IQ-2020-11452", rating: 4.8, ratingCount: 47,
      },
      {
        phone: "07705678901", name: "د. ليلى الحسني", gender: "female", spec: "النسائية والتوليد",
        clinic: "عيادات د. ليلى التخصصية", areaIdx: 0, address: "حي الزهور، مجمع الشفاء الطبي - الطابق الثاني", fee: 25000,
        days: [0, 2, 4], start: "15:00", end: "19:00", duration: 30, featured: true,
        bio: "استشارية نسائية وتوليد، متابعة الحمل والولادة الآمنة وعلاج تأخر الإنجاب.",
        years: 15, reg: "IQ-2015-20319", rating: 4.9, ratingCount: 83,
      },
      {
        phone: "07703456789", name: "د. كرم الدباغ", gender: "male", spec: "العظام والمفاصل",
        clinic: "مركز الدباغ لجراحة العظام", areaIdx: 1, address: "حي الدواسة، شارع العيادات", fee: 30000,
        days: [1, 3, 5], start: "10:00", end: "13:00", duration: 25, featured: false,
        bio: "جراح عظام ومفاصل، كسور الرياضيين وجراحة المناظير.",
        years: 10, reg: "IQ-2018-33127", rating: 4.6, ratingCount: 39,
      },
      {
        phone: "07702345678", name: "د. هبة الطائي", gender: "female", spec: "طب الأطفال",
        clinic: "عيادة د. هبة للأطفال", areaIdx: 4, address: "حي الصناعة، عمارة الأمل", fee: 20000,
        days: [0, 1, 3, 4], start: "16:00", end: "20:00", duration: 20, featured: true,
        bio: "أخصائية طب أطفال وحديثي الولادة، متابعة التطعيمات والنمو والتطور.",
        years: 9, reg: "IQ-2021-44511", rating: 4.7, ratingCount: 61,
      },
      {
        phone: "07706789012", name: "د. سمير الصفار", gender: "male", spec: "أمراض القلب",
        clinic: "مركز الصفار القلبي", areaIdx: 5, address: "حي الغابات، مقابل مستشفى ابن سينا", fee: 35000,
        days: [0, 2, 4], start: "09:00", end: "12:00", duration: 30, featured: false,
        bio: "استشاري أمراض القلب والقسطرة العلاجية، عضو الجمعية العراقية لأمراض القلب.",
        years: 18, reg: "IQ-2008-55102", rating: 4.9, ratingCount: 94,
      },
      {
        phone: "07707890123", name: "د. رنا العباجي", gender: "female", spec: "الأمراض الجلدية",
        clinic: "عيادات الجلد والتجميل", areaIdx: 6, address: "شارع النجفي، بناية الصحة", fee: 22000,
        days: [1, 2, 3, 5], start: "12:00", end: "16:00", duration: 15, featured: false,
        bio: "أخصائية أمراض جلدية وعلاج الليزر، حب الشباب والتصبغات والبهاق.",
        years: 8, reg: "IQ-2022-66708", rating: 4.5, ratingCount: 28,
      },
      {
        phone: "07701239876", name: "د. ياسر البياتي", gender: "male", spec: "طب العيون",
        clinic: "مجمع الرؤية للعيون", areaIdx: 7, address: "حي الطيران، شارع العيون", fee: 28000,
        days: [0, 3, 4, 5], start: "10:00", end: "14:00", duration: 20, featured: false,
        bio: "أخصائي طب وجراحة العيون، الماء الأبيض والليزك وتصحيح النظر.",
        years: 13, reg: "IQ-2013-77810", rating: 4.7, ratingCount: 52,
      },
      {
        phone: "07706543210", name: "د. أمل السامرائي", gender: "female", spec: "طب الأسنان",
        clinic: "عيادات أمل لطب الأسنان", areaIdx: 8, address: "الفيصلية، مقابل صيدلية النخبة", fee: 18000,
        days: [1, 2, 3, 4, 5], start: "09:30", end: "13:30", duration: 30, featured: false,
        bio: "أخصائية طب وتجميل الأسنان، التقويم وزراعة الأسنان.",
        years: 11, reg: "IQ-2017-88914", rating: 4.8, ratingCount: 44,
      },
    ];

    const seededDoctorIds: string[] = [];
    for (const s of doctorSeeds) {
      const specialtyId = await specByName(s.spec);
      const existingDoctor = await ctx.db
        .query("doctors")
        .withIndex("by_specialty", (q) => q.eq("specialtyId", specialtyId).eq("status", APPROVAL_STATUS.APPROVED))
        .first();
      if (existingDoctor !== null) {
        seededDoctorIds.push(existingDoctor._id);
        continue;
      }
      const userId = await seedUser(s.phone, s.name, ROLES.DOCTOR, s.gender);
      const doctorId = await ctx.db.insert("doctors", {
        userId,
        specialtyId,
        fullName: s.name,
        gender: s.gender,
        bio: s.bio,
        yearsExperience: s.years,
        registrationNumber: s.reg,
        status: APPROVAL_STATUS.APPROVED,
        rating: s.rating,
        ratingCount: s.ratingCount,
        isFeatured: s.featured,
        isDemo: true,
        createdAt: now,
      });
      const clinicId = await ctx.db.insert("clinics", {
        doctorId,
        name: s.clinic,
        phone: s.phone,
        whatsapp: s.phone,
        address: s.address,
        areaId: areaIds[s.areaIdx],
        description: s.bio,
        consultationFee: s.fee,
        workingDays: s.days,
        workStart: s.start,
        workEnd: s.end,
        slotDurationMinutes: s.duration,
        maxPerSlot: 1,
        maxPerDay: 0,
        status: APPROVAL_STATUS.APPROVED,
        isVerified: true,
        isFeatured: s.featured,
        isDemo: true,
        createdAt: now,
      });
      for (const day of s.days) {
        await ctx.db.insert("doctor_availability", {
          clinicId,
          dayOfWeek: day,
          startTime: s.start,
          endTime: s.end,
          isActive: true,
          createdAt: now,
        });
      }
      await ctx.db.insert("subscriptions", {
        clinicId,
        plan: "free",
        status: "active",
        pricePerMonth: 0,
        startsAt: now,
        endsAt: now + 365 * 24 * 3600 * 1000,
        createdAt: now,
      });
      seededDoctorIds.push(doctorId);
    }

    // -- Admin ---------------------------------------------------------------
    const adminUserId = await seedUser("07701112222", "مدير النظام", ROLES.ADMIN, "male");
    const adminExists = await ctx.db
      .query("admin_users")
      .withIndex("by_user", (q) => q.eq("userId", adminUserId))
      .first();
    if (adminExists === null) {
      await ctx.db.insert("admin_users", { userId: adminUserId, role: "superadmin", createdAt: now });
    }

    // -- Demo appointments + reviews + notifications --------------------------
    const doctors = await ctx.db.query("doctors").collect();
    const demoDoctors = doctors.filter((d) => d.isDemo);
    const demoClinics = new Map<Id<"doctors">, Id<"clinics">>();
    for (const d of demoDoctors) {
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic !== null) demoClinics.set(d._id, clinic._id);
    }

    // One completed + one upcoming per demo doctor for patient1.
    for (const [doctorId, clinicId] of demoClinics) {
      const clinic = await ctx.db.get(clinicId);
      if (clinic === null) continue;

      // Past appointment (completed 10-40 days ago)
      const pastDays = 10 + Math.floor(Math.random() * 20);
      const pastDate = dateInDays(-pastDays);
      const pastSlot = await ctx.db.insert("appointment_slots", {
        clinicId,
        doctorId,
        date: pastDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        status: "booked",
        maxBookings: clinic.maxPerSlot,
        bookedCount: 1,
        createdAt: now,
      });
      await ctx.db.insert("appointments", {
        bookingNumber: `MW-DEMO${Math.floor(100000 + Math.random() * 899999)}`,
        patientId: patient1,
        doctorId,
        clinicId,
        slotId: pastSlot,
        date: pastDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        fee: clinic.consultationFee,
        status: "completed",
        paymentStatus: PAYMENT_STATUS.PAID,
        reviewed: false,
        createdAt: now - pastDays * 24 * 3600 * 1000,
      });

      // One future appointment for patient1 in the next 1-4 days.
      const futureDays = 1 + Math.floor(Math.random() * 4);
      const futureDate = dateInDays(futureDays);
      const futureSlot = await ctx.db.insert("appointment_slots", {
        clinicId,
        doctorId,
        date: futureDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        status: "booked",
        maxBookings: clinic.maxPerSlot,
        bookedCount: 1,
        createdAt: now,
      });
      const futureApptId = await ctx.db.insert("appointments", {
        bookingNumber: `MW-DEMO${Math.floor(100000 + Math.random() * 899999)}`,
        patientId: patient1,
        doctorId,
        clinicId,
        slotId: futureSlot,
        date: futureDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        fee: clinic.consultationFee,
        status: "confirmed",
        paymentStatus: PAYMENT_STATUS.UNPAID,
        reviewed: false,
        createdAt: now,
      });
      await ctx.db.insert("notifications", {
        userId: patient1,
        type: "booking_confirmed",
        title: "تم تأكيد حجزك بنجاح 🎉",
        body: "حجزك مؤكد. تذكّر الوصول قبل الموعد بـ 10 دقائق.",
        link: `/appointments/${futureApptId}`,
        isRead: false,
        createdAt: now,
      });
    }

    // Reviews for a couple of demo doctors from patient2.
    const demoDoctorDocs = demoDoctors.slice(0, 3);
    for (const d of demoDoctorDocs) {
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic === null) continue;
      const reviewDate = dateInDays(-(5 + Math.floor(Math.random() * 10)));
      const slot = await ctx.db.insert("appointment_slots", {
        clinicId: clinic._id,
        doctorId: d._id,
        date: reviewDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        status: "booked",
        maxBookings: clinic.maxPerSlot,
        bookedCount: 1,
        createdAt: now,
      });
      const apptId = await ctx.db.insert("appointments", {
        bookingNumber: `MW-DEMO${Math.floor(100000 + Math.random() * 899999)}`,
        patientId: patient2,
        doctorId: d._id,
        clinicId: clinic._id,
        slotId: slot,
        date: reviewDate,
        startTime: clinic.workStart,
        endTime: clinic.workEnd,
        fee: clinic.consultationFee,
        status: "completed",
        paymentStatus: PAYMENT_STATUS.PAID,
        reviewed: true,
        createdAt: now,
      });
      const ratings = [5, 4, 5];
      const comments = [
        "طبيب ممتاز واهتمام واضح بالمريض، تعامل راقي وانتظار قصير.",
        "عيادة نظيفة ومنظمة، والكشف دقيق. أنصح به.",
        "تجربة ممتازة، المواعيد دقيقة والدكتور يستمع باهتمام.",
      ];
      await ctx.db.insert("reviews", {
        appointmentId: apptId,
        patientId: patient2,
        doctorId: d._id,
        rating: ratings[Math.floor(Math.random() * ratings.length)],
        comment: comments[Math.floor(Math.random() * comments.length)],
        status: "visible",
        createdAt: now,
      });
    }

    // Admin welcome notification + audit log.
    await ctx.db.insert("notifications", {
      userId: adminUserId,
      type: "system",
      title: "مرحباً بك في لوحة تحكم موعدي",
      body: "تم تجهيز بيانات تجريبية لمدينة الموصل. يمكنك إدارة الأطباء والعيادات من هنا.",
      link: "/admin",
      isRead: false,
      createdAt: now,
    });
    await ctx.db.insert("audit_logs", {
      adminId: adminUserId,
      action: "seedDemoData",
      targetType: "system",
      targetId: "seed",
      details: "تم تحميل البيانات التجريبية للموصل",
      createdAt: now,
    });

    await ctx.db.insert("settings", { key: "demoMode", value: true });
    await ctx.db.insert("settings", { key: "cancelWindowMinutes", value: 120 });

    return { seeded: true };
  },
});

/** Remove all demo data (demo doctors, clinics, their data, and demo users). */
export const deleteDemoData = mutation({
  args: {},
  handler: async (ctx) => {
    const demoDoctors = await ctx.db
      .query("doctors")
      .filter((q) => q.eq(q.field("isDemo"), true))
      .collect();
    const demoClinics: Id<"clinics">[] = [];
    for (const d of demoDoctors) {
      const clinic = await ctx.db
        .query("clinics")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .first();
      if (clinic !== null) demoClinics.push(clinic._id);
    }

    const demoUserIds = new Set<Id<"users">>();
    for (const phone of DEMO_PHONES) {
      const user = await ctx.db
        .query("users")
        .withIndex("phone", (q) => q.eq("phone", phone))
        .first();
      if (user !== null) demoUserIds.add(user._id);
    }

    const appointmentIds: Id<"appointments">[] = [];
    const doctorIdSet = new Set(demoDoctors.map((d) => d._id));
    const clinicIdSet = new Set(demoClinics);

    const appointments = await ctx.db.query("appointments").collect();
    for (const a of appointments) {
      if (doctorIdSet.has(a.doctorId) || clinicIdSet.has(a.clinicId)) {
        appointmentIds.push(a._id);
      }
    }

    // Cascade deletes.
    for (const id of appointmentIds) {
      const appt = await ctx.db.get(id);
      if (appt !== null) {
        const slot = await ctx.db.get(appt.slotId);
        if (slot !== null) await ctx.db.delete(slot._id);
      }
      await ctx.db.delete(id);
    }
    if (clinicIdSet.size > 0) {
      const slots = await ctx.db
        .query("appointment_slots")
        .filter((q) => {
          const ids = [...clinicIdSet];
          return q.or(...ids.map((id) => q.eq(q.field("clinicId"), id)));
        })
        .collect();
      for (const s of slots) await ctx.db.delete(s._id);
      const availability = await ctx.db
        .query("doctor_availability")
        .filter((q) => {
          const ids = [...clinicIdSet];
          return q.or(...ids.map((id) => q.eq(q.field("clinicId"), id)));
        })
        .collect();
      for (const a of availability) await ctx.db.delete(a._id);
    }
    const reviews = await ctx.db.query("reviews").collect();
    for (const r of reviews) {
      if (doctorIdSet.has(r.doctorId)) await ctx.db.delete(r._id);
    }
    const payments = await ctx.db.query("payments").collect();
    for (const p of payments) {
      if (doctorIdSet.has(p.doctorId)) await ctx.db.delete(p._id);
    }
    const subscriptions = await ctx.db.query("subscriptions").collect();
    for (const s of subscriptions) {
      if (clinicIdSet.has(s.clinicId)) await ctx.db.delete(s._id);
    }
    const notifications = await ctx.db.query("notifications").collect();
    for (const n of notifications) {
      if (demoUserIds.has(n.userId)) await ctx.db.delete(n._id);
    }
    for (const clinicId of demoClinics) await ctx.db.delete(clinicId);
    for (const d of demoDoctors) await ctx.db.delete(d._id);

    // New services cleanup (consultations, pharmacy catalogue/orders, labs).
    const consultations = await ctx.db.query("consultations").collect();
    for (const c of consultations) {
      if (doctorIdSet.has(c.doctorId)) await ctx.db.delete(c._id);
    }
    for (const d of demoDoctors) {
      const settings = await ctx.db
        .query("consultation_settings")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .collect();
      for (const s of settings) await ctx.db.delete(s._id);
      const avail = await ctx.db
        .query("consultation_availability")
        .withIndex("by_doctor", (q) => q.eq("doctorId", d._id))
        .collect();
      for (const a of avail) await ctx.db.delete(a._id);
    }

    // Products/orders of demo pharmacies.
    const demoPharmacyIds: Id<"pharmacies">[] = [];
    for (const userId of demoUserIds) {
      const ph = await ctx.db
        .query("pharmacies")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (ph !== null) demoPharmacyIds.push(ph._id);
    }
    const demoLabIds: Id<"laboratories">[] = [];
    for (const userId of demoUserIds) {
      const lab = await ctx.db
        .query("laboratories")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (lab !== null) demoLabIds.push(lab._id);
    }
    const allProducts = await ctx.db.query("pharmacy_products").collect();
    const allOrders = await ctx.db.query("orders").collect();
    const allItems = await ctx.db.query("order_items").collect();
    const orderIdSet = new Set(allOrders.filter((o) => demoPharmacyIds.includes(o.pharmacyId)).map((o) => o._id));
    for (const p of allProducts) {
      if (demoPharmacyIds.includes(p.pharmacyId)) await ctx.db.delete(p._id);
    }
    for (const i of allItems) {
      if (orderIdSet.has(i.orderId)) await ctx.db.delete(i._id);
    }
    for (const o of allOrders) {
      if (demoPharmacyIds.includes(o.pharmacyId)) await ctx.db.delete(o._id);
    }

    // Tests/bookings/results of demo labs.
    const allTests = await ctx.db.query("lab_tests").collect();
    const allBookings = await ctx.db.query("lab_bookings").collect();
    const allResults = await ctx.db.query("lab_results").collect();
    const bookingIdSet = new Set(allBookings.filter((b) => demoLabIds.includes(b.laboratoryId)).map((b) => b._id));
    for (const t of allTests) {
      if (demoLabIds.includes(t.laboratoryId)) await ctx.db.delete(t._id);
    }
    for (const r of allResults) {
      if (bookingIdSet.has(r.labBookingId)) await ctx.db.delete(r._id);
    }
    for (const b of allBookings) {
      if (demoLabIds.includes(b.laboratoryId)) await ctx.db.delete(b._id);
    }

    // Demo users (patients + doctors + pharmacy + lab + admin) and their auth data.
    for (const userId of demoUserIds) {
      const accounts = await ctx.db
        .query("authAccounts")
        .filter((q) => q.eq(q.field("userId"), userId))
        .collect();
      for (const a of accounts) await ctx.db.delete(a._id);
      const patientRow = await ctx.db
        .query("patients")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (patientRow !== null) await ctx.db.delete(patientRow._id);
      const pharmacyRow = await ctx.db
        .query("pharmacies")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (pharmacyRow !== null) await ctx.db.delete(pharmacyRow._id);
      const labRow = await ctx.db
        .query("laboratories")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (labRow !== null) await ctx.db.delete(labRow._id);
      await ctx.db.delete(userId);
    }

    const demoSetting = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "demoMode"))
      .first();
    if (demoSetting !== null) await ctx.db.delete(demoSetting._id);
    return { ok: true, removedDoctors: demoDoctors.length, removedClinics: demoClinics.length };
  },
});
