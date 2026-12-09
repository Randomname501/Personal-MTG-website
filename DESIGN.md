---
name: MTG Tracker
description: A planeswalker's logbook for deck records and per-card verdicts.
colors:
  table: "#1f1d23"
  table-raised: "#2c2a31"
  table-head: "#2a2830"
  table-edge: "#45414d"
  table-rule: "#3b3842"
  table-ink: "#ece8e1"
  table-ink-soft: "#a7a1ab"
  ember: "#f28c1b"
  verdict-good: "#5cbf74"
  verdict-bad: "#ef6a4f"
  verdict-replace: "#a99fd0"
  paper: "#f4efe2"
  paper-deep: "#ece4d2"
  card-stock: "#fbf8ef"
  ink: "#241f2b"
  ink-soft: "#5a5360"
  rule: "#d8cfbb"
  mana-w: "#efe6cb"
  mana-w-edge: "#c9bb8f"
  mana-u: "#1f5c99"
  mana-b: "#2c2733"
  mana-r: "#c03a22"
  mana-g: "#3f7a4d"
  gold: "#a8863f"
  gold-bright: "#c9a850"
typography:
  display:
    fontFamily: "Cinzel, serif"
    fontSize: "clamp(1.25rem, 1rem + 1vw, 1.7rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.06em"
  headline:
    fontFamily: "Cinzel, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "0.02em"
  title:
    fontFamily: "Cinzel, serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.1
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  xs: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "10px"
  pill: "999px"
spacing:
  xs: "0.35rem"
  sm: "0.6rem"
  md: "1rem"
  lg: "1.6rem"
  xl: "2.4rem"
components:
  button-table:
    backgroundColor: "{colors.table-raised}"
    textColor: "{colors.table-ink}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.9rem"
  button-table-accent:
    backgroundColor: "{colors.ember}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.9rem"
  input-table:
    backgroundColor: "{colors.table-raised}"
    textColor: "{colors.table-ink}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.7rem"
  panel-table:
    backgroundColor: "{colors.table}"
    textColor: "{colors.table-ink}"
    rounded: "{rounded.md}"
    padding: "1rem 1.2rem"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.xs}"
    padding: "0.6rem 1.2rem"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.xs}"
    padding: "0.6rem 1.2rem"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 0.7rem"
  card:
    backgroundColor: "{colors.card-stock}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "1.2rem 1.4rem"
  nav-link:
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0.45rem 0.85rem"
---

# Design System: MTG Tracker

## Overview

**Creative North Star: "The Planeswalker's Logbook"**

MTG Tracker is a logbook: a record of games played and verdicts on the cards that played in them. The type is inscribed: Cinzel headings over a plain Archivo body, like an engraved ledger header above handwritten entries. The interface is quiet utility. The card images from Scryfall are the only real decoration, and everything else stays out of their way.

The system is in transition. The dashboard and the deck and game pages (the core of the product after the 2026-12-08 revamp) sit on a dark **card-table workspace**: charcoal panels, ember-orange actions, and verdict colors lifted to read on dark. **Dark is the direction for the whole app.** The parchment palette (warm paper, violet-black ink, the WUBRG mana hues, gold foil) still styles the page background and header, standalone forms, auth, match history, profiles and playgroups. It is legacy: keep it consistent while it lives, and move surfaces to the dark workspace when they are reworked rather than extending parchment further.

Density is moderate to high on the workspace (card stacks, a sticky stats sidebar) and roomier on forms. The product principle "keep it decluttered" applies visually: no new charts, badges or ornament beyond what serves deck performance and card verdicts.

**Key Characteristics:**
- Dark card-table workspace is the target; parchment is legacy
- Cinzel for inscribed headings, Archivo for everything you read or tap
- Card images carry the color; chrome stays neutral
- One action color on dark (ember), three verdict colors (good / bad / replace)
- Small radii, flat surfaces, shadow only where a card lifts

## Colors

A neutral charcoal workspace where the only saturated pixels are card art, the ember action and the verdict marks.

### Primary
- **Ember** (ember): the single action color on the dark workspace: accent buttons, links inside panels, the mana-curve bars, the focus/hover ring on a card face.

