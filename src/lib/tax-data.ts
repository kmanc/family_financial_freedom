// Bundled US federal tax parameters. Kept per-year so year-over-year visits
// pull the correct values. Numbers are in dollars (not cents).
//
// Sources: IRS Rev. Proc. announcements + SSA wage base + IRS 401(k) limits.
// If a tax year is not in this table, fall back to the newest available year.

export type Bracket = { rate: number; upTo: number | null }; // upTo in dollars of taxable income; null = infinity

export type TaxYearData = {
  year: number;
  standardDeduction: { single: number; mfj: number };
  brackets: { single: Bracket[]; mfj: Bracket[] };
  socialSecurity: { rate: number; wageBase: number };
  medicare: {
    rate: number;
    additionalRate: number;
    additionalThreshold: { single: number; mfj: number };
  };
  retirement: {
    elective401kLimit: number; // §402(g)
    total415cLimit: number; // §415(c) total DC plan limit (for mega-backdoor / Roth in-plan cap)
  };
};

export const TAX_DATA: Record<number, TaxYearData> = {
  2024: {
    year: 2024,
    standardDeduction: { single: 14600, mfj: 29200 },
    brackets: {
      single: [
        { rate: 0.1, upTo: 11600 },
        { rate: 0.12, upTo: 47150 },
        { rate: 0.22, upTo: 100525 },
        { rate: 0.24, upTo: 191950 },
        { rate: 0.32, upTo: 243725 },
        { rate: 0.35, upTo: 609350 },
        { rate: 0.37, upTo: null },
      ],
      mfj: [
        { rate: 0.1, upTo: 23200 },
        { rate: 0.12, upTo: 94300 },
        { rate: 0.22, upTo: 201050 },
        { rate: 0.24, upTo: 383900 },
        { rate: 0.32, upTo: 487450 },
        { rate: 0.35, upTo: 731200 },
        { rate: 0.37, upTo: null },
      ],
    },
    socialSecurity: { rate: 0.062, wageBase: 168600 },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      additionalThreshold: { single: 200000, mfj: 250000 },
    },
    retirement: { elective401kLimit: 23000, total415cLimit: 69000 },
  },
  2025: {
    year: 2025,
    standardDeduction: { single: 15000, mfj: 30000 },
    brackets: {
      single: [
        { rate: 0.1, upTo: 11925 },
        { rate: 0.12, upTo: 48475 },
        { rate: 0.22, upTo: 103350 },
        { rate: 0.24, upTo: 197300 },
        { rate: 0.32, upTo: 250525 },
        { rate: 0.35, upTo: 626350 },
        { rate: 0.37, upTo: null },
      ],
      mfj: [
        { rate: 0.1, upTo: 23850 },
        { rate: 0.12, upTo: 96950 },
        { rate: 0.22, upTo: 206700 },
        { rate: 0.24, upTo: 394600 },
        { rate: 0.32, upTo: 501050 },
        { rate: 0.35, upTo: 751600 },
        { rate: 0.37, upTo: null },
      ],
    },
    socialSecurity: { rate: 0.062, wageBase: 176100 },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      additionalThreshold: { single: 200000, mfj: 250000 },
    },
    retirement: { elective401kLimit: 23500, total415cLimit: 70000 },
  },
  2026: {
    year: 2026,
    standardDeduction: { single: 16100, mfj: 32200 },
    brackets: {
      single: [
        { rate: 0.1, upTo: 12400 },
        { rate: 0.12, upTo: 50400 },
        { rate: 0.22, upTo: 105700 },
        { rate: 0.24, upTo: 201775 },
        { rate: 0.32, upTo: 256225 },
        { rate: 0.35, upTo: 640600 },
        { rate: 0.37, upTo: null },
      ],
      mfj: [
        { rate: 0.1, upTo: 24800 },
        { rate: 0.12, upTo: 100800 },
        { rate: 0.22, upTo: 211400 },
        { rate: 0.24, upTo: 403550 },
        { rate: 0.32, upTo: 512450 },
        { rate: 0.35, upTo: 768700 },
        { rate: 0.37, upTo: null },
      ],
    },
    socialSecurity: { rate: 0.062, wageBase: 184500 },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      additionalThreshold: { single: 200000, mfj: 250000 },
    },
    retirement: { elective401kLimit: 24500, total415cLimit: 72000 },
  },
};

export function getTaxYearData(year: number): TaxYearData {
  if (TAX_DATA[year]) return TAX_DATA[year];
  const years = Object.keys(TAX_DATA)
    .map(Number)
    .sort((a, b) => a - b);
  // Use the newest available year for future years, oldest for years before we have data.
  if (year > years[years.length - 1]) return TAX_DATA[years[years.length - 1]];
  return TAX_DATA[years[0]];
}

export const AVAILABLE_TAX_YEARS = Object.keys(TAX_DATA)
  .map(Number)
  .sort((a, b) => b - a);
