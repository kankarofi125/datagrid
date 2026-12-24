import type { ConfirmRequest } from "@/components/admin/tables";

/** Confirmation wording shared by the customer list and the customer panel. */

type Person = { name: string | null; phone: string; role: string; isActive: boolean };
type Copy = Omit<ConfirmRequest, "onConfirm">;

const who = (p: Person) => (p.name ? `${p.name} (${p.phone})` : p.phone);

export function roleCopy(p: Person): Copy {
  return p.role === "AGENT"
    ? {
        title: "Demote to customer?",
        message: `${who(p)} stops being an agent and pays retail prices on new orders.`,
        confirmLabel: "Demote",
        tone: "danger",
      }
    : {
        title: "Make agent?",
        message: `${who(p)} becomes an agent and gets reseller prices on new orders.`,
        confirmLabel: "Make agent",
      };
}

export function activeCopy(p: Person): Copy {
  return p.isActive
    ? {
        title: "Suspend account?",
        message: `${who(p)} is blocked from using the account until you reactivate it. The wallet balance is kept.`,
        confirmLabel: "Suspend",
        tone: "danger",
      }
    : {
        title: "Reactivate account?",
        message: `${who(p)} can use the account again.`,
        confirmLabel: "Reactivate",
      };
}

export function kycCopy(p: Person): Copy {
  return {
    title: "Approve KYC T1?",
    message: `${who(p)} is marked as KYC approved at tier T1.`,
    confirmLabel: "Approve KYC",
  };
}
