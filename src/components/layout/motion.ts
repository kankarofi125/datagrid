import type { CSSProperties } from "react";

/**
 * Place in an entrance sequence, for `.rise`, `.pop` and `.grow-*`. Capped so a
 * whole page is in within about 0.6s. It is inherited, so anything that appears
 * later inside a delayed block should set its own.
 */
export const step = (index: number) => ({ "--i": Math.min(index, 6) }) as CSSProperties;
