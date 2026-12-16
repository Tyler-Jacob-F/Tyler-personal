# Review gate

Cites `docs/DESIGN.md`. Not a numbered phase: it ships nothing at the domain and can be
built beside whichever phase is current. Written on Dec 16, 2026 from a reading of how
Ishar gates its pull requests (`IsharMud/ishar-mud`: `.github/risk-tiers`,
`scripts/risk_tier.py`, `scripts/review_gate.py`, `reviews/`, and
`docs/infrastructure/review_gate.md`, which is the design this one follows and the place
to read the reasoning in full).

## Why this is here

There is no second engineer. Fifty pull requests have merged in seven weeks, nearly all
written by a Claude Code session and merged by Tyler, and a merge to `main` is a deploy.
The only review today is Tyler reading the diff and three CI jobs. Ishar's answer to the
same problem is adversarial review by named personas, run again in CI by processes that
never saw the authoring conversation, plus a map that says which changes a person has to
read. Both carry over. What they protect here is different: not a game economy, but the
rings, the scopes, the schema and the AWS account.

## Gate

Two pull requests against `main`, both opened by an agent session:

1. One adds a path by which an agent token changes a document's ring. The `review-gate`
   status on its head commit is `failure`, the comment lists a Critical from the rings
   reviewer with a quote from the diff, the risk tier reads `human`, and GitHub will not
   merge it without Tyler overriding the required check.
2. One fixes a typo in a runbook's prose. Tier `auto`, verdict `pass`, merges on green.

## What carries over from Ishar, unchanged

- **Three stages, each a fresh process.** One reviewer per relevant persona reads the diff
  and returns findings; one filter may reject findings as false positives or merge
  duplicates; a script, not a model, turns what survives into the verdict.
- **Verdicts:** `pass`, `blocked` (a Critical stands), `contested` (the filter rejected a
  Critical, so a person decides), `not-reviewed` (anything failed, the diff is too large,
  a file is binary to git, the base is not `main`). Failure is never `pass`.
- **Only Critical blocks.** Warnings and Notes are listed. The lever on how much the gate
  blocks is the severity definitions in the personas, nothing else.
- **Evidence is checked by the script.** Every finding carries a quote; a rejection
  counts only if its quote is found verbatim in the change or in the named file at base.
  The filter cannot add a finding or change a severity, and if it fails every finding
  stands.
- **Nothing from the pull request is trusted.** The workflow runs on
  `pull_request_target`: workflow, script, personas and risk map come from `main`; the
  working tree the reviewers read is `main`; the change reaches them as fenced text. The
  model process gets the Claude credential, three read tools and no GitHub token.
- **The risk map's rules.** One rule per line, highest tier wins, an unmatched path is
  `human`, and the map is read from `main`, never from the change, so an edit cannot
  lower its own tier. A change to the gate is reviewed by the gate as it was before.
- **Authors review their own work first.** A session runs the relevant personas over its
  change before opening a pull request and puts a review summary in the description:
  what each raised, and for each concern whether it was addressed, noted or deferred.
  Reviewers advise; Tyler makes the call; a concern is never dropped silently.

## What is different here

- **The gate can enforce.** Ishar's repository is private on the Free plan, so its
  verdict is advisory and the real gate sits on a deploy host. This repository is public,
  so `main` can require status checks. `main` is unprotected today: anything with push
  access can push to it and deploy. Protecting it is this directive's last deliverable.
- **No overseer and no unattended merge.** Ishar's tiers decide what ships without a
  person. Here the merge is the deploy and it stays Tyler's click, in keeping with
  "promotion is a human act". The tier tells Tyler how to spend his attention: `human`
  means read the diff; `checked` and `auto` mean a `pass` and green CI are enough to
  merge on. `auto` differs from `checked` only in which personas run, and is kept so the
  map and classifier stay the same tool in both repositories.
- **The gate job holds no AWS identity.** The deploy role trusts the subject
  `ref:refs/heads/main`, and a `pull_request_target` run against `main` should be
  assumed to present that subject. The workflow declares no `id-token` permission, so it
  cannot mint a token at all. This is a constraint, not a preference.
- **Pull requests from forks are not reviewed.** A public repository gets them; the gate
  spends no model run on one and posts `not-reviewed`.
- **The gate's output is public.** Comments are escaped as Ishar's are (no mention, link
  or HTML survives) and redacted of anything the process could read.
- **TypeScript, not Python.** Ishar's scripts are stdlib Python because they also run on
  a host with no toolchain. Nothing here has that constraint and the repository is one
  language: the classifier and the gate are dependency-free TypeScript under
  `tools/review-gate/`, run directly by Node 22 from the base checkout with no install
  step, tested in Vitest against a stand-in for the CLI.

## The personas

Four files in `reviews/`, each with a role, what it checks, severity definitions and an
output format, in the shape of Ishar's. The Critical line is the part that matters; it is
what blocks.

