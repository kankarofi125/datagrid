import type { MetadataRoute } from "next";
import { MARKETING_ORIGIN } from "@/lib/domains";

/**
 * Public marketing robots policy for www.datagrid-ng.com.
 *
 * Security hygiene: never list internal, admin, auth, or API paths in Disallow
 * (doing so acts as a reconnaissance map for scanners). Non-marketing subdomains
 * (admin., auth., api., app.) serve their own strict `Disallow: /` and
 * `X-Robots-Tag: noindex, nofollow` headers directly at the proxy layer.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: `${MARKETING_ORIGIN}/sitemap.xml`,
    host: MARKETING_ORIGIN,
  };
}
