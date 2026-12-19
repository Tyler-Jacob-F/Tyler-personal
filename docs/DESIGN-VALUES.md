# The Keep — Design

tylerfuqua.com · a personal system of record, opened every morning; occasional visitors
(family, small group, recruiters).

**These values are decided. Implement them; do not reopen them. Changes go through this
file first.** Decided Oct 30, 2026 in a conversation about taste and a Claude Design
session; the reference renders live in `docs/design/`. This file fills the "Yours to
decide" checklist in `docs/DESIGN.md`; `apps/web/src/index.css` encodes it as tokens in
Phase 3 (`docs/phases/03-face.md`).

## Who it is for

Tyler, every morning. Everyone else visits: the small group weekly, family a few times a
year, a recruiter a few times a decade. The logged-in app is the product; the public face is
a veneer on it.

## References

- **Discipline:** Standard Ebooks. Typography is the product; cream on charcoal; nothing
  decorative.
- **Ownership:** A Working Library. A personal record tended for years, obviously one
  person's.
- **Rubric:** the 2019 Book of Common Prayer. One color means _do this_; black means _read
  this_.
- **Anti-reference:** Linear / Vercel dark.

## Mode

Dark is designed first. Ship `prefers-color-scheme` with a manual toggle, persisted. Light
is paper, not an inversion.

## Tokens

Semantic tokens only. No raw hexes in components.

| token            | dark      | light (paper) |
| ---------------- | --------- | ------------- |
| `bg`             | `#171310` | `#F7F2E9`     |
| `surface`        | `#221D18` | `#FFFDF8`     |
| `surface-raised` | `#2B2520` | `#FFFFFF`     |
| `text`           | `#EDE4D8` | `#221D18`     |
| `text-strong`    | `#FAF4EA` | `#171310`     |
| `muted`          | `#A69A8A` | `#6B6156`     |
| `border`         | `#3A322A` | `#E2D9CC`     |
| `border-strong`  | `#4E443A` | `#C9BEAE`     |
| `accent`         | `#D9A441` | `#8A5E18`     |
| `accent-hover`   | `#E6B556` | `#A5711F`     |
| `accent-active`  | `#C08F32` | `#704C12`     |
| `on-accent`      | `#171310` | `#FFFDF8`     |
| `wrong`          | `#C2655C` | `#7A2E28`     |

Contrast at body size, checked Oct 30: dark `text` 14.7:1, `muted` 6.7:1, `accent` 8.2:1
on `bg`; light `muted` 5.4:1, `accent` 5.1:1 on `bg`.

The diff screens keep their two hues for added and removed lines (`success`, `wrong`),
and only there.

### Accent rules

- The accent is text, a hairline, or one filled control. Never a tinted surface, never a
  border on a card, never three accented things in one container.
- On the morning page the accent appears exactly once.
- On paper, `accent-hover` is below 4.5:1 for small text: use it for filled controls only.
  Text links on paper hover by underline, not by color.
- `wrong` is the only error color. Rare enough that seeing it means something.

## Type

- **Long-form** (recipes, essays, Scripture, quotes): Literata, variable,
  `font-optical-sizing: auto`. Body 18px / 1.6. Measure ≤ 65ch (`max-width: 42rem` on a
  reading column). Italic for headnotes and asides.
- **UI:** Source Sans 3, 14–15px. `font-variant-numeric: tabular-nums` on every time,
  date and quantity.
- **Mono:** Source Code Pro, in diffs and in the gatehouse (its prompt and every real
  figure).
- **Eyebrows and section labels:** Source Sans 3, 12px, 600, uppercase,
  `letter-spacing: 0.14em`, `muted`.
- **Page titles:** Literata 30–36px, weight 500, `text-strong`, `letter-spacing: -0.01em`.

All three faces self-hosted as woff2 through fontsource with `font-display: swap`;
tabular figures available as a utility.

## Radius

- `sm` 2px: tags, chips, inline code
- `md` 4px: inputs, buttons
- `lg` 8px: cards, dialogs
- `full`: avatars only, never buttons
- Nested: inner radius = outer radius − padding.

## Components

shadcn-style primitives (Button, Input, Textarea, Label, Form) restyled to the tokens
above. Touch targets ≥ 44px. Real `<button>`, `<a href>`, `<input>` + `<label>`;
`aria-label` on icon-only buttons. Icons are inline stroke SVG, 1.75px, `currentColor`; no
icon font, no emoji. No UI library, icon package or CSS framework beyond Tailwind v4.

- **Buttons:** default is outline (`border-strong`, transparent, `text`); the single
  filled control on a page uses `accent` with `on-accent` text.
- **Chips:** 1px `border`, radius `sm`, 13px `muted`; a selected filter chip inverts to
  `text-strong` on `bg`.

## Nav

