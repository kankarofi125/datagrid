import type { Metadata, Viewport } from "next";
import { GoogleOneTapHost } from "@/components/auth/GoogleOneTapHost";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

/** The header art runs under the status bar; the page shortens when the keyboard opens. */
export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {/* Soft Google One Tap on login + signup (top-right GIS prompt) */}
      <GoogleOneTapHost context="signin" />
      {children}
    </>
  );
}
