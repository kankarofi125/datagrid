"use client";

import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

export function WhatsAppFab({
  orderRef,
  hideOnMobile = false,
}: {
  orderRef?: string;
  hideOnMobile?: boolean;
}) {
  const phone = process.env.NEXT_PUBLIC_WHATSAPP || "2348000000000";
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