A top bar, 56px, not a sidebar. Wordmark "The Keep" in Literata 20/500. Places: Home,
Recipes, Meals (Dec 19, 2026), Writing, Group, Admin (Tokens, Activity) gated by role. Search reachable from
anywhere (⌘K on desktop; a field at the top of the phone sheet). "New" knows the current
type ("New recipe" on Recipes) with a split caret for other types. Theme toggle. Sign out.
On the phone the bar collapses to wordmark, search, New, and a menu button that opens a
sheet.

Places, not verbs: the brief's "verbs over views" is about which features earn their keep,
not about nav labels.

## Recipe taxonomy

Facets are controlled vocabularies; one value per facet per recipe. They live on the
document as namespaced tags (`course:main`), since they do not change from version to
version; flags are tags too. Fields live in frontmatter and are versioned.

- **Course:** breakfast, main, side, soup & stew, bread, dessert, drink, sauce & condiment,
  snack
- **Main ingredient:** chicken, turkey, beef, pork, lamb, fish & shellfish, eggs,
  beans & legumes, pasta & grains, vegetables, fruit (turkey added Oct 31, 2026, after the
  tagging pass: Tyler cooks it often and the pass had nowhere to put it)
- **Effort:** weeknight, weekend, project, make-ahead
- **Technique:** skillet, roast, braise, grill, slow cooker, pressure cooker, bake,
  no-cook, ferment & preserve
- **Season:** spring, summer, fall, winter, any
- **Occasion:** family table, small group, holiday, guests, cookoff

Flags (boolean): kid-approved, vegetarian, gluten-free, proven. Fields (not facets):
active minutes, total minutes, serves, provenance, version. `proven` is a fact about a
version (this one has been cooked) and lives in frontmatter; the others flags are tags.

Search is full text over titles, tags and bodies, so "Saturday morning breakfast ideas"
is `course:breakfast` plus words.

## The morning page

Reworked Dec 10, 2026, at Tyler's word: no agent briefs the day any more, and there is no
lectionary API worth a feed (the Prayer Book is on the shelf). The page keeps its shape
and its restraint and loses everything that was written for it.

A page, not a dashboard: one column, reading measure, read top to bottom.

1. **The day:** the weekday and the date. Nothing else; nobody fetches weather.
2. **Scripture:** one passage from the ones Tyler keeps, its reference as the eyebrow and
   the only accented element on the page, in the panel the Office had. Kept as a reference
   only (a verse, a range, a whole psalm); the text is fetched from the reference in the
   translation the device has chosen ("Read in", remembered, ESV until chosen). A short
   passage is set a size up (Literata 22 / 1.5); a long one reads at the reading size.
   When no source can serve it, the reference stands with one line saying so.
3. **A quote:** one from the ones Tyler keeps, at the reading size, signed underneath:
   author in `muted`, the work in italic. No label over it: Scripture is announced, a
   quote is signed.

Each is **the day's draw**: chosen by the calendar date in code (`lib/daily.ts`), the same
on every device all day, never the same one two days running, every item equally likely.
No agent, no stored state, no button to draw again. A note kept with a passage or a quote
shows under it in italic.

The two collections are the **commonplace book** (`/commonplace`): two hairline lists,
Scripture and Quotes, each row its editor, the day's draw marked "Today" in `muted`. It
is not a nav place; it belongs to Home, which stays lit there, and "New" makes a verse or
a quote from anywhere. Agents may add to either collection with `write:verses` or
`write:quotes`, when asked to keep one; nothing but the date chooses the draw.

Never: counts or badges, an inbox, news, streaks, Ishar operational data, the resume,
progress bars, red, a greeting by name, more than one accented element, urgency, a
"another" button.

## The gatehouse

Decided Dec 16, 2026, at Tyler's word: "nothing decorative" is loosened for things that
live in their own container, as the Wheel already did (`docs/phases/04-group.md`). The
group liked the Wheel; this is also the public face, and it should look like the person
who built it.

The database sleeps, so a cold page waits fifteen seconds or more. That wait is the
**gatehouse**: a small MUD, one room so far. The room is the thing; the house waking is
heard from it.

- **When.** Any `Loading` that has been on screen for 1.5 seconds opens it, full-screen,
  over the page. A warm load never sees it. The page loads underneath the whole time.
- **The title.** It opens on a title screen, as a MUD greets a connection, so nobody
  mistakes it for the site: a keep drawn in block and shade characters with an accent
  pennant, "Loading your page" with the seconds counting and a light passing along a bar
  (it says working, not how far), one sentence on why it is slow, and the invitation to
  play meanwhile. Enter, or the one button, goes on to the room. The tower's window is
  dark until the page is ready. The overlay's heading says "Loading your page" for as
  long as it is.
- **A MUD's manners.** A room prints as name, description, `[Exits: ...]`. Walking into a
  room clears the screen. `say`, `look`, `examine`, the compass, `who`. A phone taps
  commands as chips; a puzzle's next step becomes a chip only once the player has examined
  what it is done to, so nobody has to type.
- **The gate.** The gatehouse has one exit, west, and it is shut: a wall of granite where a
  gate should be, engraved with a peach tree and "Ede, amice, et intra." `take peach`
  plucks the fruit out of the stone and `eat peach` opens the way. Solved once, it stays
  open in that browser.
