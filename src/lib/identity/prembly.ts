import { getRedis } from "@/lib/redis";
import {
  DEFAULT_IDENTITY_CATALOG,
  type CacCompanyType,
  type IdentityServiceCode,
} from "@/lib/identity/catalog";

const PREMBLY_BASE_URL = "https://api.prembly.com";
const WALLET_CACHE_KEY = "prembly:wallet:v1";
const WALLET_CACHE_TTL_SEC = 90;
const REQUEST_TIMEOUT_MS = 25_000;

export type PremblyMode = "SANDBOX" | "LIVE" | "UNCONFIGURED";

export type PremblyWalletStatus = {
  configured: boolean;
  mode: PremblyMode;
  status: "HEALTHY" | "DEGRADED" | "DISABLED";
  organisationName: string | null;
  balanceNgn: number | null;
  currency: string;
  isActive: boolean;
  isLocked: boolean;
  latencyMs: number | null;
  error: string | null;
  checkedAt: string;
};

export type IdentityDirector = {
  name: string;
  role: string;
  status?: string;
  address?: string;
};

export type IdentityRecordField = {
  label: string;
  value: string;
};

export type IdentityVerificationResult = {
  serviceCode: IdentityServiceCode;
  serviceName: string;
  sandboxMode: boolean;
  verified: boolean;
  responseCode: string;
  message: string;
  reference: string | null;
  verificationId: string | null;
  wasCharged: boolean;
  costNgn: number | null;
  currency: string;
  latencyMs: number;
  /** Primary display name (subject full name, company name, or vehicle label). */
  subjectName: string | null;
  /** Structured normalized fields for slip & PDF/PNG rendering (never stored raw in DB). */
  record: {
    fullName?: string;
    surname?: string;
    firstName?: string;
    middleName?: string;
    nin?: string;
    vnin?: string;
    bvn?: string;
    tin?: string;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    gender?: string;
    maritalStatus?: string;
    nationality?: string;
    stateOfOrigin?: string;
    lgaOfOrigin?: string;
    stateOfResidence?: string;
    lgaOfResidence?: string;
    residenceTown?: string;
    address?: string;
    enrollmentBank?: string;
    enrollmentBranch?: string;
    levelOfAccount?: string;
    registrationDate?: string;
    trackingId?: string;
    watchListed?: string;
    photoDataUrl?: string;
    companyName?: string;
    rcNumber?: string;
    companyType?: string;
    companyStatus?: string;
    directors?: IdentityDirector[];
    vehicleNumber?: string;
    vehicleName?: string;
    vehicleColor?: string;
    fields: IdentityRecordField[];
  };
};

function getPremblyApiKey(): string {
  return (process.env.PREMBLY_API_KEY || "").trim();
}

export function getPremblyMode(): PremblyMode {
  const key = getPremblyApiKey();
  if (!key) return "UNCONFIGURED";
  if (key.startsWith("test_sk_")) return "SANDBOX";
  return "LIVE";
}

export function isPremblyConfigured(): boolean {
  return getPremblyApiKey().length > 0;
}

function cleanStr(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const s = String(value).replace(/\s+/g, " ").trim();
  if (!s || s.toLowerCase() === "n/a" || s.toLowerCase() === "null") return undefined;
  return s;
}

function normalizeGender(raw: unknown): string | undefined {
  const s = cleanStr(raw)?.toLowerCase();
  if (!s) return undefined;
  if (s === "m" || s === "male") return "Male";
  if (s === "f" || s === "female") return "Female";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Safely convert Prembly portrait fields (`photo`, `base64Image`) into a renderable
 * `data:image/...;base64,...` URI while filtering out sandbox placeholder text.
 */
function normalizePhotoDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed.length < 80) return undefined;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/i.test(trimmed)) {
    return trimmed.replace(/[\r\n\s]/g, "");
  }
  const compact = trimmed.replace(/[\r\n\s]/g, "");
  // Reject non-base64 placeholders (e.g. "base64 image content")
  if (!/^[A-Za-z0-9+/=]+$/.test(compact)) return undefined;
  if (compact.startsWith("/9j/")) return `data:image/jpeg;base64,${compact}`;
  if (compact.startsWith("iVBORw0KGgo")) return `data:image/png;base64,${compact}`;
  if (compact.startsWith("UklGR")) return `data:image/webp;base64,${compact}`;
  return `data:image/jpeg;base64,${compact}`;
}

