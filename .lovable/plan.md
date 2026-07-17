## Family Finance Tracker — Build Plan

A private, password-gated site for a household of 1–2 people to track income, taxes, investments, savings, expenses, and time-to-financial-freedom. Deployed on Lovable Cloud.

### Tech & infrastructure
- **Stack**: TanStack Start (existing), Tailwind, shadcn/ui, TanStack Query.
- **Backend**: Lovable Cloud (Postgres + auth). All reads/writes via `createServerFn` gated by auth middleware.
- **Auth**: Lovable Cloud email/password (JWT under the hood, meets your JWT requirement). A single account = the household. Managed `_authenticated` route gate; `/auth` for sign-in; sign-out button in header.
- **Money**: store as integer cents. Yearly = monthly × 12; user enters one, other is derived on the fly (not stored twice).

### Data model (Cloud tables, all RLS-scoped to `auth.uid()`)
- `household` — id, owner_id, created_at.
- `people` — id, household_id, name, order (1 or 2), gross_income_cents_monthly, filing_state_rate (percent), employer_match_percent, employer_match_limit_percent.
- `line_items` — id, household_id, person_id (nullable = joint), category enum (`income_extra`, `investment`, `saving`, `fixed_expense`, `joint_expense`, `discretionary_expense`), name, amount_cents, cadence (`monthly`|`yearly`), meta jsonb (for investment subtype: `taxable`, `401k_percent`, `roth_in_plan`, etc.).
- `assumptions` — household_id (pk), current_investment_value_cents, expected_return_rate, desired_retirement_income_cents_yearly, withdrawal_rate (default 0.04).
- `tax_data_cache` — tax_year, payload jsonb, fetched_at. Server-side cache for IRS-scraped values.

### Tax data (server function, cached)
- `getTaxData(year)` server fn: check `tax_data_cache`; if missing/stale, use Firecrawl to scrape IRS pages for MFJ/Single brackets, standard deduction, SS wage base, Medicare Additional Medicare Tax threshold, 401(k) elective deferral limit, 415(c) total limit (for Roth in-plan / mega-backdoor cap). Fall back to bundled `src/lib/tax-fallback.ts` JSON (hand-maintained for 2024/2025/2026) if scrape fails. Requires Firecrawl connector.
- Filing status auto: 1 person → Single, 2 people → MFJ.

### Tax calculations (pure functions, unit-tested)
- Taxable income = gross − pre-tax 401(k) contributions − standard deduction.
- Federal: progressive brackets for the auto-selected status.
- Social Security: 6.2% up to annual wage base (per person).
- Medicare: 1.45% on all wages + 0.9% Additional Medicare Tax on wages above threshold (threshold depends on filing status; for MFJ, computed on combined wages).
- State: user-entered flat percent × taxable income.
- 401(k) percent input, capped at IRS elective deferral limit for the year.
- Roth in-plan conversion capped at (415(c) limit − elective deferrals − employer match).

### Joint expense split (proportional to net income)
- For each person: net_income = gross − federal − SS − medicare − state − pre-tax 401(k).
- Person A's share of each joint expense = expense × net_A / (net_A + net_B).
- Displayed per person on the index and on the Joint Expenses page.

### Financial freedom calculation
- Annual contributions = sum of investments (employee 401k + employer match + Roth in-plan + taxable brokerage + other).
- Target nest egg = desired_retirement_income_yearly / withdrawal_rate (default 4%).
- Years to FI: solve FV = PV(1+r)^n + C·[((1+r)^n − 1)/r] for n given target; display years + target date.

### Pages / routes
- `/auth` — sign in.
- `/` (protected) — overview: person names (editable, add/remove second person), summary tiles for each category (monthly & yearly), joint-split breakdown, FI countdown card.
- `/income` — per-person table of income line items (salary is default row; extras addable).
- `/taxes` — auto-computed breakdown per person (federal/SS/medicare/state), state rate input, tax-year selector, "data source" indicator (live IRS vs fallback).
- `/investments` — per-person table; 401(k) as a default row (percent input, cap warning); "Add Roth in-plan conversion" button (cap warning); other investment rows.
- `/savings` — per-person table.
- `/expenses/fixed`, `/expenses/joint`, `/expenses/discretionary` — line-item tables (joint has no per-person column).
- `/assumptions` — current investments, expected return, desired retirement income, withdrawal rate.

### UI conventions
- Every amount row: two inputs (monthly / yearly) that keep each other in sync; user edits either.
- Currency formatting, cent-precise storage.
- Tables use shadcn `Table` + inline add/edit/delete; optimistic updates via TanStack Query mutations.

### Build order
1. Enable Lovable Cloud; create tables + RLS + `has_role`-style helpers not needed (single-account household).
2. Auth pages + `_authenticated` gate + header with sign-out.
3. Firecrawl connector wiring + `getTaxData` + fallback JSON.
4. Assumptions + People setup.
5. Income, Investments, Savings, Expenses pages (reused table component).
6. Taxes page (derived).
7. Overview / FI calc on `/`.
8. Polish: empty states, validation, cap warnings.

### Technical details
- Money math in cents to avoid float drift; format at the edge.
- Tax bracket application: iterate ordered brackets, apply marginal rate to each slice.
- Firecrawl call from `createServerFn` only; never from client. Cache scraped payload keyed by tax_year for 30 days.
- All server functions use `requireSupabaseAuth`; no public data.
- Migrations include GRANTs for `authenticated` and `service_role`; no `anon` grants.

### Open items I'll assume unless you say otherwise
- Single household per account (no multi-tenant sharing).
- USD, US federal tax only; state as a flat percent.
- Standard deduction assumed (no itemization UI).
- Pre-tax 401(k) only reduces federal taxable income (SS/Medicare still on gross), matching IRS rules.
- No HSA, FSA, IRA, or capital gains modeling in v1 (can add later).
- Employer match modeled as percent-of-salary up to a cap percent per person.
