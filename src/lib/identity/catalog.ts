import { readSettingJson } from "@/lib/settings";

export type IdentityServiceCode =
  | "NIN_VERIFY"
  | "NIN_PHONE"
  | "BVN_VERIFY"
  | "NIN_TIN"
  | "CAC_CHECK"
  | "VEHICLE_PLATE";

export type IdentityCategory = "INDIVIDUAL" | "TAX" | "BUSINESS" | "VEHICLE";

export type IdentityServiceConfig = {
  code: IdentityServiceCode;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  category: IdentityCategory;
  endpoint: string;
  inputLabel: string;
  inputPlaceholder: string;
  inputHint: string;
  supportsPremiumSlip: boolean;
  requiresCompanyType?: boolean;
  retailPrice: number;
  resellerPrice: number;
  isActive: boolean;
};

export type IdentityCatalogOverride = Partial<
  Record<
    IdentityServiceCode,
    {
      retailPrice?: number;
      resellerPrice?: number;
      isActive?: boolean;
    }
  >
>;

export const IDENTITY_SETTING_KEY = "identity.catalog";
export const CAC_COMPANY_TYPES = ["RC", "BN", "IT", "LP", "LLP"] as const;
export type CacCompanyType = (typeof CAC_COMPANY_TYPES)[number];

export const DEFAULT_IDENTITY_CATALOG: readonly IdentityServiceConfig[] = [
  {
    code: "NIN_VERIFY",
    name: "NIN Verification & Slip",
    shortName: "NIN Slip",
    tagline: "Verify 11-digit NIN & print Standard or Premium slip",
    description:
      "Validate a Nigerian National Identification Number against NIMC and generate a clean Standard or Premium digital verification slip (PDF & PNG).",
    category: "INDIVIDUAL",
    endpoint: "/api/v1/verification/api/nin/",
    inputLabel: "11-digit NIN",
    inputPlaceholder: "12345678901",
    inputHint: "Enter the 11-digit National Identification Number.",
    supportsPremiumSlip: true,
    retailPrice: 400,
    resellerPrice: 350,
    isActive: true,
  },
  {
    code: "NIN_PHONE",
    name: "NIN Retrieval by Phone",
    shortName: "NIN via Phone",
    tagline: "Retrieve lost NIN & slip using linked phone number",
    description:
      "Retrieve your NIMC-registered National Identification Number and full biodata slip using the 11-digit Nigerian phone number linked to your NIN.",
    category: "INDIVIDUAL",
    endpoint: "/api/v1/verification/api/phone/",
    inputLabel: "NIMC-linked phone number",
    inputPlaceholder: "08031234567",
    inputHint: "Use the 11-digit phone number registered during NIMC enrolment.",
    supportsPremiumSlip: true,
    retailPrice: 450,
    resellerPrice: 400,
    isActive: true,
  },
  {
    code: "BVN_VERIFY",
    name: "BVN Verification & Slip",
    shortName: "BVN Slip",
    tagline: "Verify 11-digit BVN & download full verification slip",
    description:
      "Verify a Nigerian Bank Verification Number against banking registry records and export a clean PDF or PNG verification slip.",
    category: "INDIVIDUAL",
    endpoint: "/api/v1/verification/api/bvn/",
    inputLabel: "11-digit BVN",
    inputPlaceholder: "22123456789",
    inputHint: "Enter the 11-digit Bank Verification Number.",
    supportsPremiumSlip: false,
    retailPrice: 400,
    resellerPrice: 350,
    isActive: true,
  },
  {
    code: "NIN_TIN",
    name: "TIN Retrieval via NIN",
    shortName: "TIN Lookup",
    tagline: "Pull FIRS Tax Identification Number linked to a NIN",
    description:
      "Retrieve an individual's official Nigerian Tax Identification Number (TIN) together with verified NIN identity details.",
    category: "TAX",
    endpoint: "/api/v1/verification/api/nin_tin/",
    inputLabel: "11-digit NIN",
    inputPlaceholder: "12345678901",
    inputHint: "Enter the 11-digit NIN to retrieve the linked FIRS/JTB TIN.",
    supportsPremiumSlip: false,
    retailPrice: 450,
    resellerPrice: 400,
    isActive: true,
  },
  {
    code: "CAC_CHECK",
    name: "CAC Business Verification",
    shortName: "CAC Check",
    tagline: "Verify RC/BN status, address & registered directors",
    description:
      "Verify a Nigerian company or business name directly with the Corporate Affairs Commission (CAC) including active status and listed officers.",
    category: "BUSINESS",
    endpoint: "/api/v1/verification/api/cac_advance/",
    inputLabel: "RC / BN Registration Number",
    inputPlaceholder: "7339654",
    inputHint: "Enter the digits only (e.g. 7339654) and choose RC, BN, IT, LP or LLP.",
    supportsPremiumSlip: false,
    requiresCompanyType: true,
    retailPrice: 700,
    resellerPrice: 600,
    isActive: true,
  },
  {
    code: "VEHICLE_PLATE",
    name: "FRSC Plate Number Check",
    shortName: "Plate Check",
    tagline: "Validate Nigerian vehicle registration & plate info",
    description:
      "Check a Nigerian vehicle license plate number against official transport records to confirm vehicle name and color.",
    category: "VEHICLE",
    endpoint: "/api/v1/verification/api/vehicle/",
    inputLabel: "Vehicle plate number",
    inputPlaceholder: "KSF123AB",
    inputHint: "Enter the Nigerian plate number without spaces (e.g. KSF123AB).",
    supportsPremiumSlip: false,
    retailPrice: 400,
    resellerPrice: 350,
    isActive: true,
  },
];

