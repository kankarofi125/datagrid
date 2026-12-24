"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { cn } from "@/lib/cn";

const PICTURES: GlyphName[] = ["data", "airtime", "electricity", "cable", "pins", "identity", "wallet", "bank", "send"];
const INSET = 14;
/** Gap and corner of the mark, as a share of its square. */
const GAP = 24 / 140;
const CORNER = 30 / 140;

type Grid = { cols: number; size: number; top: number; cells: { x: number; y: number; picture: GlyphName | null }[] };

/** The number of columns whose squares fill the tile with the least left over. */
function fit(width: number, height: number): Pick<Grid, "cols" | "size" | "top"> & { rows: number } {
  const w = width - 2 * INSET;
  const h = height - 2 * INSET;
  let best = { cols: 5, rows: 1, size: w / 5, top: INSET, loss: Infinity };
  for (let cols = 4; cols <= 10; cols++) {
    const size = w / (cols + GAP * (cols - 1));
    if (size < 46 || size > 116) continue;
    const rows = Math.max(1, Math.floor((h + size * GAP) / (size * (1 + GAP))));
    const left = h - (rows * size * (1 + GAP) - size * GAP);
    const loss = left / size;
    if (loss < best.loss) best = { cols, rows, size, top: INSET + left / 2, loss };
  }
  return best;
}

/**
 * A wall of squares in the colours of the mark. One lights up now and then, under the
 * pointer, and with every digit typed (AuthCodeField sends `datagrid:key`). Squares
 * under an element marked `data-clear` are left out, so words have a calm place.
 */
export function AuthMosaic({ className }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<Grid | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let lastWidth = 0;
    let lastHeight = 0;
    const lay = () => {
      const box = root.getBoundingClientRect();
      // On a phone the tile folds up for the code steps: the wall stays as it was behind it.
      if (!box.width || (box.width === lastWidth && box.height <= lastHeight)) return;
      lastWidth = box.width;
      lastHeight = box.height;
      const { cols, rows, size, top } = fit(box.width, box.height);
      const pitch = size * (1 + GAP);
      const words = Array.from(root.parentElement?.querySelectorAll("[data-clear]") ?? [])
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0);
      const cells: Grid["cells"] = [];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = INSET + col * pitch;
          const y = top + row * pitch;
          const covered = words.some(
            (r) =>
              r.left - box.left < x + size + 6 &&
              r.right - box.left > x - 6 &&
              r.top - box.top < y + size + 6 &&
              r.bottom - box.top > y - 6
          );
          if (covered) continue;
          // Scattered, but the same on every visit; neighbours never carry the same picture.
          const mix = (row * 7 + col * 11 + row * col * 3) % 10;
          cells.push({ x, y, picture: mix < 4 ? PICTURES[(row * 4 + col) % PICTURES.length]! : null });
        }
      }
      setGrid({ cols, size, top, cells });
    };
    lay();
    const watch = new ResizeObserver(lay);
    watch.observe(root);
    void document.fonts?.ready.then(() => {
      lastWidth = 0;
      lay();
    });
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !grid) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = new Set<number>();
    const light = (cell: HTMLElement | undefined, ms: number) => {
      if (!cell || cell.dataset.lit !== undefined) return;
      cell.dataset.lit = "";
      const timer = window.setTimeout(() => {
        delete cell.dataset.lit;
        timers.delete(timer);
      }, ms);
      timers.add(timer);
    };
    const any = (only = "[data-cell]") => {
      const cells = root.querySelectorAll<HTMLElement>(only);
      return cells[Math.floor(Math.random() * cells.length)];
    };
    light(any("[data-cell][data-picture]"), 1e6);
    if (calm) return;
    const wander = window.setInterval(() => {
      if (!document.hidden) light(any("[data-cell][data-picture]"), 1900);
    }, 1300);
    const onKey = () => light(any(), 420);
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "mouse") light((e.target as HTMLElement).closest<HTMLElement>("[data-cell]") ?? undefined, 700);
    };
    window.addEventListener("datagrid:key", onKey);
    root.addEventListener("pointerover", onPointer);
    return () => {
      window.clearInterval(wander);
      timers.forEach((t) => window.clearTimeout(t));
      root.querySelectorAll<HTMLElement>("[data-lit]").forEach((cell) => delete cell.dataset.lit);
      window.removeEventListener("datagrid:key", onKey);
      root.removeEventListener("pointerover", onPointer);
    };
  }, [grid]);

  return (
    <div ref={rootRef} aria-hidden className={cn("absolute inset-0", className)}>
      {grid?.cells.map(({ x, y, picture }) => (
        <span
          key={`${x}:${y}`}
          data-cell
          data-picture={picture ?? undefined}
          className="mosaic-cell pop absolute grid place-items-center"
          style={
            {
              left: x,
              top: y,
              width: grid.size,
              height: grid.size,
              borderRadius: grid.size * CORNER,
              "--i": Math.min(14, (x + y) / 70),
            } as React.CSSProperties
          }
        >
          {picture && <Glyph name={picture} size={grid.size * 0.42} cut="var(--cell)" />}
        </span>
      ))}
    </div>
  );
}
