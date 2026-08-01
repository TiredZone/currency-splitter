# Currency Splitter — Design

**Date:** 2026-08-01
**Status:** Approved, implemented

## Problem

At a Lebanese counter, prices are quoted in LBP but customers pay in USD, LBP, or both.
Change comes back as a mix because there are no USD coins in circulation and the largest
lira note is 100,000 L. Working out "how much USD and how much LBP do I hand back, and
which notes" in your head, under pressure, with a queue forming, is error-prone and costs
real money.

## What it is

A single-screen, mobile-first web app. Enter the bill, enter what the customer handed over,
and it tells you the change due in both currencies, proposes the split, and names the exact
notes to pull. You can override the USD portion with a stepper and the LBP side recomputes
live. Notes you're out of can be switched off with one tap.

Hosted as a static site on Vercel. Installs to the home screen and works with no signal.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Transaction shapes | Bill in LBP or USD; payment in USD, LBP, or both | Covers every real counter situation |
| Denominations | Full note breakdown, availability-aware | The practical part is *which notes*, not the arithmetic |
| LBP notes | 100k, 50k, 20k, 10k, 5k | No 1,000 L note in circulation |
| USD notes | 100, 50, 20, 10, 5, 1 | No coins in circulation |
| LBP rounding | Always down to a 5,000 step | Never hand back more than owed; caps at 4,999 L (~$0.05) |
| Out-of-stock notes | Tap a chip to disable | Zero bookkeeping, one tap under pressure |
| Split control | USD stepper, LBP auto | One control, one thumb |
| Best-split objective | Maximize what's returned, then fewest notes | Pure "fewest notes" degenerates to handing back nothing |
| Exchange rate | Manual, defaults to 90,000, saved on device | No network dependency; a silently stale rate costs money |
| Offline | PWA, installs to home screen | Counters have bad signal |

Explicitly out of scope: transaction history, Arabic/RTL, auto-fetched rates, buy/sell
spread, multi-user, any backend.

## Money model

Everything canonicalizes to **lira as an integer**. Floats never touch a stored amount.

```
billLira   = currency === 'LBP' ? amount : round(usdCents * rate / 100)
paidLira   = round(paidUsdCents * rate / 100) + paidLbp
changeLira = paidLira - billLira
```

`changeLira < 0` → the customer still owes; the app says so and stops.
`changeLira === 0` → exact payment, nothing to do.

Because the smallest USD note is $1, **the USD portion of any change is always a whole
number of dollars**. There are no cents to reason about on the output side.

### Splitting

Given `usdGiven` (whole dollars):

```
remainder = changeLira - usdGiven * rate
target    = floor(remainder / 5000) * 5000
lbpGiven  = largest amount <= target constructible from the enabled LBP notes
kept      = remainder - lbpGiven
```

With a full drawer, `kept` is always in `[0, 4999]` — pure rounding, in the shop's favor.
When notes are missing, `kept` can exceed 5,000; that is a drawer problem, not a rounding
decision, so the UI calls it out explicitly rather than pocketing it silently.

### Best split

Minimum-note counts come from an unbounded coin-change DP over the *enabled* denominations,
computed once per drawer state. Greedy is not safe here: it is optimal for the full note
sets, but disabling notes can break that property, and the DP costs microseconds.

The search walks every constructible `usdGiven` from 0 to `floor(changeLira / rate)` and
scores each candidate lexicographically:

1. **`kept` ascending** — return as much as the drawer legitimately allows
2. **total note count ascending** — quick to count out, quick to verify
3. **`usdGiven` ascending** — on a genuine tie, keep the hard currency

Criterion 1 must come first. Ranked on note count alone, handing back nothing scores
perfectly with zero notes.

Worked example — 200,000 L bill, $100 handed over, rate 90,000. Change is 8,800,000 L
($97.78). The search settles on **$95 + 250,000 L**: $50×1, $20×2, $5×1 and 100k×2, 50k×1.
Seven notes, nothing kept. Handing over $97 + 70,000 L also settles exactly but takes eight
notes, so it loses on criterion 2.

### Overshoot alternative

When `kept >= 5,000`, the drawer could not make the amount and the shortfall is no longer
just rounding. The app then also computes the cheapest way to **overpay** — the smallest
constructible amount above target — and offers it as a clearly labelled second option.
This is the "we're out of 5k notes, now what" workaround, surfaced rather than hidden.

## Architecture

```
src/
  core/                  pure TypeScript, no React, fully unit-tested
    denominations.ts     note sets, drawer type
    money.ts             lira canonicalization, parsing, formatting
    notes.ts             min-note DP, breakdowns, reachability
    solver.ts            split evaluation + best-split search
  hooks/
    usePersistentState.ts   localStorage-backed state
    useCurrencyMath.ts      wires inputs to the solver
  components/          presentational, no math
  App.tsx              layout and state composition
```

The `core/` boundary is the point of the design: every decision that can cost money lives in
pure functions with no DOM, no React, and no I/O, so it can be tested exhaustively. Components
below it only format and display what `core/` returns.

### Invariants under test

- Change handed over never exceeds change owed
- Every note breakdown sums exactly to the amount it claims
- A breakdown only ever uses enabled denominations
- With a full drawer, `kept` is in `[0, 4999]`
- Best split is never worse than any hand-picked split on the lexicographic score
- Round-tripping any amount through canonicalization is lossless

## Interface

Single scrolling screen, dark by default, large numerals, `inputMode="numeric"` everywhere so
the phone opens a number pad.

```
Rate 90,000                       tap to edit
─────────────────────────────────────────────
BILL          [ 200,000 ]      [ LBP | USD ]
CUSTOMER PAID  USD [ 100 ]   LBP [ 0 ]
─────────────────────────────────────────────
CHANGE DUE      $97.78  ·  8,800,000 L
─────────────────────────────────────────────
GIVE IN USD   −$5  −$1   [ $95 ]   +$1  +$5
              $50×1  $20×2  $5×1
THEN IN LBP                      250,000 L
              100k×2  50k×1
              you keep 0 L
              [ best split ]
─────────────────────────────────────────────
DRAWER        $100 $50 $20 $10 $5 $1
              100k 50k 20k 10k 5k
─────────────────────────────────────────────
                 [ CLEAR ]
```

The stepper steps to the next *constructible* dollar amount, so it can never land on a value
the drawer cannot make. With a full drawer that is plain $1 and $5 stepping; it only skips
when notes are switched off.

Rate and drawer state persist to `localStorage`. Bill and payment do not — every customer
starts clean, and `CLEAR` resets them instantly.

## Stack

Vite + React + TypeScript, `vite-plugin-pwa` for offline and install, Vitest for the core
tests. Static output, deployed to Vercel with no server runtime.
