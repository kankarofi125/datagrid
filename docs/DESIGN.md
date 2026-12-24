# DataGrid design

The logo is four rounded squares: three forest, one lit. The whole interface is built from
that. Tokens and recipes are in `src/app/globals.css`; this file says how to use them.
Look at the dashboard (`components/dashboard`) and sign-in (`components/auth`) first: they
are the reference.

## 1. The rules

1. **Everything sits on flat tiles.** White tiles (`.surface`) on the sage canvas, one narrow
   gutter between them (`.bento`, `gap-gutter`, `space-y-gutter`: 8px on phones, 12px from
   `lg`). No borders, no shadows, no gradients, no blur on tiles. Only what floats above the
   page (menus, sheets, the dock) has a shadow (`.float-card`).
2. **Amber is the lit square: the one next thing to press.** `Button variant="primary"`, or one
   `.amber-card`. One per screen, two at most when they are far apart. Dark words on it, always
   (`text-on-brand`), never white. Amber is never used for warnings, badges or decoration.
3. **Forest means chosen, and "the big thing".** The selected plan, tab, chip or network turns
   forest; the balance and other headline tiles are `.forest-card`.
4. **Links are green** (`text-brand`), because amber words cannot be read on white.
5. **Waiting is blue** (`info`), so it is never mistaken for "press this". Trouble is burnt
   orange (`warning`), failure red (`danger`), done green (`success`).
6. **Never a tile inside a tile of the same colour.** Inside a white tile use `bg-well`
   (fields, options, quiet boxes), or a plain divider (`border-line`).
7. **Big, short, wide words.** Titles and amounts use `.display`. Everything else is calm.

## 2. Colours

Use the names, never raw hex. Both themes are handled for you.

| Name | For |
| --- | --- |
| `canvas`, `card`, `well`, `well-2` | page, tile, quiet area in a tile, its hover |
| `sage` / `.moss-panel` | a calm coloured tile: tips, invitations |
| `ink`, `ink/72`, `ink/65` | words, second level, third level. Not lighter than `/65` for text |
| `line`, `line-strong` | dividers, field borders |
| `bg-brand text-on-brand`, `bg-brand-soft` | the action; a light amber wash behind an icon |
| `text-brand`, `text-brand-hover` | links |
| `bg-forest`, `forest-2`, `forest-3` | forest areas; `text-forest` is for words and flips in dark |
| `text-moss` | quiet labels |
| `success`, `warning`, `danger`, `info` + `-soft` | status words and their backgrounds |
| `mtn`, `airtel`, `glo`, `ninemobile` | networks only |
| `chart-1` to `chart-5` | charts; "now" or "today" may be `brand` |

`.forest-card`, `.on-forest`, `.amber-card` and a chosen `.option-card` / `.chip` **change the
colours of everything inside them**. Inside, keep writing `text-ink`, `text-ink/65`, `bg-well`,
`border-line`, `text-success`: they come out right. Do not write `text-white/70` variants.

`dark:` classes should almost never be needed. Never use `bg-white`, `text-black`.

## 3. Shapes and spacing

- Radii: tile 24 (`rounded-card`), option 18, control 14 (`rounded-control`), small button 11,
  tiny squares 3 to 5. **Nothing is a pill or a circle.** Avatars, dots, badges, counters,
  switches: all rounded squares.
- Tile padding: `p-4` or `p-5` on phones, `p-5` to `p-7` on desktop.
- Page padding comes from `PageShell` (12px on phones, the gutter on desktop). Do not add more.
- Desktop pages are bento layouts that use the full width: usually `bento xl:grid-cols-12`.
  Vary tile sizes; do not build a column of equal cards.
- Touch targets are at least 44px.

## 4. Type

One family, Archivo, with a width axis.

- `.display`: the wide cut, weight 700, tight. Balance 44 to 64px, page and tile headlines 22 to
  44px. Two sizes per screen is enough.
- Tile titles: `text-[17px] font-bold tracking-[-0.02em]`. Body `text-sm` or `text-[15px]`.
  Notes `text-[13px]` / `text-xs`. Nothing under 11px.
