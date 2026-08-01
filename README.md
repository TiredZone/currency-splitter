# Currency Splitter

A USD/LBP change calculator for a Lebanese counter. Enter the bill and what the customer
handed over; it works out the change, splits it between dollars and lira, and names the
exact notes to pull.

Single screen, works offline, installs to the home screen.

## Why

Prices are quoted in lira, customers pay in dollars, and change comes back as a mix — there
are no USD coins in circulation and the largest lira note is 100,000 L. Doing that split in
your head with a queue forming is where money quietly goes missing.

## How it works

- **Bill** in LBP or USD. **Paid** in USD, LBP, or both at once.
- **Change due** in both currencies.
- **The split** — it recommends how much to give in dollars and how much in lira, with the
  notes for each. Adjust the dollar side with the stepper and the lira side follows.
- **Drawer** — tap any note you've run out of and the suggestion recalculates around it.

Amounts group as you type (`200000` reads back as `200,000`), and `200k` / `1.5m` shorthand
works in any field.

### The rules it follows

- Lira payouts round **down** to a 5,000 step, always in the shop's favour. The most you
  ever keep is 4,999 L, about five cents.
- The recommendation returns as much as the drawer legitimately allows first, then uses as
  few notes as possible, then holds on to the dollars if it's a tie.
- If a missing note means it can't make the amount, it says so rather than quietly pocketing
  the difference, and offers the smallest overpayment that clears the gap.

The rate is manual, defaults to 90,000, and is saved on the device along with the drawer
state. Nothing about the current customer is persisted — `Clear` starts the next one.

## Running it

```sh
pnpm install
pnpm dev        # local dev server
pnpm test       # 88 tests, mostly the money math
pnpm typecheck
pnpm build      # static output in dist/
```

## Layout

```
src/
  core/       pure money math — no React, no DOM, no I/O
  hooks/      persistence, input formatting, solver wiring
  components/ presentational only
```

Everything that can cost money lives in `src/core/` as pure functions, so it can be tested
exhaustively. Minimum-note breakdowns use an unbounded coin-change DP rather than a greedy
pass — greedy is optimal for the full note sets, but that stops being true the moment a note
is switched off, which is the case this app exists for.

The design notes are in [`docs/superpowers/specs/`](docs/superpowers/specs/).

## Deploying

Static site, no server runtime. On Vercel: framework **Vite**, build `pnpm build`, output
`dist`.
