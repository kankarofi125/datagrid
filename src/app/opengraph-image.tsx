import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND, MARK } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";

export const alt = `${SITE_NAME}: buy data, airtime and pay everyday bills in Nigeria`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

/** Static cuts of Archivo (OFL): the renderer cannot read the web build's variable woff2. */
async function loadFonts() {
  const dir = join(process.cwd(), "src/components/marketing/og");
  try {
    const [wide, text] = await Promise.all([
      readFile(join(dir, "Archivo-Wide.ttf")),
      readFile(join(dir, "Archivo-Text.ttf")),
    ]);
    return [
      { name: "Wide", data: wide, weight: 700 as const },
      { name: "Text", data: text, weight: 600 as const },
    ];
  } catch {
    // Fall back to the renderer's built-in face rather than failing the image.
    return undefined;
  }
}

/** The mark, as big as the picture, with the words on two of its squares. */
export default async function OpenGraphImage() {
  const tile = { display: "flex", borderRadius: 52, padding: 40 } as const;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", gap: 16, padding: 16, background: BRAND.canvas, fontFamily: "Text" }}>
        <div style={{ ...tile, flex: 1, flexDirection: "column", justifyContent: "space-between", background: BRAND.forest, color: BRAND.white }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20, fontFamily: "Wide", fontSize: 44, letterSpacing: -1.6 }}>
            <svg width={62} height={62} viewBox={`0 0 ${MARK.size} ${MARK.size}`}>
              {MARK.at.map(([x, y], i) => (
                <rect
                  key={i}
                  x={x}
                  y={y}
                  width={MARK.square}
                  height={MARK.square}
                  rx={MARK.radius}
                  fill={i === 3 ? BRAND.amber : BRAND.white}
                />
              ))}
            </svg>
            {SITE_NAME}
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Wide", fontSize: 92, lineHeight: 1, letterSpacing: -4 }}>
            <div style={{ display: "flex" }}>Data, airtime</div>
            <div style={{ display: "flex" }}>and bills from</div>
            <div style={{ display: "flex" }}>one wallet</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, width: 291 }}>
          <div style={{ ...tile, flex: 1, background: BRAND.white }} />
          <div style={{ ...tile, flex: 1, alignItems: "flex-end", background: BRAND.amber, color: BRAND.ink, fontSize: 26 }}>
            {ROOT_DOMAIN}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await loadFonts() }
  );
}
