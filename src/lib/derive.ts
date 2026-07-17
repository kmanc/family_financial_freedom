import { annualCentsFor, dollarsFromCents } from "./money";
import { getTaxYearData } from "./tax-data";
import type { PersonSnapshot } from "./calculations";
import type { Person, LineItem } from "@/hooks/useFinance";

export function buildPersonSnapshots(people: Person[], items: LineItem[]): PersonSnapshot[] {
  return people.map((p) => {
    const mine = items.filter((it) => it.person_id === p.id);
    const invItems = mine.filter((i) => i.category === "investment");
    const the401k = invItems.find((i) => (i.meta as { kind?: string } | null)?.kind === "401k");
    const the401kPct = the401k ? Number((the401k.meta as { percent?: number } | null)?.percent ?? 0) : 0;
    const isRipc = (name: string) => name.trim().toUpperCase() === "RIPC";
    const rothConv = invItems.filter((i) => isRipc(i.name));
    const rothAnnual = rothConv.reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const otherInv = invItems
      .filter((i) => {
        const k = (i.meta as { kind?: string } | null)?.kind;
        if (k === "401k") return false;
        if (isRipc(i.name)) return false;
        return true;
      })
      .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const savings = mine
      .filter((i) => i.category === "saving")
      .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const fixed = mine
      .filter((i) => i.category === "fixed_expense")
      .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const disc = mine
      .filter((i) => i.category === "discretionary_expense")
      .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const extra = mine
      .filter((i) => i.category === "income_extra")
      .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
    const grossAnnualCents =
      p.gross_income_cents_yearly && p.gross_income_cents_yearly > 0
        ? p.gross_income_cents_yearly
        : p.gross_income_cents_monthly * 12;
    return {
      id: p.id,
      name: p.name,
      grossAnnual: dollarsFromCents(grossAnnualCents),
      stateRate: Number(p.state_tax_rate),
      employer401kMatchPct: Number(p.employer_match_percent),
      employer401kMatchLimitPct: Number(p.employer_match_limit_percent),
      employee401kPct: the401kPct,
      rothInPlanAnnual: dollarsFromCents(rothAnnual),
      otherInvestmentsAnnual: dollarsFromCents(otherInv),
      savingsAnnual: dollarsFromCents(savings),
      fixedExpensesAnnual: dollarsFromCents(fixed),
      discretionaryExpensesAnnual: dollarsFromCents(disc),
      extraIncomeAnnual: dollarsFromCents(extra),
    };
  });
}

export function jointAnnualCents(items: LineItem[]): number {
  return items
    .filter((i) => i.category === "joint_expense")
    .reduce((s, i) => s + annualCentsFor(i.amount_cents, i.cadence), 0);
}

// Compute the maximum allowable annual RIPC (Roth in-plan) cents for a person.
export function ripcCapAnnualCents(person: Person, items: LineItem[], taxYear: number): number {
  const yr = getTaxYearData(taxYear);
  const salaryAnnual =
    (person.gross_income_cents_yearly && person.gross_income_cents_yearly > 0
      ? person.gross_income_cents_yearly
      : person.gross_income_cents_monthly * 12) / 100;
  const invItems = items.filter((i) => i.person_id === person.id && i.category === "investment");
  const the401k = invItems.find((i) => (i.meta as { kind?: string } | null)?.kind === "401k");
  const pct = the401k ? Number((the401k.meta as { percent?: number } | null)?.percent ?? 0) : 0;
  const eligibleWages = salaryAnnual;
  const e401kUncapped = pct * eligibleWages;
  const e401k = Math.min(e401kUncapped, yr.retirement.elective401kLimit);
  const employerMatch = Math.min(pct, Number(person.employer_match_percent)) * eligibleWages;
  const capDollars = Math.max(0, yr.retirement.total415cLimit - e401k - employerMatch);
  return Math.round(capDollars * 100);
}