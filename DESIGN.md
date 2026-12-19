---
name: Meesho local storefront
description: Reference-led shopping demo with purple identity and image-led discovery.
colors:
  purple: "#9f2089"
  deep: "#570d48"
  primary-hover: "#80196e"
  ink: "#35313b"
  muted: "#77717e"
  border: "#e7e3e8"
  surface: "#fff"
  tint: "#fcf4fa"
  green: "#038566"
  selected: "#fbedf8"
  campaign: "#a72499"
  campaign-highlight: "#ffe8b8"
  discovery: "#fff8e8"
  error: "#ae244b"
  focus: "#b2479f"
typography:
  display:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "38px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  headline:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "28px"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "21px"
    fontWeight: 650
    lineHeight: 1.25
  body:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "13px"
    lineHeight: 1.6
  label:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "14px"
    fontWeight: 600
  price:
    fontFamily: '"DM Sans Variable", Arial, sans-serif'
    fontSize: "23px"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "-0.025em"
rounded:
  compact: "4px"
  control: "5px"
  panel: "7px"
  card: "8px"
  auth: "12px"
  rating: "14px"
spacing:
  small: "8px"
  control-gap: "12px"
  grid-column: "16px"
  panel: "18px"
  section: "24px"
  layout-gap: "28px"
components:
  button-primary:
    backgroundColor: "{colors.purple}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "13px 24px"
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.purple}"
    rounded: "{rounded.control}"
    padding: "13px 24px"
  product-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
  rating:
    backgroundColor: "{colors.green}"
    textColor: "{colors.surface}"
    rounded: "{rounded.rating}"
    padding: "3px 7px"
---

# Design System: Meesho local storefront

## Overview

**Creative North Star: Meesho's recognizable storefront.** This describes the pinned reference direction, not a new brand metaphor or catalog world. The system reconstructs the familiar purple wordmark, broad search, horizontal categories, campaign photograph, category tiles, and filter-led product grid.

The implemented appearance is bright, compact and image-led. White surfaces and light borders organize dense shopping information; purple connects identity, actions and selection. This is a snapshot extracted from `src/index.css` and `src/App.tsx`, with `PRODUCT.md` as product truth. Existing review images under `.impeccable/review/` provide desktop, mobile, product-detail and account evidence. This document introduces no new identity or seeded-world provenance.

**Key Characteristics:**

- Recognizable purple commerce identity.
- Product photography carries most visual variety.
- Compact metadata, bold prices and green ratings.
- Light borders and tinted utility surfaces.

## Colors

### Primary

Purple is the wordmark, action, link, control accent and selected-state color. Deep purple supports inverse campaign actions. Primary hover darkens filled buttons. Campaign purple is the broad promotional background, with warm campaign highlight text.

### Secondary

Green signals rating badges and stock/delivery status. Warm discovery tint groups browsing shortcuts. Error red marks form feedback. These have specific functional roles rather than replacing purple actions.

### Neutral

Surface white is the main canvas and card background. Ink supplies primary text; muted supplies descriptive metadata. Border separates cards, navigation and panels. Tint groups demo notices and support messages; selected tint accompanies purple selection strokes.

**The Selection Rule.** Selection pairs purple text/border with a pale fill; ratings retain green.

## Typography

**Display and body font:** self-hosted DM Sans Variable via `@fontsource-variable/dm-sans`, with Arial and sans-serif fallbacks. The exact CSS family is `DM Sans Variable`.

The hierarchy uses one family, compact supporting text and heavier prices. Display is the campaign headline; headline is the default page heading; title is a section heading. Body describes common product copy, not a universal body-element size: the root has no explicit font size. Supporting labels vary from (10–14px), product titles are (13px), and product names clamp to two lines. The wordmark uses (42px), weight (700), tracking (-0.055em).

Display changes to (45px) at the large breakpoint, (32px) at the middle breakpoint and (25px) on mobile. Product detail headings and prices have separate sizes (27px and 33px) on desktop. Headings balance wrapping; paragraph text uses relaxed leading.

## Layout

Header and category navigation have a maximum width (1440px). Main content and category tiles cap at (1360px), with desktop side padding (4%). The header is sticky on desktop, with a (96px) main row and (48px) category row; search grows to a maximum (560px). The campaign spans the viewport with a (330px) height and roughly half-width photograph.

