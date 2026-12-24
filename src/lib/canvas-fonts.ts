/**
 * Canvas cannot resolve CSS variables, so read the font families the app has
 * actually loaded and make sure they are ready before drawing.
 */
export type CanvasFonts = {
  /** Headings and body. */
  sans: string;
  /** Amounts, dates and references (has the naira glyph). */
  num: string;
  /** Tokens and PINs. */
  code: string;
};

const FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function familyOfClass(className: string): string {
  const probe = document.createElement("span");
  probe.className = className;
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family || FALLBACK;
}

export async function loadCanvasFonts(): Promise<CanvasFonts> {
  const fonts: CanvasFonts = {
    sans: getComputedStyle(document.body).fontFamily || FALLBACK,
    num: familyOfClass("num"),
    code: familyOfClass("font-code"),
  };
  await Promise.all(
    [fonts.sans, fonts.num, fonts.code]
      .flatMap((family) => [500, 600, 700].map((w) => `${w} 24px ${family}`))
      .map((font) => document.fonts.load(font, "₦0Aa").catch(() => []))
  );
  return fonts;
}