### Secondary
- **Verdict Green / Verdict Ember-Red / Verdict Lilac** (verdict-good, verdict-bad, verdict-replace): reserved for card ratings (Good, Bad, Replace) and win/loss marks on dark. They are the lifted versions of the mana green, red and black, retuned so they read on charcoal.

### Tertiary (legacy parchment)
- **Planar Blue** (mana-u): legacy link and focus color on parchment; the left edge of deck cards.
- **Moss, Ember Red, Swamp Ink, Bone** (mana-g, mana-r, mana-b, mana-w): the five mana hues, used for win/loss/draw text, deck-card and stat edges, and the five-color thread under the header.
- **Foil Gold** (gold, gold-bright): hairlines, the wordmark token, nav hover wash, draw results.

### Neutral
- **Card Table** (table): the workspace panel background.
- **Raised Felt** (table-raised) and **Group Header** (table-head): inputs, buttons and group headers sitting on the table.
- **Table Edge / Table Rule** (table-edge, table-rule): input borders and dividers on dark.
- **Bone Ink / Ash Ink** (table-ink, table-ink-soft): text and secondary text on dark.
- **Parchment / Deep Parchment / Card Stock** (paper, paper-deep, card-stock): legacy page, form-panel and card backgrounds.
- **Violet Ink / Faded Ink / Ruled Line** (ink, ink-soft, rule): legacy text, labels and hairlines.

### Named Rules
**The Card-Art-Leads Rule.** Card images are the color on the page. The chrome around them stays neutral: never tint panels, borders or headers with mana hues on the workspace.

**The One Ember Rule.** On dark, ember is the only action color. A second accent means one of them is wrong.

**The Verdicts-Only Rule.** Green, red and lilac on dark mean Good, Bad and Replace (or win/loss). Don't spend them on decoration.

## Typography

**Display Font:** Cinzel (with serif)
**Body Font:** Archivo (with system-ui, sans-serif)

**Character:** Inscribed capitals over a sturdy grotesque. Cinzel names things (the wordmark, page and section titles, card names in pop-ups); Archivo carries every entry, label, number and control.

### Hierarchy
- **Display** (700, clamp(1.25rem → 1.7rem), 1.1, 0.06em): the header wordmark only.
- **Headline** (600, ~1.5rem, 1.1, 0.02em): page and section headings (`main h1, h2`).
- **Title** (600, 1–1.15rem): deck-list group names, card names in pop-ups, sidebar section titles.
- **Body** (400, 1rem, 1.6): all running text, table cells (0.85–0.92rem), form inputs (0.95rem).
- **Label** (600, 0.72–0.85rem, 0.04–0.1em, uppercase): nav links, form labels, table headers, stat captions, visibility badges.

### Named Rules
**The Inscription Rule.** Cinzel is for names and headings, never for numbers you compare, controls or running text. Win rates in the stats sidebar may use Cinzel at headline size; tallies and counts use Archivo.

## Layout

A single centered column (max 1140px, side padding clamp(1.1rem, 4vw, 2.4rem)) for parchment pages. The deck workspace widens to 1600px and splits into a card area and a 19rem sticky stats sidebar; below 900px the sidebar drops under the cards and stops sticking.

Cards are shown as **stacks**: each type group is a column of overlapping card images, with only the name strip of each earlier card showing (a -116% top margin on a 488:680 face). Group columns auto-fill at 12rem minimum (9.5rem under 900px). Quantity, proxy and rating-tally badges sit on the name strip so they stay visible in the stack.

Spacing follows a loose rem rhythm (0.35 / 0.6 / 1 / 1.6 / 2.4rem). Forms cap at 30–36rem wide. Breakpoints in use: 520px (header nav wraps full width, deck hero stacks), 860px (two-column profile collapses, note preview drops below its row), 900px (workspace goes single-column).

## Elevation & Depth

Mostly flat. Surfaces separate by tone (table vs raised felt; parchment vs deep parchment) and hairline borders. Shadows mark physical cards and things that float.