function sanitizePremblyError(raw: unknown): string {
  const msg = String(raw || "Identity provider request failed")
    .replace(/\b(live_sk|test_sk|live_pk|test_pk)_[A-Za-z0-9]+/gi, "[REDACTED]")
    .trim();
  return msg.slice(0, 220) || "Identity verification failed";
}

function pushField(
  fields: IdentityRecordField[],
  label: string,
  value: string | undefined
) {
  if (value) fields.push({ label, value });
}

function normalizeRecord(
  code: IdentityServiceCode,
  rawData: unknown
): {
  subjectName: string | null;
  record: IdentityVerificationResult["record"];
} {
  const fields: IdentityRecordField[] = [];

  if (code === "CAC_CHECK") {
    const item = (
      Array.isArray(rawData) ? rawData[0] : rawData
    ) as Record<string, unknown> | null;
    if (!item || typeof item !== "object") {
      return { subjectName: null, record: { fields } };
    }

    const companyName = cleanStr(item.company_name);
    const rcNumber = cleanStr(item.rc_number);
    const companyType = cleanStr(item.company_type ?? item.entity_type);
    const companyStatus = cleanStr(item.company_status);
    const address = cleanStr(item.company_address ?? item.branchAddress);
    const email = cleanStr(item.email_address);
    const regDateRaw = cleanStr(item.registrationDate);
    const registrationDate = regDateRaw ? regDateRaw.slice(0, 10) : undefined;
    const state = cleanStr(item.state);
    const city = cleanStr(item.city);
    const lga = cleanStr(item.lga);

    const rawDirectors = Array.isArray(item.directors) ? item.directors : [];
    const directors: IdentityDirector[] = [];
    for (const d of rawDirectors.slice(0, 12)) {
      if (!d || typeof d !== "object") continue;
      const rec = d as Record<string, unknown>;
      const nameParts = [
        cleanStr(rec.surname),
        cleanStr(rec.firstname),
        cleanStr(rec.otherName),
      ].filter(Boolean);
      const name = nameParts.join(" ").trim() || cleanStr(rec.corporationName);
      if (!name) continue;
      const aff = rec.affiliateTypeFk as Record<string, unknown> | null;
      const role = cleanStr(aff?.name ?? aff?.description ?? rec.occupation) || "Officer";
      directors.push({
        name,
        role,
        status: cleanStr(rec.status),
        address: cleanStr(rec.address),
      });
    }

    pushField(fields, "Company Name", companyName);
    pushField(
      fields,
      "Registration Number",
      rcNumber ? `${companyType ? `${companyType} ` : ""}${rcNumber}` : undefined
    );
    pushField(fields, "Operating Status", companyStatus);
    pushField(fields, "Registration Date", registrationDate);
    pushField(fields, "Registered Address", address);
    pushField(
      fields,
      "Location",
      [city, lga, state].filter(Boolean).join(", ") || undefined
    );
    pushField(fields, "Official Email", email);
    if (directors.length > 0) {
      pushField(fields, "Registered Officers", `${directors.length} listed`);
    }

    return {
      subjectName: companyName || rcNumber || null,
      record: {
        companyName,
        rcNumber,
        companyType,
        companyStatus,
        address,
        email,
        registrationDate,
        stateOfResidence: state,
        lgaOfResidence: lga,
        directors,
        fields,
      },
    };
  }

  if (code === "VEHICLE_PLATE") {
    const d = (rawData && typeof rawData === "object" ? rawData : {}) as Record<
      string,
      unknown
    >;
    const vehicleNumber = cleanStr(d.vehicle_number ?? d.registration_number);
    const vehicleName = cleanStr(
      d.vehicle_name ??
        ([cleanStr(d.car_make), cleanStr(d.car_model)].filter(Boolean).join(" ") ||
          undefined)
    );
    const vehicleColor = cleanStr(d.vehicle_color ?? d.body_color);

    pushField(fields, "Plate Number", vehicleNumber);
    pushField(fields, "Vehicle Make / Model", vehicleName);
    pushField(fields, "Body Color", vehicleColor);

    return {
      subjectName: [vehicleName, vehicleNumber].filter(Boolean).join(" · ") || null,
      record: {
        vehicleNumber,
        vehicleName,
        vehicleColor,
        fields,
      },
    };
  }

  const d = (rawData && typeof rawData === "object" ? rawData : {}) as Record<
    string,
    unknown
  >;

  if (code === "BVN_VERIFY") {
    const firstName = cleanStr(d.firstName ?? d.first_name);
    const middleName = cleanStr(d.middleName ?? d.middle_name);
    const surname = cleanStr(d.lastName ?? d.last_name ?? d.surname);
    const fullName =
      [surname, firstName, middleName].filter(Boolean).join(" ") ||
      cleanStr(d.nameOnCard);
    const bvn = cleanStr(d.bvn);
    const nin = cleanStr(d.nin);
    const dateOfBirth = cleanStr(d.dateOfBirth ?? d.dob);
    const gender = normalizeGender(d.gender);
    const phone = cleanStr(d.phoneNumber1 ?? d.phoneNumber ?? d.phone_number);
    const phone2 = cleanStr(d.phoneNumber2);
    const email = cleanStr(d.email);
    const maritalStatus = cleanStr(d.maritalStatus);
    const nationality = cleanStr(d.nationality);
    const stateOfOrigin = cleanStr(d.stateOfOrigin);
    const lgaOfOrigin = cleanStr(d.lgaOfOrigin);
    const stateOfResidence = cleanStr(d.stateOfResidence);
    const lgaOfResidence = cleanStr(d.lgaOfResidence);
    const address = cleanStr(d.residentialAddress);
    const enrollmentBank = cleanStr(d.enrollmentBank);
    const enrollmentBranch = cleanStr(d.enrollmentBranch);
    const levelOfAccount = cleanStr(d.levelOfAccount);
    const registrationDate = cleanStr(d.registrationDate);
    const watchListed = cleanStr(d.watchListed);
    const photoDataUrl = normalizePhotoDataUrl(d.base64Image ?? d.photo);

    pushField(fields, "BVN", bvn);
    pushField(fields, "Full Name", fullName);
    pushField(fields, "Date of Birth", dateOfBirth);
    pushField(fields, "Gender", gender);
    pushField(fields, "Phone Number", phone);
    pushField(fields, "Alt. Phone", phone2);
    pushField(fields, "Email Address", email);
    pushField(fields, "Linked NIN", nin);
    pushField(fields, "Marital Status", maritalStatus);
    pushField(fields, "Nationality", nationality);
    pushField(
      fields,
      "Origin (LGA / State)",
      [lgaOfOrigin, stateOfOrigin].filter(Boolean).join(", ") || undefined
    );
    pushField(fields, "Residential Address", address);
    pushField(
      fields,
      "Residence (LGA / State)",
      [lgaOfResidence, stateOfResidence].filter(Boolean).join(", ") || undefined
    );
    pushField(fields, "Enrollment Bank / Branch", [enrollmentBank, enrollmentBranch].filter(Boolean).join(" · ") || undefined);
    pushField(fields, "Account Level", levelOfAccount);
    pushField(fields, "Registration Date", registrationDate);
    pushField(fields, "Watchlist Flag", watchListed);

    return {
      subjectName: fullName || bvn || null,
      record: {
        fullName,
        surname,
        firstName,
        middleName,
        bvn,
        nin,
        phone,
        email,
        dateOfBirth,
        gender,
        maritalStatus,
        nationality,
        stateOfOrigin,
        lgaOfOrigin,
        stateOfResidence,
        lgaOfResidence,
        address,
        enrollmentBank,
        enrollmentBranch,
        levelOfAccount,
        registrationDate,
        watchListed,
        photoDataUrl,
        fields,
      },
    };
  }

  // NIN_VERIFY, NIN_PHONE, NIN_TIN
  const tinData = (
    d.tin_data && typeof d.tin_data === "object" ? d.tin_data : null
  ) as Record<string, unknown> | null;

  const surname = cleanStr(d.surname ?? tinData?.lastName);
  const firstName = cleanStr(d.firstname ?? d.first_name ?? tinData?.firstName);
  const middleName = cleanStr(d.middlename ?? d.middle_name);
  const fullName = [surname, firstName, middleName].filter(Boolean).join(" ") || undefined;
  const nin = cleanStr(d.nin);
  const vnin = cleanStr(d.vnin);
  const tin = cleanStr(tinData?.tin ?? d.tin);
  const dateOfBirth = cleanStr(d.birthdate ?? d.dateOfBirth);
  const gender = normalizeGender(d.gender);
  const phone = cleanStr(d.telephoneno ?? d.phone);
  const email = cleanStr(d.email);
  const maritalStatus = cleanStr(d.maritalstatus);
  const nationality = cleanStr(d.birthcountry);
  const stateOfOrigin = cleanStr(d.self_origin_state ?? d.birthstate);
  const lgaOfOrigin = cleanStr(d.self_origin_lga ?? d.birthlga);
  const stateOfResidence = cleanStr(d.residence_state);
  const lgaOfResidence = cleanStr(d.residence_lga);
  const residenceTown = cleanStr(d.residence_town);
  const address = cleanStr(d.residence_address);
  const trackingId = cleanStr(d.trackingId);
  const photoDataUrl = normalizePhotoDataUrl(d.photo);

  if (tin) pushField(fields, "Tax ID (TIN)", tin);
  pushField(fields, "NIN", nin);
  pushField(fields, "Full Name", fullName);
  pushField(fields, "Date of Birth", dateOfBirth);
  pushField(fields, "Gender", gender);
  pushField(fields, "Phone Number", phone);
  pushField(fields, "Email Address", email);
  pushField(fields, "Marital Status", maritalStatus);
  pushField(fields, "Nationality", nationality);
  pushField(
    fields,
    "Origin (LGA / State)",
    [lgaOfOrigin, stateOfOrigin].filter(Boolean).join(", ") || undefined
  );
  pushField(fields, "Residential Address", address);
  pushField(
    fields,
    "Residence (Town / State)",
    [residenceTown, lgaOfResidence, stateOfResidence].filter(Boolean).join(", ") ||
      undefined
  );
  pushField(fields, "Tracking ID", trackingId);

  return {
    subjectName: fullName || nin || null,
    record: {
      fullName,
      surname,
      firstName,
      middleName,
      nin,
      vnin,
      tin,
      phone,
      email,
      dateOfBirth,
      gender,
      maritalStatus,
      nationality,
      stateOfOrigin,
      lgaOfOrigin,
      stateOfResidence,
      lgaOfResidence,
      residenceTown,
      address,
      trackingId,
      photoDataUrl,
      fields,
    },
  };
}

