import {
  LegalClient,
  type LegalSection,
} from "@/components/marketing/LegalClient";
import { APP_ORIGIN, ROOT_DOMAIN } from "@/lib/domains";
import { createPublicMetadata } from "@/lib/site";

const contactEmail =
  process.env.NEXT_PUBLIC_LEGAL_EMAIL || `privacy@${ROOT_DOMAIN}`;

export const metadata = createPublicMetadata({
  title: "Delete your DataGrid account",
  description:
    "How to delete your DataGrid account and the information in it, in the app, on the website or by email.",
  path: "/delete-account",
  keywords: ["delete DataGrid account", "close DataGrid account"],
});

const sections: LegalSection[] = [
  {
    id: "how",
    title: "How to delete your account",
    paragraphs: [
      "You can do it yourself, in the DataGrid app or on the website. It takes effect at once.",
    ],
    bullets: [
      `Open the DataGrid app, or sign in at ${APP_ORIGIN.replace("https://", "")}.`,
      "Go to Profile, then Close account.",
      "Enter your PIN and tap Close my account.",
    ],
  },
  {
    id: "email",
    title: "If you cannot sign in",
    paragraphs: [
      `Write to ${contactEmail} from the email address on your account and give your registered phone number. We check that the account is yours before we delete anything.`,
    ],
  },
  {
    id: "before",
    title: "Before you start",
    paragraphs: [
      "Use the money in your wallet or send it to somebody. An account that still holds ₦50 or more, or has an order on its way, cannot be closed yet.",
    ],
  },
  {
    id: "deleted",
    title: "What is deleted",
    paragraphs: ["These are deleted when you close your account:"],
    bullets: [
      "Your name, email address, phone number, PIN and link to Google.",
      "Saved numbers, Auto-pay, notifications, support messages and saved NIN or BVN slips.",
      "Every signed-in phone and browser, and any API key.",
    ],
  },
  {
    id: "kept",
    title: "What we keep, and why",
    paragraphs: [
      "Orders, receipts, wallet movements, identity-check results with the last four digits, disputes and audit records are kept for as long as accounting, anti-fraud and other laws ask. They are not used for anything else.",
      "Your DataGrid bank account number stays registered so that money sent to it by mistake can be traced. Please do not use it any more.",
    ],
  },
];

/** The address the Play Store shows for deleting an account. */
export default function DeleteAccountPage() {
  return (
    <LegalClient
      documentLabel="Deleting your account"
      title="Delete your DataGrid account"
      summary="How to close your account, what is deleted, and what the law asks us to keep."
      effectiveDate="24 December 2026"
      contactEmail={contactEmail}
      sections={sections}
    />
  );
}
