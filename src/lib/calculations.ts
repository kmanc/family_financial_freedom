import { getTaxYearData, type TaxYearData } from "./tax-data";

export type FilingStatus = "single" | "mfj";

// Per-person snapshot the calculator consumes. All values in dollars.
export interface PersonSnapshot {
  id: string;
  name: string;
  grossAnnual: number;
  stateRate: number;                    // decimal, e.g. 0.05
  employer401kMatchPct: number;         // decimal of salary employer contributes when maxed
  employer401kMatchLimitPct: number;    // decimal of salary the employee must contribute to get full match
  employee401kPct: number;              // decimal of salary employee contributes pre-tax
  rothInPlanAnnual: number;             // dollars/year of Roth in-plan conversion (after-tax → Roth)
  otherInvestmentsAnnual: number;       // taxable / brokerage / etc
  savingsAnnual: number;
  fixedExpensesAnnual: number;
  discretionaryExpensesAnnual: number;
  extraIncomeAnnual: number;            // side income, taxed like regular income
  extra401kEligibleAnnual: number;      // subset of extraIncomeAnnual opted into 401(k)/RIPC eligible wages
}

export interface PersonTax {
  taxableIncome: number;
  federal: number;
  socialSecurity: number;
  medicare: number;
  additionalMedicare: number;
  state: number;
  total: number;
  netIncome: number;
  employee401k: number;
  employee401kCapped: boolean;
  employerMatch: number;
  rothInPlan: number;
  rothInPlanCap: number;
}

export function progressiveTax(taxable: number, brackets: TaxYearData["brackets"]["single"]): number {
  if (taxable <= 0) return 0;
  let tax = 0;
  let prev = 0;
  for (const b of brackets) {
    const cap = b.upTo ?? Infinity;
    const slice = Math.max(0, Math.min(taxable, cap) - prev);
    tax += slice * b.rate;
    if (taxable <= cap) break;
    prev = cap;
  }
  return tax;
}

export function computePersonTaxes(
  people: PersonSnapshot[],
  taxYear: number,
): { data: TaxYearData; filing: FilingStatus; results: PersonTax[] } {
  const data = getTaxYearData(taxYear);
  const filing: FilingStatus = people.length >= 2 ? "mfj" : "single";

  // Per-person pre-tax figures
  const perPerson = people.map((p) => {
    const gross = p.grossAnnual + p.extraIncomeAnnual;
    const eligibleWages = p.grossAnnual + p.extra401kEligibleAnnual;
    const e401kUncapped = eligibleWages * p.employee401kPct;
    const e401k = Math.min(e401kUncapped, data.retirement.elective401kLimit);
    const employee401kCapped = e401kUncapped > data.retirement.elective401kLimit + 0.5;

    // Employer match: employer contributes up to matchPct of eligible wages,
    // matching dollar-for-dollar what the employee contributes.
    const employerMatch =
      Math.min(p.employee401kPct, p.employer401kMatchPct) * eligibleWages;

    // Roth in-plan: capped by 415(c) - elective - employer match
    const rothCap = Math.max(0, data.retirement.total415cLimit - e401k - employerMatch);
    const rothInPlan = Math.min(p.rothInPlanAnnual, rothCap);

    // SS + Medicare are on gross wages (pre-401k doesn't reduce them)
    const ssWages = Math.min(gross, data.socialSecurity.wageBase);
    const socialSecurity = ssWages * data.socialSecurity.rate;
    const medicare = gross * data.medicare.rate;

    return {
      p,
      gross,
      e401k,
      employee401kCapped,
      employerMatch,
      rothInPlan,
      rothCap,
      socialSecurity,
      medicare,
    };
  });

  // Additional Medicare threshold: for MFJ, on combined wages
  const combinedWages = perPerson.reduce((s, r) => s + r.gross, 0);
  const addlThreshold =
    filing === "mfj" ? data.medicare.additionalThreshold.mfj : data.medicare.additionalThreshold.single;
  const totalAdditionalMedicare =
    Math.max(0, combinedWages - addlThreshold) * data.medicare.additionalRate;

  // For federal tax with MFJ, we compute on combined taxable income then allocate proportionally.
  const perPersonTaxable = perPerson.map((r) => Math.max(0, r.gross - r.e401k));
  const totalTaxable = perPersonTaxable.reduce((a, b) => a + b, 0);

  const stdDed = filing === "mfj" ? data.standardDeduction.mfj : data.standardDeduction.single;
  const brackets = filing === "mfj" ? data.brackets.mfj : data.brackets.single;
  const totalFederalTaxable = Math.max(0, totalTaxable - stdDed);
  const totalFederal = progressiveTax(totalFederalTaxable, brackets);

  const results: PersonTax[] = perPerson.map((r, i) => {
    const shareOfTaxable = totalTaxable > 0 ? perPersonTaxable[i] / totalTaxable : 0;
    const federal = totalFederal * shareOfTaxable;
    const additionalMedicare = totalAdditionalMedicare * shareOfTaxable;
    const state = perPersonTaxable[i] * r.p.stateRate;
    const total = federal + r.socialSecurity + r.medicare + additionalMedicare + state;
    const netIncome = r.gross - r.e401k - total;
    return {
      taxableIncome: Math.max(0, perPersonTaxable[i] - shareOfTaxable * stdDed),
      federal,
      socialSecurity: r.socialSecurity,
      medicare: r.medicare,
      additionalMedicare,
      state,
      total,
      netIncome,
      employee401k: r.e401k,
      employee401kCapped: r.employee401kCapped,
      employerMatch: r.employerMatch,
      rothInPlan: r.rothInPlan,
      rothInPlanCap: r.rothCap,
    };
  });

  return { data, filing, results };
}

// Joint expense share proportional to net income (after tax + pre-tax 401k).
export function jointShareForPerson(netIncomes: number[]): number[] {
  const total = netIncomes.reduce((a, b) => a + b, 0);
  if (total <= 0) return netIncomes.map(() => 1 / Math.max(1, netIncomes.length));
  return netIncomes.map((n) => n / total);
}

// Years until FI. Solves for n in FV = PV(1+r)^n + C * [((1+r)^n - 1)/r]
// PV = current investments, C = annual contribution, r = return, target = desired income / withdrawal rate
export function yearsToFI(params: {
  currentValue: number;
  annualContribution: number;
  returnRate: number;
  desiredAnnualIncome: number;
  withdrawalRate: number;
}): { years: number | null; target: number } {
  const { currentValue, annualContribution, returnRate, desiredAnnualIncome, withdrawalRate } =
    params;
  const target = withdrawalRate > 0 ? desiredAnnualIncome / withdrawalRate : Infinity;
  if (target <= currentValue) return { years: 0, target };
  if (annualContribution <= 0 && returnRate <= 0) return { years: null, target };

  // Simulate year by year (avoids edge cases in the closed-form when r=0)
  let bal = currentValue;
  for (let n = 1; n <= 100; n++) {
    bal = bal * (1 + returnRate) + annualContribution;
    if (bal >= target) {
      // Interpolate within the year for a smoother display
      const prev = (bal - annualContribution) / (1 + returnRate);
      const frac = prev >= target ? 0 : (target - prev) / (bal - prev);
      return { years: n - 1 + frac, target };
    }
  }
  return { years: null, target };
}