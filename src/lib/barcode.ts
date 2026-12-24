/** Real Code 128 barcodes: a scanner reads the text back, so a receipt's bars are its reference. */

/** Bars and spaces of the symbols 0 to 105, six widths each, a bar first. */
const SYMBOLS = (
  "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221" +
  "223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321" +
  "112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131" +
  "311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114" +
  "122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141" +
  "214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232"
).match(/.{6}/g)!;
const STOP = "2331112";

const CODE_C = 99;
const CODE_B = 100;
const START_B = 104;

/**
 * Measured in modules, the width of the thinnest bar. A scanner needs 10 empty modules on
 * each side and dark bars on a light ground: the tile around the bars gives both.
 */
export type Barcode = {
  width: number;
  bars: { x: number; width: number }[];
};

/** Null for text a barcode cannot carry, or that would be too wide to scan off a phone. */
export function barcode(text: string): Barcode | null {
  if (!/^[\x20-\x7e]{1,32}$/.test(text)) return null;

  const codes = [START_B];
  // Six digits or more are shorter two by two (set C), also with the switch there and back.
  for (const part of text.split(/((?:\d\d){3,})/)) {
    if (/^(?:\d\d){3,}$/.test(part)) {
      codes.push(CODE_C, ...part.match(/../g)!.map(Number), CODE_B);
    } else {
      codes.push(...Array.from(part, (c) => c.charCodeAt(0) - 32));
    }
  }
  if (codes.at(-1) === CODE_B) codes.pop();
  codes.push(codes.reduce((sum, code, i) => sum + code * Math.max(i, 1), 0) % 103);

  const bars: Barcode["bars"] = [];
  let x = 0;
  Array.from(codes.map((code) => SYMBOLS[code]).join("") + STOP, Number).forEach((width, i) => {
    if (i % 2 === 0) bars.push({ x, width });
    x += width;
  });
  return { width: x, bars };
}

/** The bars as one SVG path, for a viewBox of `code.width` by `height`. */
export function barcodePath(code: Barcode, height: number): string {
  return code.bars.map((bar) => `M${bar.x} 0h${bar.width}v${height}h-${bar.width}z`).join("");
}
