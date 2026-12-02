# Premium Animated UI – মাস্টার প্রম্পট

**এই প্রম্পট কী করে:** যেকোনো ড্যাশবোর্ড, অ্যাপ বা ওয়েবপেজকে এমন লেভেলে নিয়ে যায় যেখানে খুললেই সবকিছু সুন্দরভাবে অ্যানিমেট হয়ে উঠে আসে, প্রতিটা জিনিস প্রাণবন্ত লাগে, আর দেখলেই কাজ করার ইচ্ছে হয়।

**কীভাবে ব্যবহার করবেন:** নিচের PROMPT ব্লকটা পুরোটা কপি করুন। শুধু প্রথম লাইনে লিখুন আপনি কী বানাতে চান। বাকিটা যেমন আছে রেখে Claude বা অন্য কোনো AI-কে দিন।

---

## PROMPT (copy everything below)

```
BUILD THIS: [what you want — e.g. "a sales dashboard for my solar company" / "a task manager" /
"a gym attendance tracker". Add your data, pages or tech if you have a preference.]

Now build it at a premium, "wow" UI level. This is the most important part of the job:
the moment someone opens it, it should feel alive, smooth and beautiful — the kind of interface
that makes people WANT to use it and keep working in it. Think top-tier Dribbble / Apple /
Linear / Stripe quality, but fully working.

THE FEELING I WANT
- Opening it feels like a premium product "waking up": elements gracefully rise and fade in,
  numbers count up, charts draw themselves, lines flow. Nothing just pops in.
- Every interaction responds: hover, click, switch, load — each has a soft, satisfying reaction.
- It feels calm and confident, never busy. Motion guides the eye; it never distracts.
- Clean, spacious, polished to the last pixel. It should look like something a client pays for.

ENTRANCE CHOREOGRAPHY (on first load and on every page/view change)
- Stage it in order: layout shell → header → main hero area → cards → details.
- Cards fade + rise (12–20px, slight scale 0.98 → 1) with a stagger of 50–80ms each.
- Numbers count up from 0 to their value with ease-out (≈800–1200ms).
- Charts animate in: lines draw left-to-right, bars grow from the baseline, rings/gauges sweep
  around, gradient fills fade in after the line.
- Hero illustration / main visual assembles or glows into place; animated flow lines start moving.
- Use spring / ease-out curves (e.g. cubic-bezier(0.22, 1, 0.36, 1)), 250–600ms. Never linear,
  never sluggish, never bouncy-cartoonish.

ALIVE WHILE IDLE (subtle, continuous)
- Live values update smoothly (numbers tween, charts shift), not jump.
- Soft breathing glows on important items, a pulsing "● Live" status dot.
- Gentle moving gradients / flowing dashed lines where data "flows".
- Background with very slow ambient light movement or faint grain — barely noticeable.

MICRO-INTERACTIONS
- Hover on cards: lift 2–4px, border brightens, soft glow follows the cursor.
- Buttons: smooth colour shift, slight press-in on click (scale 0.97), ripple or glow.
- Tabs / segmented controls: active indicator slides smoothly to the new tab.
- Toggles, checkboxes, switches animate; theme switch (dark/light) cross-fades smoothly.
- Lists: items slide in, removed items collapse smoothly; reordering animates.
- Tooltips and dropdowns fade + scale from their anchor point.
- Success / save: small checkmark animation or toast that slides in and out.
- Loading: shimmering skeletons shaped like the real content, then content cross-fades in.
- Empty states: friendly illustration or icon with a short helpful line.

VISUAL LEVEL
- Dark-first (with a polished light theme): deep near-black background with soft coloured glows,
  layered cards with large rounded corners (16–24px), hairline borders, subtle glass blur.
  Depth from light and layers, not heavy shadows.
- One strong accent colour + a few meaningful status colours; everything else refined neutrals.
  All colours as design tokens / CSS variables.
- Modern font (Inter / Manrope / Geist / Plus Jakarta Sans). Big bold key numbers, small muted
  labels, clear hierarchy, generous spacing on an 8px grid.
- One consistent thin-line icon set (Lucide / Phosphor). No emoji as icons.
- Charts with gradient fills, minimal gridlines, beautiful tooltips.
- Where it fits the subject, add a hero visual (illustration, isometric scene, map, 3D-ish
  graphic) that animates and reflects real data.

QUALITY RULES
- Smooth 60fps: animate only transform and opacity; no layout jank, no flicker.
- Respect prefers-reduced-motion (fall back to simple fades).
- Fully responsive — looks just as good on a phone (no horizontal scroll, comfortable touch sizes).
- Accessible contrast, visible focus states, keyboard usable.
- Realistic sample data and real wording — never "Lorem ipsum" or "Item 1".
- Clean, reusable components and a single place for design tokens and motion settings
  (durations, easings, stagger) so the feel is consistent everywhere.

Before coding, write a short plan: design tokens, motion tokens, the entrance sequence,
and the list of micro-interactions. Then build it. When done, review it as a picky designer:
anything that appears without animation, feels stiff, misaligned or cramped — fix it.
```

---

## ছোট ভার্সন (তাড়াতাড়ি দরকার হলে)

```
Build [WHAT YOU WANT] at a premium, alive UI level: on open, everything gracefully fades and rises
in with a staggered entrance, numbers count up, charts draw themselves, rings sweep, flow lines
move. Every hover, click, tab switch and load has a smooth, satisfying micro-animation
(card lift + glow, sliding tab indicator, skeleton shimmer → cross-fade, toast with checkmark).
Dark-first with soft accent glows, rounded layered cards, hairline borders, light glass blur,
big bold numbers, generous spacing, modern font, thin-line icons, light theme too, fully
responsive, 60fps (transform/opacity only), respects reduced motion. It should look and feel so
good that people want to keep working in it.
```

---

## টিপস

- **ফলাফল সাদামাটা লাগলে** পরের মেসেজে লিখুন: *"Make the entrance animation and micro-interactions richer and smoother. Nothing should appear without motion. Raise the polish."*
- **অ্যানিমেশন খুব বেশি লাগলে:** *"Keep the polish but make the motion calmer and more subtle."*
- **কোড কোন টেকনোলজিতে চান** সেটা প্রথম লাইনে লিখে দিন। যেমন "single HTML file", বা "React + Framer Motion"। React-এ Framer Motion থাকলে অ্যানিমেশন সবচেয়ে মসৃণ হয়।
