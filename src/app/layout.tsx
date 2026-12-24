import type { Metadata, Viewport } from "next";
import { Poppins, Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import { CookieNotice } from "@/components/legal/CookieNotice";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { RegisterSW } from "@/components/pwa/RegisterSW";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { ApiFetchBridge } from "@/components/providers/ApiFetchBridge";
import { NavigationHistoryTracker } from "@/components/providers/NavigationHistoryTracker";
import { BlockingLoaderProvider } from "@/components/ui/BlockingLoader";
import { HapticFeedback } from "@/components/ui/HapticFeedback";
import { ThemeWatcher } from "@/components/theme/ThemeControls";
import { BROWSER_BAR } from "@/lib/brand-colors";
import {
  absoluteUrl,
  LOGO_PATH,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_ORIGIN,
  SOCIAL_IMAGE_PATH,
} from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin", "latin-ext"],
  variable: "--font-poppins",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  // Poppins has no ₦: the generated Arial fallback would win the glyph over Jakarta.
  adjustFontFallback: false,
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-jakarta",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-plex",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const PAGE_TITLE = `${SITE_NAME} — Buy data, airtime & pay bills`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: PAGE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_ORIGIN }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "financial technology",
  keywords: [
    "buy data Nigeria",
    "buy airtime online Nigeria",
    "cheap data plans Nigeria",
    "MTN data",
    "Airtel data",
    "Glo data",
    "9mobile data",
    "electricity token Nigeria",
    "DStv payment",
    "GOtv payment",
    "WAEC result checker",
    "VTU Nigeria",
  ],
  referrer: "origin-when-cross-origin",
  formatDetection: {
    telephone: false,
    address: false,
    email: false,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: PAGE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_ORIGIN,
    siteName: SITE_NAME,
    locale: "en_NG",
    type: "website",
    images: [
      {
        url: SOCIAL_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — digital essentials for Nigeria`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SOCIAL_IMAGE_PATH],
  },
  manifest: "/manifest.webmanifest",
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION
      ? { google: process.env.GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(process.env.BING_SITE_VERIFICATION
      ? {
          other: {
            "msvalidate.01": process.env.BING_SITE_VERIFICATION,
          },
        }
      : {}),
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
  other: {
    "geo.region": "NG",
    "geo.placename": "Nigeria",
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  /* Without JavaScript only; lib/theme puts its own ahead of this one. */
  themeColor: BROWSER_BAR.page.light,
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        url: SITE_ORIGIN,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(LOGO_PATH),
          width: 512,
          height: 512,
        },
        description: SITE_DESCRIPTION,
        areaServed: {
          "@type": "Country",
          name: "Nigeria",
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        name: SITE_NAME,
        url: SITE_ORIGIN,
        description: SITE_DESCRIPTION,
        inLanguage: "en-NG",
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_ORIGIN}/#webapp`,
        name: SITE_NAME,
        url: SITE_ORIGIN,
        description: SITE_DESCRIPTION,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript and a modern web browser",
        inLanguage: "en-NG",
        areaServed: {
          "@type": "Country",
          name: "Nigeria",
        },
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "NGN",
          description: `No fee to create an account with ${SITE_NAME}`,
        },
        featureList: [
          "Mobile data purchases",
          "Airtime purchases",
          "Electricity token payments",
          "Cable television payments",
          "Digital receipts",
        ],
      },
    ],
  };

  return (
    <html
      lang="en-NG"
      data-scroll-behavior="smooth"
      className={`${poppins.variable} ${jakarta.variable} ${plex.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col bg-canvas text-ink">
        <ApiFetchBridge />
        <NavigationHistoryTracker />
        <ThemeWatcher />
        <BlockingLoaderProvider>
          <HapticFeedback />
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
            }}
          />
          {children}
          <ScrollReveal />
          <RegisterSW />
          <InstallPrompt />
          <CookieNotice />
        </BlockingLoaderProvider>
      </body>
    </html>
  );
}
