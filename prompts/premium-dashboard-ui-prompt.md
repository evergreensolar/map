# Premium Dashboard UI – মাস্টার প্রম্পট

**কীভাবে ব্যবহার করবেন:** নিচের "PROMPT" অংশটা পুরোটা কপি করুন। একদম উপরের `[ ]` ব্র্যাকেটের জায়গাগুলোতে আপনার নিজের জিনিস লিখুন (কী বানাতে চান, কী ডেটা, কোন কোন পেজ)। তারপর Claude বা অন্য কোনো AI-কে দিন। বাকি অংশ যেমন আছে তেমনই রাখুন, ওটাই ডিজাইনের "লেভেল" ঠিক করে দেয়।

উদাহরণ: `[PROJECT]` = "Solar plant monitoring", "Gym membership tracker", "Restaurant sales", "School attendance" — যেকোনো বিষয়।

---

## PROMPT (copy everything below)

```
You are a senior product designer and front-end engineer. Build a premium, production-quality
dashboard that looks like a top-tier Dribbble/Awwwards shot that actually works.

=== WHAT TO BUILD (fill in) ===
Project / subject: [PROJECT — e.g. "Solar + battery home energy monitor"]
Who uses it: [USER — e.g. "home owner checking on phone and laptop"]
Key data / metrics: [METRICS — e.g. "solar generation kW, battery %, grid import/export, home usage, savings ₹, CO₂ saved"]
Views / pages (3–5): [VIEWS — e.g. "Overview, Live Flow, History & Analytics, Devices, Settings"]
Hero visual: [HERO — e.g. "isometric 3D-style house with solar panels and battery, animated energy lines" / or "none"]
Brand accent colour: [ACCENT — e.g. "amber #F5B300" or "let the designer choose"]
Data source: [DATA — e.g. "realistic simulated data that updates live" / "this REST API: ..."]
Tech: [TECH — e.g. "single HTML file with vanilla JS + Chart.js" / "Next.js + React + Tailwind + Framer Motion"]
Language of labels: [LANG — e.g. English / Bengali]

=== VISUAL DIRECTION ===
- Mood: calm, expensive, "control-room of the future". Dark-first, with a polished light theme too.
- Background: deep near-black with a subtle colour tint (e.g. #0B0F14 → #111821), soft radial
  glows of the accent colour behind key areas, very faint noise/grain or grid texture.
- Surfaces: layered cards with 16–24px radius, 1px hairline borders (white at 6–10% opacity),
  soft inner highlight on the top edge, gentle glassmorphism (backdrop blur 12–20px) used sparingly.
  Depth comes from layering and light, NOT heavy drop shadows.
- Colour system: one strong accent + 2–3 semantic colours (success green, warning amber,
  danger red, info cyan). Everything else is neutral greys. Define all colours as CSS variables /
  design tokens; dark and light themes both defined.
- Typography: modern geometric/grotesk sans (Inter, Manrope, Geist or Plus Jakarta Sans).
  Big confident numbers (40–64px, tabular figures, tight letter-spacing) with small muted
  labels (11–13px, uppercase or medium weight, 60% opacity). Clear hierarchy: one hero number
  per card.
- Iconography: one consistent thin-stroke icon set (Lucide / Phosphor). No emoji.
- Spacing: generous, 8px grid. Let it breathe. Nothing cramped, nothing touching edges.

=== LAYOUT ===
- Left sidebar (collapsible, icon + label) or top nav on mobile; logo at top, user/avatar at bottom.
- Top bar: page title, date/time, live status pill ("● Live"), search, theme toggle, notifications.
- Overview page = bento-grid: one large hero card (the hero visual or main chart) + 4–6 KPI cards
  + 1–2 chart cards + a recent activity / alerts list. Mixed card sizes, aligned to a 12-col grid.
- Every card: title, hero value, unit, small delta chip (▲ 12% vs yesterday, coloured), and
  optionally a sparkline.
- Fully responsive: desktop (bento), tablet (2 cols), phone (single column, bottom tab bar,
  16px side gutter, no horizontal scroll).

=== HERO VISUAL (if requested) ===
- An illustrated isometric/2.5D scene drawn in SVG (or CSS 3D), matching the palette.
- Animated flow lines between elements (e.g. sun → panels → battery → house → grid) using
  dashed strokes with moving dash-offset; line thickness/speed reflects the live value.
- Small floating labels with live values attached to each element.
- Subtle ambient motion: glows pulsing slowly, day/night tint based on time.

=== DATA VISUALISATION ===
- Charts: smooth area/line charts with gradient fills fading to transparent, rounded bar charts,
  radial/ring gauges for percentages, stacked bars for breakdowns.
- Minimal chart chrome: no heavy gridlines (faint horizontal only), no borders, muted axis labels.
- Rich tooltips (card-styled) and a hover crosshair. Time-range switcher (Today / Week / Month / Year)
  as a segmented control.
- Colours in charts follow the token palette; consistent colour per series across all views.

=== MOTION & INTERACTION ===
- Numbers count up on load and tween smoothly when live data changes.
- Cards fade-and-rise in with a short stagger (40–60ms) on page load.
- Hover: card lifts 2px, border brightens, cursor-following soft glow.
- Page/view transitions are smooth (200–300ms, ease-out). Respect prefers-reduced-motion.
- Live data ticks every 2–5 seconds with realistic, believable variation (not random noise):
  follow daily curves, sensible ranges, and keep totals consistent.
- Skeleton loaders (shimmer) instead of spinners; friendly empty states.

=== QUALITY BAR ===
- Pixel-perfect alignment, consistent radii, consistent spacing. No default browser styling visible.
- Accessible: contrast ≥ 4.5:1 for text, focus rings, keyboard navigable, aria labels on icons.
- Realistic, domain-correct sample data and copy — no "Lorem ipsum", no "Metric 1".
- Clean, componentised code: tokens file / CSS variables, reusable Card, StatCard, Chart, Badge,
  Sidebar components. No dead code.
- Performance: smooth 60fps animations, no layout shift.

=== DELIVERABLE ===
- All requested views working and navigable.
- Dark + light theme toggle (remember choice).
- A short README: how to run it, where the tokens are, how to plug in real data.
Before coding, briefly list the design tokens (colours, type scale, radii, spacing) and the
component list, then build it. Make it look like something a client would pay for.
```

