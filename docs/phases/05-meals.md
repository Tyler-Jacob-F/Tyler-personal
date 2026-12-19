# Phase 5 · Meals

Cites `docs/DESIGN.md` and `docs/DESIGN-VALUES.md`. Read both, then
`docs/phases/03-face.md` for the primitives and the recipe taxonomy this phase leans on.
This directive was written on Dec 19, 2026 from a conversation with Tyler about getting
back to planning the week's meals; its "Decided" section is that conversation, recorded so
no session relitigates it. The work was built in the same session, so the deliverables
below are checked and the handoff says what exists.

## Why this phase is here

The recipes are already in The Keep. What is missing is the weekly act around them:
deciding seven dinners before the week starts, shopping once from that decision, and
putting the plan where the family can see it. The page has to be quick enough to use every
week and good enough on paper to go on the fridge.

## Gate

A week planned in The Keep, with at least one dinner added from the recipe list; its sheet
printed and on the fridge; the groceries for it bought from its list. All of it live at
tylerfuqua.com through CI.

- [ ] Gate true (record the date here).

## Decided (Dec 19, 2026)

- **No pantry.** Tyler will not maintain what is in the fridge and the cupboards, so
  nothing here asks him to. The grocery list is every line the week needs; he walks the
  kitchen once with it and strikes what is already there. That pass is the whole of
  "inventory".
- **One document per week.** A `mealplan` in the `me` ring, keyed by `weekOf`, the same
  shape of idea as the group's `guide`. Versions are the point here too: an agent's draft
  and Tyler's edit of it are two versions with a diff between them, and past weeks answer
  "when did we last have this?".
- **Dinner is per night; breakfast and lunch are not.** Seven dinner slots. Breakfast and
  lunch are each a short list of what is on offer that week. A grid of twenty-one meals is
  what makes meal planning fail by Wednesday.
- **A night holds a short list of dishes.** A main and what goes with it. A dish is a
  recipe (its id, with its title kept as it stood) or plain words: "Leftovers", "rice",
  "Out". Each night may carry one line of note.
- **The week starts on Sunday by default, and nothing depends on that.** `weekOf` is a
  plain date and the plan is the seven days from it; weekdays are derived. A first week
  defaults to the coming Sunday; every later one to seven days after the last. Moving the
  shopping day is choosing a different date once. Tyler has no rhythm yet and asked that
  this be easy to change: the default is one constant, `DEFAULT_WEEK_START`.
- **The grocery list is a snapshot, saved with the plan.** Building it copies the planned
  recipes' ingredient lines as written, then the staples. Amounts stay in the text;
  nothing is parsed or summed (the recipe schema defers that on purpose). Merging "2
  onions" with "1 onion" and regrouping by aisle is work for an agent with
  `write:mealplans`, which writes the tidied list back as a version. No aisle toggle in
  the UI (dropped by Tyler from the mock).
- **Carry forward.** A new week takes its breakfast, lunch and staples from the week
  before it. There is no settings document.
- **The read view is the sheet.** The week's own page prints as the family's copy: one
  Letter page, Literata, paper palette, by print CSS rather than the `pdf-lib` flow, whose
  standard fonts cannot set Literata. What is left to buy follows on a second page.
- **Recipes come in from both sides.** A picker on every night in the editor, and "Add to
  a week" on the recipe page. The picker says when each recipe was last planned.
- **Just Tyler, for now.** Paper is the family's interface. A family ring, or a share
  token for the grocery list, may come later; the ring is a field on the document, so that
  is a change of access and not of schema.
- **Agents through the tools that exist.** A `write:mealplans` scope and a guide in the
  registry; `list_documents`, `get_document`, `create_document` and `create_version` carry
  the type. No new tool.
- **Meals is a place in the nav**, between Recipes and Writing.

## In scope

- `mealplan` in `packages/shared`: the schema, the week arithmetic (`planDates`,
  `currentPlan`, `nextWeekOf`), and `buildGroceries`.
- `write:mealplans`, its description on the Tokens screen, and the type's guide and a
  paragraph of the MCP server's instructions.
- `/meals`, `/meals/:id`: the week, read, and printed.
- `/meals/new`, `/meals/:id/edit`: planning.
- `/meals/:id/groceries`: the list.
- "Add to a week" on the recipe page.
- The brief's type table, scope list and roadmap; the design values' Nav and Screens.

## Out of scope

- A pantry, in any form: no on-hand quantities, no "running low".
- Parsing ingredient quantities, scaling, or summing lines across recipes.
- Nutrition, cost, store prices, delivery or any store's API.
- An aisle or store-layout model.
- A family ring, a share link for the list, or any second reader.
- Marking a dinner as cooked, or bumping a recipe's `proven` from the plan (it would write
  a recipe version; a later question).
- Pulling Thursday's small-group dinner from the sign-up sheet; plain words cover it.
- A History and diff screen for a week. The versions are kept and the API serves them;
  no screen reads them yet.
- Search over meal plans, and a migration: a document's type is text on its row, and the
  search trigger already indexes a title.
