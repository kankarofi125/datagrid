import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

function realtimeConnectOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_REALTIME_WS_URL?.trim();
  if (!raw) return [];
  try {
    const parsed = new URL(raw);
    const origins = new Set<string>([parsed.origin]);
    if (parsed.protocol === "wss:") {
      origins.add(`https://${parsed.host}`);
    } else if (parsed.protocol === "ws:" && !isProd) {
      origins.add(`http://${parsed.host}`);
    }
    return [...origins];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const scriptSrc = [
      "'self'",
      "'unsafe-inline'",
      ...(isProd ? [] : ["'unsafe-eval'"]),
      "https://accounts.google.com",
      "https://apis.google.com",
    ].join(" ");

    const rootDomain = (
      process.env.NEXT_PUBLIC_ROOT_DOMAIN || "datagrid-ng.com"
    )
      .trim()
      .toLowerCase();

    const connectSrc = [
      "'self'",
      `https://api.${rootDomain}`,
      `https://app.${rootDomain}`,
      `https://auth.${rootDomain}`,
      `https://www.${rootDomain}`,
      `https://${rootDomain}`,
      "https://accounts.google.com",
      "https://apis.google.com",
      ...realtimeConnectOrigins(),
      ...(isProd ? [] : ["ws:", "http://localhost:*", "http://*.localhost:*"]),
    ].join(" ");

    const securityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        // identity-credentials-get: Google One Tap / FedCM
        value:
          'camera=(), microphone=(), geolocation=(), identity-credentials-get=(self "https://accounts.google.com")',
      },
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          `script-src ${scriptSrc}`,
          "style-src 'self' 'unsafe-inline' https://accounts.google.com",
          "img-src 'self' data: blob: https://*.googleusercontent.com",
          "font-src 'self' data:",
          `connect-src ${connectSrc}`,
          "frame-src 'self' https://accounts.google.com https://apis.google.com",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          `form-action 'self' https://auth.${rootDomain}`,
          "object-src 'none'",
        ].join("; "),
      },
      ...(isProd
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains; preload",
            },
          ]
        : []),
    ];

    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Files in public/ are checked with the server on every use, which left
        // the sign-in animation without its logo for as long as that took.
        source: "/brand/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
};

export default nextConfig;
