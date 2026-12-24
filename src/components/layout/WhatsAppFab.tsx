"use client";

import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

export function WhatsAppFab({
  phone,
  orderRef,
  hideOnMobile = false,
}: {
  /** From `getSupportWhatsApp`. Without one there is no button. */
  phone: string | null;
  orderRef?: string;
  hideOnMobile?: boolean;
}) {
  if (!phone) return null;
  const text = orderRef
    ? encodeURIComponent(`Hi DataGrid support — order ${orderRef}`)
    : encodeURIComponent("Hi DataGrid support");
  const href = `https://wa.me/${phone}?text=${text}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "pressable fixed bottom-[calc(var(--tabbar-h)+2rem+env(safe-area-inset-bottom,0px))] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-[#25D366] shadow-card hover:shadow-lift lg:bottom-6 lg:right-6",
        hideOnMobile && "hidden lg:flex"
      )}
      aria-label="Chat on WhatsApp"
    >
      <Icon name="whatsapp" size={24} />
    </a>
  );
}