- A generated PDF of the sheet. The browser's print dialog makes one.

## Decisions from the brief this phase touches

- **One primitive, many types**: a week is a document; the grocery list is frontmatter on
  it, not a table.
- **Schemas first**: `packages/shared/src/types/mealplan.ts` came before any screen.
- **API first, agents welcome**: nothing here has an endpoint of its own.
- **Private by default**: `me` ring; no promotion path was added.
- **Tokens only in styling; shared code in `lib/` or `components/`**: see "Decided during
  implementation".

## Deliverables

- [x] **Schema.** `mealplan` frontmatter, registry entry and guide, `write:mealplans`,
      tests for the week arithmetic and the grocery build.
- [x] **The week, read and printed.** `MealsPage`, with the print layout and the second
      page.
- [x] **Planning.** `MealPlanEditor`, `DishPicker`, carry-forward, the start-date field.
- [x] **Groceries.** `GroceriesPage`: build, strike, extras, save, print.
- [x] **From a recipe.** `AddToWeek` on the recipe page.
- [x] **Nav, type map, scope description, MCP instructions** (server 0.8.0).
- [x] **Docs.** This directive; `DESIGN.md`; `DESIGN-VALUES.md`; renders in `docs/design/`.
- [ ] **A token with `write:mealplans`.** A human act on the Tokens screen: add the scope
      to the token Duet uses, once this is deployed.
- [ ] **Gate check.**

## Ask versus decide

Asked and answered in the conversation: the week's start, who reads it, dishes per night,
and the snapshot list (the schema shape, which is the thing that cannot be undone
cheaply). Everything under "Decided during implementation" was decided and is flagged
here.

## Decided during implementation (Dec 19, 2026)

- **No migration.** The type is text on the document row and the scope is a string on a
  token. Nothing in the database changes.
- **A dish is `{ text, recipe? }`**, and a bare string is read as plain words, so an agent
  that only has the words can send them.
- **A grocery line is `{ text, group?, recipe?, have }`.** `group` is the heading it is
  listed under: a recipe's title, "Staples", or absent for an extra typed by hand. It is
  free text so an agent's regrouping (by aisle, say) needs no schema change. A rebuild
  replaces the lines that came from recipes and staples, keeps a strike when the same line
  under the same heading returns, and never drops what was added by hand.
- **`/meals` opens the week that holds today**, the newer when two overlap (which they do
  the week the start day moves), else the nearest week still ahead, so Sunday's week shows
  on the Saturday it is planned.
- **A second plan for the same `weekOf` is refused in the editor**, with a link to the one
  that exists. The API does not enforce it; an agent is told to list first.
- **The picker's filters start off.** The conversation said it would default to Weeknight
  and Kid-approved. Built that way, a library where few recipes carry those tags opens on
  an empty list, so the four chips (Weeknight, Kid-approved, Main, Side) are one tap each
  and none is on to begin with.
- **Enter in the picker adds the words as plain text**; choosing a recipe is a tap on its
  row. Enter must not save the whole week from inside the picker.
- **One checkbox per line.** At home it strikes what is on hand; in the store the same box
  ticks what is in the cart. Unsaved ticks and extras are kept on the device, under the
  version they were made against, and "Save the list" writes them as one version. Building
  or rebuilding saves at once, since it is one deliberate act.
- **A night's time is its main's**: the total minutes of the first recipe on it.
- **"Add to a week" offers the weeks that have not ended, two at most, and only nights
  from today on.** It asks for the weeks when the menu opens, not with every recipe page.
- **`recipeOf` and `minutes` moved to `lib/recipes.ts`** (the planner needs them and a
  route does not import from another route's folder); `routes/recipes/format.ts`
  re-exports them so that folder's imports stand.
- **The sheet's eyebrow on paper is "This week"** whenever it is printed. Tyler is still
  considering a line of his own for it; the place to change it is one span in
  `MealsPage.tsx`.
- **"New" on the Meals screens says "New week"**: the phone's bar has no room for more.
- **The roadmap moved.** Meals is Phase 5; Public face and Feeds are 6 and 7. The Writing
  placeholder says "Phase 6".

## Handoff (Dec 19, 2026)

What exists: the type and its helpers in `packages/shared/src/types/mealplan.ts`; the
planner's shared ground in `apps/web/src/lib/meals.ts` (paths, `useWeeks`, `lastPlanned`,
`withDish`) and `lib/recipes.ts` (`useRecipes`); the screens under
`apps/web/src/routes/meals/`; `components/AddToWeek.tsx`. Tests travel with each.

Checked in a browser against a mocked API at desktop and phone widths, in both palettes,
and through the print dialog's PDF: the sheet fits one Letter page with a full week and
the list follows on the second. Not checked: a real printer, and Safari on the phone.

What the next session should know: nothing reads a week's history yet; the grocery draft
on the device is keyed by version id, so a list saved elsewhere starts clean; and the
`claude` token does not carry `write:mealplans` until Tyler adds it.
