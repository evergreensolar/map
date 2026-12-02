# Premium Animated UI – মাস্টার প্রম্পট

**এই প্রম্পট কী করে:** যেকোনো ড্যাশবোর্ড বা অ্যাপকে সেই লেভেলে নিয়ে যায়: হালকা, ঝকঝকে, রোদেলা লুক; খুললেই সবকিছু সুন্দরভাবে অ্যানিমেট হয়ে উঠে আসে; প্রতিটা কার্ড যেন একটা ছোট গল্প বলে; দেখলেই কাজ করার ইচ্ছে হয়। (রিলের ভিডিওর চারটে স্ক্রিন খুঁটিয়ে দেখে বানানো।)

**কীভাবে ব্যবহার করবেন:** নিচের PROMPT ব্লকটা পুরোটা কপি করুন। শুধু প্রথম লাইনে লিখুন কী বানাতে চান। বাকিটা না বদলে Claude বা অন্য কোনো AI-কে দিন।

---

## PROMPT (copy everything below)

```
BUILD THIS: [what you want — e.g. "a sales dashboard for my solar company" / "a task manager" /
"a gym attendance tracker". Add data, pages or tech if you have a preference.]

Build it at a premium, editorial "product-launch" UI level. The UI quality is the most important
part of the job: it must feel bright, airy, alive and delightful — the kind of interface people
want to open and keep working in. Fully working, not a static mock.

1. OVERALL LOOK — light, airy, sunny
- Light-first. Page background a soft cool off-white (#F4F6F9-ish) with very faint warm/cool
  gradients. A matching dark theme is optional, light is the hero.
- Content on floating white cards: large radius (20–28px), very soft diffused shadows
  (e.g. 0 10px 30px rgba(20,30,60,0.06)), hairline borders, generous padding (20–28px).
- Palette = refined neutrals + ONE warm signature colour (e.g. sunny amber/yellow) + a deep navy
  for emphasis + one or two supporting accent colours, each owning one meaning
  (e.g. purple = storage, green = money/savings, blue = consumption). Use the same colour for
  the same meaning on every page.
- Hero / highlight cards break the rhythm: a vivid warm gradient card (yellow → amber with a
  subtle sun-ray texture), or a deep navy card with glowing coloured data. Max 1–2 per page.
- Typography: modern geometric sans (Inter / Manrope / Plus Jakarta Sans / Geist).
  Huge bold numbers (40–64px, tabular, tight tracking) with small unit text next to them
  ("19.9 kWh", "4.28 kW"). Small muted labels. Eyebrow lines in tiny uppercase with spaced
  letters and "·" separators above page titles (e.g. "PLAN · FLEX · NET METERING").
- Thin-line icons in small rounded-square tiles at the start of every card title.

2. LAYOUT & NAVIGATION
- Top bar: logo + product name with a small subtitle under it (context line) on the left;
  a centred segmented pill nav (icon + label per section, active tab = dark navy pill with white
  text); on the right a "● Live · value" pill, a notification bell and an avatar.
- Every page starts with: eyebrow line → big page title → one human sentence summarising the
  situation in plain words ("Everything is on track — 82% less than last month."). On the right
  of the title: a compact stat strip of 3 key numbers or a date picker + primary dark button.
- Below: a bento grid of cards in mixed sizes (one large feature card + medium + small),
  aligned to a 12-column grid. Each card: icon tile + title + one-line subtitle, a status chip
  in the top-right (e.g. "● Normal", "+12.4%", "Top performer", "Due Nov 12"), then content.

3. STORYTELLING CONTENT (this is what makes it feel premium)
- Personal greeting on the home page with date-time chip ("MON, 26 OCT · 14:05",
  "Good afternoon, Maya") and a friendly sentence about the current state.
- Every number has context underneath: compared with what, % of target, time remaining,
  "full by 15:57", "≈ 18 h backup", "$142.60 this month".
- Charts show "now": a vertical "NOW" marker/pill on time charts, actual as a solid line with
  gradient fill, forecast/projection as a dashed line continuing after now.
- A live activity feed card: icon + event title + short detail + timestamp on the right.
- Lists (invoices, records) with status pills (Pending / Paid) and the current item softly
  highlighted.

4. HERO VISUAL
- The home page has a big illustrated hero: an isometric/2.5D scene of the subject (e.g. a house,
  a shop, a warehouse, a city block) on a soft sky gradient with sun/clouds, drawn in SVG.
- Floating frosted-glass value chips are pinned to parts of the scene with small icons
  ("SOLAR 4.28 kW", "BATTERY +1.10 kW"), and animated flow lines connect the parts, moving
  in the direction data/energy flows. A small "Live / Today" toggle sits on top.
- Other pages get their own rich visual, e.g. a 3D/plan toggle grid of tiles coloured by value
  (heatmap, click a tile for its detail card), or a glossy 3D object that fills to the live level
  (a liquid fill with a "Reserve 20%" marker line).

5. CHARTS & CONTROLS
- Smooth spline area charts with soft gradient fills; rounded or extruded 3D-looking bars with a
  highlighted current bar and the latest/incomplete bar striped; positive/negative diverging bars
  in two colours; ring gauges with the % in the centre; mini sparklines inside KPI cards;
  coloured time-band strips (e.g. off-peak / mid / peak) with a "now" marker.
- Minimal chart chrome: faint gridlines, muted axis labels, small legends top-right, a value
  bubble on the highlighted point. Daily/Monthly and Live/Today switches as small segmented
  controls.
- Real controls with personality: segmented mode selectors, sliders with a glowing thumb and
  tick labels, iOS-style toggles, progress bars under KPIs.

6. MOTION — everything arrives, nothing just appears
- On every page/tab change: the new page cross-fades in, then elements build up in order:
  title → stat strip → feature card → other cards, each fading + rising 12–20px with a
  50–80ms stagger.
- Numbers count up to their value; when live data changes they tween smoothly.
- Charts draw themselves: lines trace left to right, areas fill after, bars grow from the
  baseline one after another, rings sweep around, heatmap tiles pop in one by one.
- Liquid/fill visuals rise to their level with a gentle wobble; flow lines in the hero keep
  moving; the sun/glow and "● Live" dot breathe slowly.
- Active nav pill slides between tabs; hover lifts cards 2–4px with a stronger shadow;
  buttons press in slightly; toggles and sliders animate; tooltips fade + scale from anchor.
- Live data updates every few seconds with realistic, believable changes.
- Easing: ease-out / spring (e.g. cubic-bezier(0.22,1,0.36,1)), 250–700ms. Never linear,
  never cartoon-bouncy. Animate only transform/opacity for 60fps. Respect prefers-reduced-motion.

7. QUALITY BAR
- Pixel-perfect spacing and alignment, consistent radii, nothing cramped.
- Realistic domain data and wording everywhere — no "Lorem ipsum", no "Metric 1".
- Responsive: on phones the grid stacks, the nav becomes a scrollable pill row or bottom bar,
  16px side gutters, no horizontal scroll.
- Accessible contrast, focus states, keyboard usable.
- Clean reusable components; one place for colour, type, spacing and motion tokens.

Before coding, write a short plan: the pages, the hero visual for each page, design tokens,
motion tokens and the entrance sequence. Then build it. When finished, review it like a picky
designer: anything that appears without animation, a number without context, a card without
a clear story, or anything cramped or misaligned — fix it.
```