The catalog uses a (235px) sidebar and flexible results area separated by (28px). Product results use four columns with row/column gaps (19px/16px); wishlist uses five. Category tiles use eight columns. Product imagery uses an aspect ratio (0.85), covers its frame and aligns to the top. Category imagery is contained. Product details pair equal columns with a (60px) gap, sticky gallery and contained main image. Cart and profile pair content with support panels; authentication pairs a tinted visual and form.

At **max-width (1150px)**, results use three columns, wishlist four, sidebar (205px), and header tagline disappears. Campaign height becomes (290px). At **max-width (760px)**, search becomes a full second row, the header becomes non-sticky, categories remain horizontally scrollable, tiles use four columns and products/wishlist/related results use two. Filters become an inline toggleable panel, not a drawer. Main side padding becomes (5%). Details, cart, profile and authentication stack; gallery and summary lose sticky positioning. Campaign height becomes (255px). At **min-width (1600px)**, campaign height becomes (400px).

## Elevation & Depth

Most surfaces are flat: one-pixel borders, white space and tinted fills carry hierarchy. Cards change border color on hover instead of lifting. The toast alone uses a soft shadow (`0 6px 22px #3b26362b`) over the page. Header, toast, gallery and summary use positioning/layering for function rather than decorative elevation.

## Shapes

Controls are gently squared, panels and cards slightly rounder. Authentication has the largest rectangular radius on desktop. Rating badges are pill-like; heart buttons, avatars and empty-state icon backplates are circles. Auth photography has arched upper corners (40% 40% 0 0). Product imagery clips within its card. Preserve these distinctions instead of applying a universal pill shape.

## Components

### Buttons

Primary actions use purple fill, white text, centered icon/text with a (12px) gap and minimum height (46px). Secondary actions have white fill and purple stroke/text, gaining a pale fill on hover. Campaign actions reverse to white with deep text. Disabled buttons use opacity (0.45) and a not-allowed cursor. Primary background transitions in (0.18s).

### Chips

Filter and size buttons use light strokes and compact radii. Selected controls gain purple strokes/text and selected tint. Removable result tags use the standard tint with purple text. Rating badges combine green fill, white score/star and rounded ends.

### Cards / Containers

Product cards have a light one-pixel border, white background, clipped corners and copy padding (12px 12px 14px). Hover darkens the border and scales imagery to (1.025) over (0.25s). The heart is a top-right circular overlay; saved and hover states turn purple over pale pink. Filter, cart and summary panels share the light bordered vocabulary. Authentication combines a pale pink image panel with a white form.

### Inputs / Fields

Search is an outlined (47px) field with a search icon; on mobile it is (41px). Form inputs have a one-pixel muted stroke, control radius, padding (12px) and minimum height (44px). Read-only profile email has a muted background. Form errors appear as red text. Global keyboard focus uses a (3px) focus outline with offset (4px); search instead uses its container focus ring (2px, offset 2px). Native checkboxes, radio and range controls use purple accents.

### Navigation

Horizontal categories use compact text, an overflow strip, and purple hover text/underline. Account links pair outline icons with labels, turn purple when active/hovered and show small circular counts. Authentication tabs use a purple lower border for the active tab. Breadcrumbs truncate the current product name.

### Feedback and motion

Toast feedback enters from below with opacity (0.2s) and transform (0.25s), then becomes interactive when visible. Category imagery shifts upward (4px) on hover. Reduced-motion preference disables transitions and animations globally. Empty states use a tinted circular icon and centered recovery action. Local-demo notices remain visibly grouped in tinted surfaces.

## Do's and Don'ts

### Do:

- **Do** preserve the purple wordmark, broad search, category strip and photographic shopping hierarchy.
- **Do** keep prices prominent, supporting details compact and ratings green.
- **Do** preserve keyboard focus and reduced-motion treatments.
- **Do** use the recorded responsive grid and inline mobile filter behavior.

### Don't:

- **Don't** replace the reference identity with a seeded catalog world or unrelated visual theme.
- **Don't** add shadows to every card or turn all controls into pills.
- **Don't** imply live stock, production authentication or payment completion in visual feedback; these flows are local demonstrations.