| Persona        | Reads the change as                                                                                                                                                                             | Critical is                                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rings`        | Someone who should not get in: a guest holding the group link, a member's device, a co-lead, an agent token with the wrong scopes, a stranger on the public path. Ishar's exploit reviewer.     | Any path that widens a ring without the admin; `me` reachable from `group` or `public`; an agent reaching promotion, members or tokens; a scope unchecked; a secret or token in the repository or a log; IAM wider than its use |
| `constitution` | The design brief's keeper: one primitive, schemas first, verbs over views, design for subtraction, the budget, the "Decisions made" table, shared code in `lib/` and `components/`.             | A change that contradicts a recorded decision without saying so; a document type without its schema first; an always-on resource or a cost that breaks the budget; a second way to do what the primitive does                   |
| `code-quality` | The engineer who maintains this in six months: TypeScript strictness, error handling, a handler test per Lambda, a snapshot per stack, migrations that are safe against the live database.      | Data loss or an irreversible migration not called out; a version overwritten rather than appended; a failure swallowed on a write path; a Lambda or stack without its test                                                      |
| `face`         | The person holding the phone: Tyler in the morning, a group member once a week. `docs/DESIGN-VALUES.md`, token discipline, the copy's voice. Ishar's player-experience and editorial reviewers. | A screen a group member cannot use on a phone without being told how; a decided design value reversed. Raw palette classes and inline radius are lint's job, not a finding                                                      |

Which personas read a change is decided from its paths, as in Ishar: `rings` on
`apps/api/**`, `packages/shared/**`, `infra/**` and `.github/**`; `constitution` on
everything but prose; `code-quality` on any code, SQL or configuration; `face` on
`apps/web/**` and `docs/design/**`. A change that matches none gets `constitution`.

## The risk map

`.github/risk-tiers`, in Ishar's format. The `human` tier is the brief's "cannot be
undone" list made mechanical:

- **human:** the gate itself (`.github/**`, `reviews/**`, `tools/review-gate/**`,
  `CLAUDE.md`); the constitution (`docs/DESIGN.md`, `docs/DESIGN-VALUES.md`,
  `docs/phases/**`) and `docs/runbooks/**`, which are instructions agents follow;
  `infra/**`; schema migrations; `packages/shared/src/scopes.ts`, `agent-token.ts` and
  the document schemas; `apps/api/src/auth/**`, `apps/api/src/middleware/**`,
  `apps/api/src/lib/token.ts`, the `admin-*` and `group-enter` handlers; whatever runs
  at install or build time (`package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`,
  `.npmrc`, Vite and tsconfig files). Symlinks and anything unmatched.
- **checked:** the rest of `apps/api/**`, `apps/web/**` and `packages/shared/**`, tests
  included; migrations that only insert, update or delete content rows.
- **auto:** `docs/design/**`, `README.md`, other prose.

## Out of scope

- An overseer, auto-merge, or any agent path that merges. If unattended merging of `auto`
  is ever wanted, that is its own directive.
- A signed verdict. Ishar needs one because a host acts on a status any write token can
  forge. Here the reader of the status is branch protection and then Tyler.
- Running the build or tests inside the gate. The existing three jobs do that; the
  reviewers read a diff.
- Review of content saved through MCP. The gate reads pull requests, not documents.
- Ishar's game personas, its symbol tripwires for C, and its deploy-host checks.

## Deliverables

Each is one pull request, each is tier `human` by the map it introduces.

- [ ] `reviews/` with the four personas, and the rule in `CLAUDE.md` that a session runs
      them and writes the review summary. Useful from the day it merges, before any
      workflow exists.
- [ ] `.github/risk-tiers`, the classifier and its tests, and a workflow that posts the
      tier as a comment.
- [ ] The gate script and its tests: persona selection, fencing, the evidence check, the
      filter's limits, the verdict, the rendered comment.
- [ ] `review-gate.yml` on `pull_request_target` with no `id-token` permission, posting
      the status and one rewritten comment. Advisory while it is new.
- [ ] After ten pull requests, read the rejected and contested lists; adjust the severity
      definitions if the gate blocked too much or too little. Then protect `main`:
      require `test`, `lint`, `typecheck` and `review-gate`, with admin override left
      on so an overruled reviewer is a deliberate click.

## Ask Tyler, or decide and flag

Ask: the Critical definitions in each persona; the `human` list; adding the
`CLAUDE_CODE_OAUTH_TOKEN` secret (in an environment restricted to `main` if that holds
for `pull_request_target`; verify before relying on it); protecting `main`. All are
either what blocks a merge or a repository setting only he can change.

Decide and flag: persona-to-path routing, the size limits, the model (a repository
variable), comment wording, how much of Ishar's Python is ported line for line.

## Limits, said once

A `pass` means several runs of the same model family, with different mandates and none of
the author's context, read the diff and left no Critical standing. It does not mean the
change is correct, and it shares the author's blind spots. Prompt injection through the
diff is mitigated by fencing and by treating text addressed to a reviewer as a Critical;
it is not solved. Anything that can push a branch can run a workflow of its own with the
repository's secrets, which is one more reason the Claude credential is the only secret
the gate has and AWS access rides on OIDC subjects instead.