---

## ছোট ভার্সন (তাড়াতাড়ি দরকার হলে)

```
Build [WHAT YOU WANT] at a premium, bright, editorial UI level: light off-white background,
floating white cards (24px radius, soft diffused shadows), one sunny warm accent + deep navy +
one colour per meaning, a vivid gradient highlight card and a dark navy data card, huge bold
numbers with small units, tiny uppercase eyebrow labels, a plain-language summary line under
every page title, centred pill tab nav with a dark active pill, "● Live" pill, personal greeting,
an isometric SVG hero scene with floating glass value chips and moving flow lines, gradient spline
charts with a NOW marker and dashed forecast, 3D bars, ring gauges, heatmap tiles, status chips,
activity feed. Every page change: staggered fade-and-rise, count-up numbers, self-drawing charts,
rising liquid fills, sliding nav pill, hover lift. Live realistic data, responsive, 60fps.
It should feel so good that people want to keep working in it.
```

---

## টিপস

- **ফলাফল সাদামাটা লাগলে** পরের মেসেজে লিখুন: *"Raise it to product-launch quality: richer hero illustration, more storytelling text under numbers, stronger entrance animation on every tab change."*
- **ডার্ক থিম চাইলে:** *"Same level, but dark theme: deep navy background, cards slightly lighter, accents glowing."*
- **কোন টেকনোলজিতে চান** সেটা প্রথম লাইনে লিখে দিন। যেমন "single HTML file", বা "Next.js + Framer Motion"। React-এ Framer Motion থাকলে অ্যানিমেশন সবচেয়ে মসৃণ হয়।