---

## ছোট ভার্সন (তাড়াতাড়ি দরকার হলে)

```
Build a premium dark-first dashboard for [PROJECT] with views [VIEWS] showing [METRICS].
Style: deep near-black background with soft accent glows ([ACCENT]), layered rounded cards
(20px radius, hairline borders, light glassmorphism), bento-grid layout, big bold tabular numbers
with small muted labels, delta chips, sparklines, gradient area charts with minimal chrome,
ring gauges, an animated isometric SVG hero illustration with flowing energy/data lines,
count-up numbers, staggered fade-in, hover lift + glow, live realistic simulated data every 3s,
skeleton loaders, collapsible sidebar, dark/light toggle, fully responsive with mobile tab bar,
Inter/Manrope font, Lucide icons, accessible contrast. Tech: [TECH]. Make it Dribbble-level polished.
```

---

## টিপস

- **হিরো ভিজুয়াল বদলান বিষয় অনুযায়ী:** সোলার → বাড়ি + প্যানেল + ব্যাটারি; রেস্টুরেন্ট → আইসোমেট্রিক কিচেন/টেবিল; গুদাম → র‍্যাক আর ট্রাক; ফিল্ড টিম → ম্যাপ + রুট লাইন।
- **একবারে না হলে** দ্বিতীয় মেসেজে বলুন: *"Raise the polish: more spacing, softer borders, stronger hero, smoother motion."*
- **আসল ডেটা থাকলে** `[DATA]`-তে API-র URL আর একটা স্যাম্পল JSON দিয়ে দিন।
- এটা কোনো নির্দিষ্ট প্রোডাক্টের কপি নয়, শুধু ওই "লেভেলের" ডিজাইনের নিয়মগুলো লেখা আছে।