- `.num` on every amount, number, date and reference (tabular figures).
- `.font-code` only for tokens, API keys and code.
- Sentence case everywhere. No uppercase labels, no letter-spaced eyebrows, no numbering
  like "01 / 02", no decorative dots.

## 5. Parts

| Part | Use |
| --- | --- |
| `Glyph` | pictures for places and services: a solid shape with one lit piece. `cut` is the colour behind it (`cut="var(--well)"` inside an `.icon-tile`) |
| `Icon` | small working signs: close, copy, chevron, search |
| `Button`, `ButtonLink` | `primary` amber, `secondary` forest, `soft` quiet, `ghost` outlined, `danger`; on forest `inverse`, `inverse-ghost`. `arrow` for the lead action on public pages |
| `Squares` | the mark as a working part: `busy` (light goes round), `lit={0..4}` (order progress: paid, sent, network, delivered) |
| `Spinner` | the same, small, in buttons |
| `NetworkSquares` | choosing a network, everywhere a network is chosen |
| `BalanceTile` | the balance, on Home and Wallet |
| `ServiceTile`, `CardTitle`, `TxTile` | `components/dashboard/shared.tsx` |
| `.option-card` | plans, packages, amounts |
| `.segmented`, `.chip` | two to four views; filters |
| `.list-row`, `.data-table` | lists and tables |
| `StatusBadge` | every status |
| `Sheet` | everything that opens over the page |
| `Input`, `Select`, `PhoneInput` | fields; labels above |
| `.grid-mark` | four faint squares in the corner of a big forest tile |
| `SERVICES`, `MORE`, … in `components/layout/places.ts` | names, links and pictures of places. Never retype them |

### The receipt

One solid ticket, the same on the page (`ReceiptCard`), as a picture (`receipt-export.ts`), as a
PDF (`pdf-builder.ts`) and on paper (`receipt.ts`). Change one, change all four.

- Bands without gaps: the top in the colour of what happened (forest only when it is done), an
  amber band for a token or PIN, the facts in two columns, and the stub.
- Every fact once. `receiptCells` decides what stands where.
- The stub is torn along the squares of the mark (`.tear`). Its bars are a real Code 128 barcode
  of the reference (`lib/barcode.ts`), as wide as the text. It stays light in dark mode, and the
  bars are never rounded, coloured or made decorative: a scanner has to read them.

## 6. The shell

- Phones: `Dock` (three forest squares and the lit "Buy"), a top bar with the title on sub-pages,
  the rest of the menu behind the customer's square.
- Desktop: `AppRail` and `DesktopTopBar`.
- **The bar already shows the page's title** (`components/layout/page-title.ts`). A page starts
  with content and has an `sr-only` h1. It does not repeat the title or explain itself.
- A checkout's own pay bar has `data-paybar`: it sits at the very bottom and the dock steps aside.

## 7. Movement

Things land; they do not float. `.rise` / `.rise-group` / `.pop` for entrances (with
`style={step(n)}`), `data-reveal` for below the fold, `--ease-land` for squares that settle.
120 to 300ms for reactions. Nothing loops except `Squares busy`, the sign-in mosaic and the
marketing hero. Everything stands still for `prefers-reduced-motion` and in low-data mode.
Never make the customer wait for an animation.

Two moments play the mark itself, on phones as on computers. The website opens as the four
squares, which unfold into the first tiles (`HeroScene.module.css`). Signing in ends as the
four squares with a tick, and the amber one opens the dashboard (`lib/arrival.ts`). Every way
of signing in gets it, Google's too: a sign-in that ends at the server sends the customer on
with `arrivingAt(path)`, one that ends on the page shows `data-done-square` and calls `leaveForApp()`.

## 8. Words

Plain Nigerian English, short sentences, the customer's words: "Add money", "Buy data", "Sent",
"We returned ₦500". Say what happened and what to do next. No invented numbers, ratings, uptime,
speed or security claims: only what the system really does. ₦ amounts through `formatNaira` /
`formatPrice`. No "seamless", "effortless", "powerful", no exclamation marks.