### Shadow Vocabulary
- **Card lift** (`box-shadow: 0 14px 34px -18px rgba(36,31,43,0.55)`): legacy parchment cards, pop-ups, card previews.
- **Stacked face** (`box-shadow: 0 -2px 6px rgb(0 0 0 / 0.45)`): each card in a stack, so the overlap reads.
- **Raised face** (`box-shadow: 0 0 0 2px #f28c1b, 0 8px 18px rgb(0 0 0 / 0.5)`): a hovered or focused card face, which also lifts 4px.

### Named Rules
**The Only-Cards-Float Rule.** Panels, buttons and inputs on the workspace carry no shadow. Shadow belongs to card images and pop-ups.

## Shapes

Small, quiet corners: 3px on legacy ink buttons, 4px on inputs, workspace buttons and badges, 6px on panels and cards, 8–10px on pop-ups and commander art. Pills (999px) only for mana color chips and stat bars. Card faces keep the real card's corner (4.75% / 3.5%). Badges on cards are tiny black (85% opacity) rounded tags.

## Components

### Buttons
Quiet utility: flat, with a single obvious primary.
- **Workspace button:** raised felt, bone text, 1px table-edge border, 4px corners, 0.5rem 0.9rem padding, 600 weight. Hover brightens (filter: brightness(1.12)).
- **Workspace accent button:** the same, filled ember with white text. One per toolbar.
- **Legacy primary:** violet ink fill, parchment text, 3px corners; hover lifts 2px and lightens to #322b3c.
- **Legacy ghost / cancel:** transparent with an ink border; hover fills ink.

### Chips
- **Rating choice:** bordered 4px tag; the checked one gets an ink border, 600 weight and a 20% wash of its verdict color.
- **Mana color chip:** pill with a native checkbox tinted planar blue (deck form).

### Cards / Containers
- **Workspace panel:** card table background, 1px #34313a border, 6px corners, 1rem 1.2rem padding. Tokens are re-pointed inside it, so shared rules (bars, tables, pop-ups) pick up the dark palette unchanged.
- **Legacy deck card / stat:** card stock, ruled border, a 4px colored edge (blue on decks, green on stats), card-lift shadow.
- **Card pop-up:** native `popover`, up to 32rem wide and 80vh tall, 8px corners, dimmed backdrop. It carries a card's history on the deck page and the rating form on the game page.

### Inputs / Fields
- **Workspace:** raised felt, 1px table-edge border, 4px corners. The filter input joins its button into one control.
- **Legacy:** parchment fill, ruled border, 4px corners. Focus swaps the border to planar blue with a 3px soft blue ring.
- **Labels:** small uppercase Archivo in faded ink on parchment; plain 600-weight bone on dark.

### Navigation
The header holds the wordmark on the left, with a small gold token glyph, and a wrapping row of uppercase label-size links on the right. Hover adds a faint gold wash. A five-color hairline sits under the header. Under 520px the links wrap to a full-width row below the wordmark.

### Card Stack (signature)
Grouped columns of overlapping Scryfall card images. Hovering or focusing a face raises it above the stack, outlines it in ember and lifts it 4px. Clicking opens the card's pop-up. Quantity, proxy and verdict-tally badges ride the name strip. Cards without an image fall back to a text face of the same aspect ratio.

## Do's and Don'ts

### Do:
- **Do** build new and reworked surfaces on the dark workspace (table / raised felt / bone ink / ember).
- **Do** let Scryfall card images supply the color; keep the chrome neutral.
- **Do** use the verdict colors (#5cbf74, #ef6a4f, #a99fd0) only for Good / Bad / Replace and win/loss.
- **Do** keep Cinzel to names and headings, and Archivo for everything read, compared or tapped.
- **Do** keep the "Unofficial fan tool. Not affiliated with or endorsed by Wizards of the Coast." line wherever a footer exists.
- **Do** use the native `popover` for card detail and rating rather than a custom modal.

### Don't:
- **Don't** extend the parchment palette to new surfaces; it is legacy.
- **Don't** add a second accent next to ember on the workspace.
- **Don't** add shadows to panels, buttons or inputs; only cards and pop-ups float.
- **Don't** add decorative charts, widgets or ornament. The surface serves deck performance and card verdicts only.
- **Don't** use Wizards of the Coast art or trademarks as branding; card images come only from Scryfall.
