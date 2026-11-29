# Ledger Workbench — design system

The UI is an accounting workstation, not a marketing dashboard. It is organized like a
professional desktop tool: a fixed shell, a dense main surface, and every pixel of the viewport
devoted to either navigation or ledger data.

The visual foundation follows the same lessons as the modern VS Code workbench (shared tokens,
hairline surfaces, connected panes, muted chrome, compact density) but the information architecture
and typography are specific to double-entry bookkeeping.

## Principles

1. **The register is the product.** Chrome stays quiet; rows, dates, accounts, and exact amounts
   carry the hierarchy.
2. **Surfaces are flat and connected.** Panes are separated by one hairline, not by drop shadows or
   floating rounded cards. Elevation is reserved for overlays.
3. **Density is a feature.** A bookkeeper scans hundreds of rows per session. Rows are 42 px,
   controls are 30–32 px, and labels are 10–11 px. Nothing is padded just to look airy.
4. **Accounting semantics are visible.** Amounts split into `Debit` and `Credit` columns, postings
   are labelled Dr/Cr, and every transaction detail reports whether it balances.
5. **One accent, many quiet states.** Deep ledger green marks selection, focus, and active
   navigation. Debits are ink, credits are cool blue. Red is only for errors.
6. **Keyboard first.** `Cmd/Ctrl+K`, `/`, `j`/`k`, `Enter`, `Esc`, `g d`/`g t`/`g a`/`g s`, and
   `?` are part of the design, not an afterthought.

## Shell anatomy

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ title bar   brand · breadcrumb · command center · period · sync · theme     │ 44
├────┬───────────────────┬───────────────────────────────────┬─────────────────┤
│rail│ context navigator │ workspace                          │ inspector       │
│    │ filters/accounts  │ register / overview / settings     │ transaction     │
│ 52 │ 252 px            │ fluid, edge to edge                │ 380 px (2xl)    │
├────┴───────────────────┴───────────────────────────────────┴─────────────────┤
│ status bar   journal · counts · generation · sync · shortcuts · hledger     │ 26
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Title bar** — brand and a compact breadcrumb on the left, a command center in the middle, and
  global context on the right. It is the only always-present chrome.
- **Activity rail** — 52 px, icon plus an 8.5 px label, active state is a 2 px left accent bar.
  This is deliberate: it keeps the primary navigation recoverable without a wide sidebar.
- **Context navigator** — page-specific. On the register it is the URL-backed filter rail (15.5rem,
  shown at `2xl`); below that breakpoint it becomes a left drawer. On accounts it is the tree
  itself.
- **Workspace** — the remaining width, edge to edge. No `max-width` container; tables and trees use
  the full pane.
- **Inspector** — at `2xl` a selected transaction docks as a 380 px right pane so the register and
  the detail stay visible together. Below `2xl` it becomes a full-height overlay.
- **Status bar** — a real status bar, not a footer: journal health, transaction/posting/account
  counts, generation, last sync, and keyboard affordances.

## Tokens

All tokens live in `web/src/app.css`. Components consume CSS variables through Tailwind arbitrary
values, so light/dark and future themes are one place.

### Surfaces

| Token                  | Light     | Dark      | Role                                    |
| ---------------------- | --------- | --------- | --------------------------------------- |
| `--color-canvas`       | `#e6dfd0` | `#0a0b0a` | behind the shell                        |
| `--color-bg`           | `#f1ebdf` | `#111210` | workspace canvas                        |
| `--color-chrome`       | `#dfd7c7` | `#0d0e0c` | title bar, rails, table headers, status |
| `--color-panel`        | `#fbf7ee` | `#171815` | data surfaces                           |
| `--color-panel-raised` | `#f3ecdd` | `#1d1f1b` | group headers, hovered wells            |
| `--color-line`         | `#d6cbb7` | `#2d2f29` | hairline rules                          |
| `--color-text`         | `#1d201b` | `#eae5d9` | primary ink                             |
| `--color-muted`        | `#5c5f54` | `#aaa99e` | secondary text                          |
| `--color-subtle`       | `#707368` | `#909086` | labels and metadata                     |

### Accounting colors

| Token             | Meaning                                          |
| ----------------- | ------------------------------------------------ |
| `--color-accent`  | selection, active rail, focus, primary action    |
| `--color-debit`   | positive / debit amounts                         |
| `--color-credit`  | negative / credit amounts (cool blue)            |
| `--color-brass`   | imported rows, expense outflow, equity accents   |
| `--color-ok`      | cleared status, balanced transaction, sync ready |
| `--color-warning` | pending status, stale index                      |
| `--color-danger`  | API and sync errors only                         |

