import { publicCatalogJson } from "@/lib/http-cache";
import { getCompanyNumber } from "@/lib/support";

export const dynamic = "force-dynamic";

/** What the public footer says about the company. Most pages with that footer are static. */
export async function GET() {
  return publicCatalogJson({ rcNumber: await getCompanyNumber() });
}