const CODE_SET = new Set<string>(DEFAULT_IDENTITY_CATALOG.map((c) => c.code));

export function isIdentityServiceCode(value: string): value is IdentityServiceCode {
  return CODE_SET.has(value);
}

/** Merge default Prembly catalog with Admin DB overrides stored in Setting["identity.catalog"]. */
export async function getIdentityCatalog(): Promise<IdentityServiceConfig[]> {
  return mergeIdentityCatalog(
    await readSettingJson<IdentityCatalogOverride>(IDENTITY_SETTING_KEY, {})
  );
}

export function mergeIdentityCatalog(
  overrides: IdentityCatalogOverride
): IdentityServiceConfig[] {
  return DEFAULT_IDENTITY_CATALOG.map((item) => {
    const patch = overrides?.[item.code];
    if (!patch || typeof patch !== "object") return { ...item };

    const retail =
      typeof patch.retailPrice === "number" &&
      Number.isFinite(patch.retailPrice) &&
      patch.retailPrice >= 50 &&
      patch.retailPrice <= 100_000
        ? Math.round(patch.retailPrice * 100) / 100
        : item.retailPrice;

    const rawReseller =
      typeof patch.resellerPrice === "number" &&
      Number.isFinite(patch.resellerPrice) &&
      patch.resellerPrice >= 50 &&
      patch.resellerPrice <= 100_000
        ? Math.round(patch.resellerPrice * 100) / 100
        : item.resellerPrice;

    const reseller = Math.min(rawReseller, retail);
    const isActive =
      typeof patch.isActive === "boolean" ? patch.isActive : item.isActive;

    return {
      ...item,
      retailPrice: retail,
      resellerPrice: reseller,
      isActive,
    };
  });
}

export async function getIdentityService(
  code: string
): Promise<IdentityServiceConfig | null> {
  const normalized = code.trim().toUpperCase();
  if (!isIdentityServiceCode(normalized)) return null;
  const catalog = await getIdentityCatalog();
  return catalog.find((item) => item.code === normalized) ?? null;
}

export function validateIdentityInput(
  code: IdentityServiceCode,
  rawIdentifier: string,
  rawCompanyType?: string
):
  | {
      ok: true;
      identifier: string;
      companyType?: CacCompanyType;
      masked: string;
    }
  | { ok: false; error: string } {
  const trimmed = String(rawIdentifier || "").trim();

  if (code === "NIN_VERIFY" || code === "NIN_TIN") {
    const digits = trimmed.replace(/\D/g, "");
    if (!/^\d{11}$/.test(digits)) {
      return { ok: false, error: "NIN must be exactly 11 digits" };
    }
    return {
      ok: true,
      identifier: digits,
      masked: `${digits.slice(0, 3)}••••${digits.slice(-4)}`,
    };
  }

  if (code === "BVN_VERIFY") {
    const digits = trimmed.replace(/\D/g, "");
    if (!/^\d{11}$/.test(digits)) {
      return { ok: false, error: "BVN must be exactly 11 digits" };
    }
    return {
      ok: true,
      identifier: digits,
      masked: `${digits.slice(0, 3)}••••${digits.slice(-4)}`,
    };
  }

  if (code === "NIN_PHONE") {
    let digits = trimmed.replace(/\D/g, "");
    if (digits.startsWith("234") && digits.length === 13) {
      digits = `0${digits.slice(3)}`;
    }
    if (!/^0[789][01]\d{8}$/.test(digits)) {
      return {
        ok: false,
        error: "Enter a valid 11-digit Nigerian phone number (e.g. 08031234567)",
      };
    }
    return {
      ok: true,
      identifier: digits,
      masked: `${digits.slice(0, 4)}•••${digits.slice(-4)}`,
    };
  }

  if (code === "CAC_CHECK") {
    const companyTypeRaw = String(rawCompanyType || "RC").trim().toUpperCase();
    const companyType: CacCompanyType = (CAC_COMPANY_TYPES as readonly string[]).includes(
      companyTypeRaw
    )
      ? (companyTypeRaw as CacCompanyType)
      : "RC";
    const rcDigits = trimmed
      .toUpperCase()
      .replace(/^(RC|BN|IT|LP|LLP)[\s-]*/i, "")
      .replace(/[^A-Z0-9]/g, "");
    if (rcDigits.length < 3 || rcDigits.length > 16) {
      return {
        ok: false,
        error: "Enter a valid CAC registration number (e.g. 7339654)",
      };
    }
    return {
      ok: true,
      identifier: rcDigits,
      companyType,
      masked: `${companyType}-${rcDigits}`,
    };
  }

  // VEHICLE_PLATE
  const plate = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (plate.length < 5 || plate.length > 12) {
    return {
      ok: false,
      error: "Enter a valid Nigerian vehicle plate number (e.g. KSF123AB)",
    };
  }
  return {
    ok: true,
    identifier: plate,
    masked: plate,
  };
}
