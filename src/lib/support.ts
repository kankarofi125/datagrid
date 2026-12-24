import { toE164 } from "@/lib/phone";
import { getSettingJson } from "@/lib/settings";

/** The example number new installations start with. Nobody answers there. */
const EXAMPLE = "2348000000000";

/** A typed number as a WhatsApp link needs it: country code first, digits only. */
export function whatsAppNumber(typed: unknown): string | null {
  const text = typeof typed === "string" ? typed.trim() : "";
  const digits = toE164(text)?.slice(1) ?? text.replace(/\D/g, "");
  // Nigerian numbers that toE164 did not recognise are incomplete. Others are 8 to 15 digits long.
  const isWrong = /^(0|234(?!\d{10}$))/.test(digits) || !/^\d{8,15}$/.test(digits);
  return isWrong || digits === EXAMPLE ? null : digits;
}

/** The company registration number for the footer. "RC ————" is the empty form, not a number. */
export function companyNumber(typed: unknown): string | null {
  const text = typeof typed === "string" ? typed.trim() : "";
  if (!/\d/.test(text)) return null;
  const number = text.replace(/^RC[\s:.-]*/i, "");
  return /^\d/.test(number) ? `RC ${number}` : text;
}

/** A page must open even when its settings cannot be read. */
const saved = (key: string) => getSettingJson<unknown>(key, null).catch(() => null);

/** Null means there is no number to chat with: show the other ways to reach us. */
export async function getSupportWhatsApp(): Promise<string | null> {
  return (
    whatsAppNumber(await saved("support.whatsapp")) ??
    whatsAppNumber(process.env.NEXT_PUBLIC_WHATSAPP)
  );
}

export async function getCompanyNumber(): Promise<string | null> {
  return companyNumber(await saved("brand.cac_rc"));
}