- **Under construction.** Past the open gate nothing is written yet, and any way on says
  so in one line: more rooms are forthcoming. Rooms and puzzles are data in
  `lib/gatehouse-world.ts` (`ROOMS`, an exit in place of `UNBUILT`, `TRIGGERS`); they are
  added there, not in the engine.
- **The house waking** is ambient, the way a MUD echoes weather to a zone: one italic line
  at a time, and a bell when the page is ready. The prompt carries the vitals as a MUD's
  does: `<4.5 s · waking, probably>`, in the accent, then `<page ready>`.
- **What it says is true.** Every figure is measured: the API reports handler, database
  and resume time in a `Server-Timing` header and the browser times the rest
  (`lib/trace.ts`). Where it can only infer, it says "probably". `trace` prints the last
  slow request station by station: Browser, CloudFront · API Gateway, Lambda, Aurora.
- **Leaving.** Untouched, it closes itself a beat after the page is ready. Touched, it
  stays until "leave", "Go in" or Escape. "Skip" puts it away for the rest of the wait.
- **The way in, from any ring.** `/gatehouse` is the same game, open to anyone, with no
  session and no request. One quiet line, "The gatehouse", stands at the foot of every
  page in The Keep's shell and the group's, and on the group's landing; the sign-in page
  links to it; a backtick outside a field opens it. It is not a nav place.
- **Type.** The transcript is Literata at the reading size; the prompt, the exits line,
  what was typed and the figures are mono. The only picture is the title's tower, and it
  is text. No sound. The only movement is the title's bar, which reduced motion stills.
- **The words** are in `lib/gatehouse-world.ts` and are Tyler's to rewrite; the engine and
  the components hold none.

Never: a figure that was not measured, a progress bar that pretends to know, a delay added
for effect before a warm page, a chip that solves a puzzle, anything of the gatehouse's
styling on a page.

## Screens

Reference renders live in `docs/design/` as PNGs exported from the design canvas, one per
screen per mode per width (`<screen>-<mode>-<width>.png`, for example
`morning-dark-phone.png`). Match them.

1. **Morning page** (`/`): as above. **Commonplace** (`/commonplace`): as above.
2. **Recipe** (`/recipes/:slug`): title; headnote in italic; provenance line; facets as
   quiet chips; active and total minutes in tabular figures; ingredient groups with
   headings; method as numbered markdown; a "Changed in vN" note; version line
   (`v4 · Tyler · written Nov 2025 · entered Oct 2026`) with a History link. "Proven" is a
   check plus the word in `text-strong` beside the times, with cook count and last date in
   `muted`; untested shows "Untested" in italic `muted`, no check.
3. **Recipes list** (`/recipes`): search at top; facet filters that work on a phone
   (accordion, one facet open) and as a rail on desktop (all expanded); active filters as
   inverted chips above results; results as a list with hairlines, not cards: title in
   Literata 19, facets in `muted` 13, total time right-aligned in tabular figures, a small
   check for proven.
4. **Nav:** as above; phone collapsed and open.
5. **Meals** (`/meals`, Dec 19, 2026; `docs/phases/05-meals.md`): the week, read. An
   eyebrow ("This week", "Coming up") over the run of days in Literata ("20 – 26
   December"); the seven dinners as a list with hairlines, not cards: the weekday in
   semibold `text` with its number in `muted`, the dishes in Literata 20 on one line with
   a middle dot between them (a recipe is a link in `text-strong`, plain words are
   `text`), the night's note under them in italic `muted`, the main's total time
   right-aligned in tabular figures. Breakfast and Lunch beside the dinners by flex-wrap,
   each an eyebrow over a short list in Literata 17; a quiet card leads to the grocery
   list. "Edit week" is the page's one accented control. **On paper** the same page is the
   sheet for the fridge: the controls and the card go, the weekdays are spelled out, the
   dishes rise to 22, Breakfast and Lunch sit side by side under the dinners, the eyebrow
   says "This week", and what is left to buy follows on a second page in two columns with
   a box to tick beside each line.
6. **Plan the week** (`/meals/new`, `/meals/:id/edit`): the start date as a field; each
   night a row of what is on it (a recipe in `border-strong`, plain words in italic, each
   with its ×) and "+ Add", which opens one panel under the night: a search field, four
   quick filter chips, recipes as rows with facets and "last planned 13 Dec" in `muted`,
   the words themselves as the last row, and the night's note. Save is the one accent.
7. **Groceries** (`/meals/:id/groceries`): one column. "17 to buy · 5 on hand" under the
   title; the list under its recipes in Literata 18, each saying the nights it is for,
   then Staples, then Extras; every line a 44px row with a real checkbox, struck through
   in `muted` once it is on hand. "Save the list" is the accent.

One breakpoint. Where possible, use flex-wrap with a minimum basis rather than a media
query (ingredients beside method; filters beside results).