Light uses a deep ledger green for debits and a slate blue for credits on warm paper. Dark mode
keeps the same semantics but shifts debits to warm ink so the screen reads like a night ledger
rather than a terminal. Account type glyphs reuse the semantic tokens: green assets/revenue, blue
liabilities, brass equity, amber expenses.

Amounts are rendered in the mono face with tabular figures. `AmountText` asks `formatMoney` for
display-only thousands separators; the underlying string stays exact and never passes through a
float. Sums in the detail inspector use BigInt (`sumAmounts`, `sumByCommodity`).

### Type

- **UI:** Segoe UI Variable / system sans, 13 px base.
- **Data:** Cascadia Mono / system mono, tabular, slightly tightened. Used for amounts, account
  paths, IDs, counts, and keyboard hints.
- **Wordmark:** Iowan Old Style / Palatino / Georgia. Only the brand uses it; it gives the product a
  printed-ledger origin without turning the app into an editorial page.
- Labels are sentence case. No all-caps tracking. Section labels are 10.5 px/700 in
  `--color-subtle`.

### Geometry

- Radii: 2–3 px. Pills are reserved for status dots and tiny import markers, never for primary
  controls.
- Borders: 1 px. A 2 px left border is the selection language.
- Controls: 30 px default, 32 px in dense toolbars, 26 px in the filter rail.
- Rows: 42 px (`--row-h`); group headers 26 px; table header 26 px.
- Shadows: only `--shadow-overlay` on popovers, the command palette, drawers, and the inline
  inspector.

## Component rules

- **Register** — a full-width, virtualized ledger. Columns: date, status, description, postings,
  debit, credit, source. Date groups collapse to a single hairline band with a count. Home
  indicator is a 2 px accent bar plus a soft accent fill. Rows never become cards.
- **Status** — a 7 px dot plus a label. Cleared is filled, pending is amber, unmarked is a hollow
  ring. This keeps status scannable without a wall of pills.
- **Filters** — always URL-backed. The rail is grouped as Period, Classification, Amount range,
  Account. Changes apply instantly; active filters appear as removable chips in a reserved strip so
  the table never jumps. Below `2xl`, the same form is a left drawer.
- **Inspector** — summarizes the transaction (status, date, description, payee, largest posting),
  shows the balancing check, then a Dr/Cr postings ledger, comment, tags, and source identity. It is
  non-modal. The dock/overlay switch is CSS-only, so a `?txn=` deep link paints in its final
  position without a hydration flash.
- **Command palette** — a top-anchored overlay with grouped actions, keyboard hints, saved views,
  and theme switching. It is the primary “jump anywhere” surface.
- **Status bar** — every important journal fact is visible without opening settings.

## Responsive behavior

- `≥1536px`: rail + filter navigator + register + docked inspector.
- `1024–1535px`: rail + register; filters open as a drawer; transaction details overlay.
- `640–1023px`: rail hidden; breadcrumb compact; table drops to date/status/description/amount.
- `<640px`: title bar keeps only the menu, mark, command search, period, and theme. Register rows
  collapse to description plus signed amount; the status dot moves inline. Dialogs and the
  transaction inspector become full-height sheets.

## Motion and accessibility

- 100–160 ms color/transform transitions; the drawer slides from the left, the inspector eases in
  from the right, and `prefers-reduced-motion` removes both.
- Focus is a 1 px accent ring at 1 px offset. Inputs keep visible labels or `sr-only` labels.
- The skip link, semantic table roles, `aria-sort` on register headers, `aria-current` on
  navigation, modal focus traps for the command palette and filter drawer, and Escape handling are
  part of the shell. The transaction inspector is deliberately non-modal: it can dock beside the
  register without stealing focus or locking the page, and its dock/overlay geometry is owned by
  CSS, not a JavaScript breakpoint. JavaScript only handles Escape and focus restoration.
- The mobile drawer and every overlay retain the underlying page semantics until opened.

## File map

```
web/src/app.css                         tokens + primitives (inputs, buttons, rails, surfaces)
web/src/routes/+layout.svelte           workbench shell, SSE, shortcuts
web/src/lib/components/TopBar.svelte    title bar + command center
web/src/lib/components/AppSidebar.svelte activity rail + mobile navigation
web/src/lib/components/StatusBar.svelte journal status bar
web/src/lib/components/TransactionTable.svelte  virtualized register
web/src/lib/components/FilterSheet.svelte       navigator/drawer filters
web/src/lib/components/TransactionDrawer.svelte overlay/docked inspector
web/src/lib/components/AccountGlyph.svelte      semantic account-type marker
web/src/routes/+page.svelte             overview workbench
web/src/routes/transactions/+page.svelte register workbench
web/src/routes/accounts/+page.svelte    chart-of-accounts workbench
web/src/routes/settings/+page.svelte    settings workbench
```
