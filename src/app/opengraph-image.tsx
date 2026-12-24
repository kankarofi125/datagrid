import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";

export const alt = `${SITE_NAME} — buy data, airtime and pay everyday bills in Nigeria`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const SERVICES = ["Data", "Airtime", "Electricity", "Cable TV", "Exam pins"];

/** Static Poppins files (OFL). The renderer cannot read the web build's woff2. */
async function loadFonts() {
  const dir = join(process.cwd(), "src/components/marketing/og");
  try {
    const [bold, medium] = await Promise.all([
      readFile(join(dir, "Poppins-Bold.ttf")),
      readFile(join(dir, "Poppins-Medium.ttf")),
    ]);
    return [
      { name: "Poppins", data: bold, weight: 700 as const },
      { name: "Poppins", data: medium, weight: 500 as const },
    ];
  } catch {
    // Fall back to the renderer's built-in face rather than failing the image.
    return undefined;
  }
}

export default async function OpenGraphImage() {
  const [mark, fonts] = await Promise.all([
    readFile(join(process.cwd(), "public/brand/datagrid-mark.svg")),
    loadFonts(),
  ]);
  const markSrc = `data:image/svg+xml;base64,${mark.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: BRAND.canvas,
          color: BRAND.forest,
          fontFamily: "Poppins",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={markSrc} width={76} height={76} alt="" />
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
            {SITE_NAME}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 88,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -3,
            }}
          >
            <div style={{ display: "flex" }}>Daily bills, paid</div>
            <div style={{ display: "flex", color: BRAND.amber }}>without the wait.</div>
          </div>
          <div
            style={{ display: "flex", marginTop: 24, fontSize: 28, fontWeight: 500, color: BRAND.muted }}
          >
            One wallet, with a receipt for every order.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {SERVICES.map((service) => (
              <div
                key={service}
                style={{
                  display: "flex",
                  padding: "10px 20px",
                  borderRadius: 999,
                  border: `1px solid ${BRAND.line}`,
                  background: BRAND.white,
                  fontSize: 21,
                  fontWeight: 500,
                }}
              >
                {service}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700 }}>{ROOT_DOMAIN}</div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