/**
 * Retrieve Prembly organisation wallet balance & operational status.
 * Cached in Upstash Redis for 90s unless `forceRefresh` is requested.
 */
export async function getPremblyWalletStatus(opts?: {
  forceRefresh?: boolean;
}): Promise<PremblyWalletStatus> {
  const mode = getPremblyMode();
  const checkedAt = new Date().toISOString();

  if (mode === "UNCONFIGURED") {
    return {
      configured: false,
      mode,
      status: "DISABLED",
      organisationName: null,
      balanceNgn: null,
      currency: "NGN",
      isActive: false,
      isLocked: false,
      latencyMs: null,
      error: "PREMBLY_API_KEY not configured",
      checkedAt,
    };
  }

  const redis = getRedis();
  if (!opts?.forceRefresh && redis) {
    try {
      const cached = await redis.get<PremblyWalletStatus>(WALLET_CACHE_KEY);
      if (cached && cached.mode === mode) return cached;
    } catch {
      /* ignore cache read failure */
    }
  }

  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);

  try {
    const res = await fetch(`${PREMBLY_BASE_URL}/api/v1/wallet/`, {
      method: "GET",
      headers: {
        "X-API-Key": getPremblyApiKey(),
        Accept: "application/json",
      },
      cache: "no-store",
      signal: ctrl.signal,
    });
    const latencyMs = Date.now() - t0;
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok || body.status === false) {
      const result: PremblyWalletStatus = {
        configured: true,
        mode,
        status: "DEGRADED",
        organisationName: null,
        balanceNgn: null,
        currency: "NGN",
        isActive: false,
        isLocked: false,
        latencyMs,
        error: sanitizePremblyError(
          body.message ?? body.detail ?? `Prembly HTTP ${res.status}`
        ),
        checkedAt,
      };
      return result;
    }

    const data = (
      body.data && typeof body.data === "object" ? body.data : {}
    ) as Record<string, unknown>;
    const rawBal = Number(data.balance);
    const balanceNgn = Number.isFinite(rawBal) ? Math.round(rawBal * 100) / 100 : null;
    const isActive = data.is_active !== false;
    const isLocked = data.is_locked === true;

    const result: PremblyWalletStatus = {
      configured: true,
      mode,
      status: isActive && !isLocked ? "HEALTHY" : "DEGRADED",
      organisationName: cleanStr(data.organisation_name) ?? "Prembly",
      balanceNgn,
      currency: cleanStr(data.currency) ?? "NGN",
      isActive,
      isLocked,
      latencyMs,
      error: isLocked ? "Prembly wallet is locked" : null,
      checkedAt,
    };

    if (redis) {
      await redis
        .set(WALLET_CACHE_KEY, result, { ex: WALLET_CACHE_TTL_SEC })
        .catch(() => {});
    }
    return result;
  } catch (err) {
    return {
      configured: true,
      mode,
      status: "DEGRADED",
      organisationName: null,
      balanceNgn: null,
      currency: "NGN",
      isActive: false,
      isLocked: false,
      latencyMs: Date.now() - t0,
      error: sanitizePremblyError(
        err instanceof Error ? err.message : "Prembly wallet probe failed"
      ),
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Execute a verified Prembly Nigeria identity check against the exact endpoint schema. */
export async function executePremblyVerification(opts: {
  serviceCode: IdentityServiceCode;
  identifier: string;
  companyType?: CacCompanyType;
  metadata?: Record<string, string>;
}): Promise<IdentityVerificationResult> {
  const metaDef = DEFAULT_IDENTITY_CATALOG.find((c) => c.code === opts.serviceCode)!;
  const key = getPremblyApiKey();
  const mode = getPremblyMode();
  const sandboxMode = mode === "SANDBOX";
  const t0 = Date.now();

  if (!key) {
    return {
      serviceCode: opts.serviceCode,
      serviceName: metaDef.name,
      sandboxMode: false,
      verified: false,
      responseCode: "02",
      message: "Identity verification service is not configured yet",
      reference: null,
      verificationId: null,
      wasCharged: false,
      costNgn: null,
      currency: "NGN",
      latencyMs: 0,
      subjectName: null,
      record: { fields: [] },
    };
  }

  let payload: Record<string, unknown>;
  switch (opts.serviceCode) {
    case "NIN_VERIFY":
      payload = { number_nin: opts.identifier };
      break;
    case "CAC_CHECK":
      payload = {
        rc_number: opts.identifier,
        company_type: opts.companyType || "RC",
      };
      break;
    case "VEHICLE_PLATE":
      payload = { vehicle_number: opts.identifier };
      break;
    case "NIN_PHONE":
    case "BVN_VERIFY":
    case "NIN_TIN":
    default:
      payload = { number: opts.identifier };
      break;
  }

  if (opts.metadata && Object.keys(opts.metadata).length > 0) {
    payload.metadata = opts.metadata;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${PREMBLY_BASE_URL}${metaDef.endpoint}`, {
      method: "POST",
      headers: {
        "X-API-Key": key,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: ctrl.signal,
    });

    const latencyMs = Date.now() - t0;
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    const responseCode = String(body.response_code ?? (res.ok ? "00" : "02")).trim();
    const verification = (
      body.verification && typeof body.verification === "object"
        ? body.verification
        : {}
    ) as Record<string, unknown>;
    const billing = (
      body.billing_info && typeof body.billing_info === "object"
        ? body.billing_info
        : {}
    ) as Record<string, unknown>;

    const wasCharged = billing.was_charged === true;
    const rawAmount = Number(billing.amount);
    const costNgn = sandboxMode
      ? 0
      : wasCharged && Number.isFinite(rawAmount) && rawAmount >= 0
        ? Math.round(rawAmount * 100) / 100
        : null;
    const currency = cleanStr(billing.currency) ?? "NGN";
    const reference = cleanStr(verification.reference) ?? null;
    const verificationId = cleanStr(verification.verification_id) ?? null;

    const verified =
      res.ok &&
      body.status === true &&
      responseCode === "00" &&
      body.data != null;

    if (!verified) {
      let friendly = sanitizePremblyError(
        body.message ?? body.detail ?? "Verification could not be completed"
      );
      if (responseCode === "01") {
        friendly =
          "Record not found in official registry. Double-check the number you entered.";
      } else if (responseCode === "02") {
        friendly =
          "Upstream verification registry is temporarily unavailable. Your wallet was refunded.";
      } else if (responseCode === "03" || responseCode === "04" || res.status === 402) {
        friendly =
          "Verification service is temporarily unavailable. Please try again shortly.";
      } else if (responseCode === "07") {
        friendly = "This BVN is flagged or watchlisted by the registry.";
      }

      return {
        serviceCode: opts.serviceCode,
        serviceName: metaDef.name,
        sandboxMode,
        verified: false,
        responseCode,
        message: friendly,
        reference,
        verificationId,
        wasCharged,
        costNgn,
        currency,
        latencyMs,
        subjectName: null,
        record: { fields: [] },
      };
    }

    const normalized = normalizeRecord(opts.serviceCode, body.data);

    return {
      serviceCode: opts.serviceCode,
      serviceName: metaDef.name,
      sandboxMode,
      verified: true,
      responseCode,
      message: sandboxMode
        ? "Verified (Sandbox Test Data)"
        : "Record verified successfully",
      reference,
      verificationId,
      wasCharged,
      costNgn,
      currency,
      latencyMs,
      subjectName: normalized.subjectName,
      record: normalized.record,
    };
  } catch (err) {
    return {
      serviceCode: opts.serviceCode,
      serviceName: metaDef.name,
      sandboxMode,
      verified: false,
      responseCode: "02",
      message:
        err instanceof Error && err.name === "AbortError"
          ? "Verification registry timed out — wallet refunded."
          : "Network error contacting verification registry — wallet refunded.",
      reference: null,
      verificationId: null,
      wasCharged: false,
      costNgn: null,
      currency: "NGN",
      latencyMs: Date.now() - t0,
      subjectName: null,
      record: { fields: [] },
    };
  } finally {
    clearTimeout(timer);
  }
}
