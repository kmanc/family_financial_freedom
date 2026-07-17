// Currency helpers. Store amounts as integer cents everywhere in the DB.

export const centsFromDollars = (dollars: number): number =>
  Math.round((Number(dollars) || 0) * 100);

export const dollarsFromCents = (cents: number): number =>
  (Number(cents) || 0) / 100;

export const formatCurrency = (cents: number, opts: Intl.NumberFormatOptions = {}): string => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    ...opts,
  }).format(dollarsFromCents(cents));
};

export const monthlyToYearlyCents = (monthly: number): number => Math.round(monthly * 12);
export const yearlyToMonthlyCents = (yearly: number): number => Math.round(yearly / 12);

// Get the annual cents for a line item given its stored cadence.
export const annualCentsFor = (amountCents: number, cadence: "monthly" | "yearly"): number =>
  cadence === "monthly" ? amountCents * 12 : amountCents;

export const monthlyCentsFor = (amountCents: number, cadence: "monthly" | "yearly"): number =>
  cadence === "monthly" ? amountCents : Math.round(amountCents / 12);

// Format a numeric string with thousands separators, preserving user-typed decimals.
export const formatWithCommas = (v: string): string => {
  if (v == null) return "";
  const s = String(v);
  if (s === "" || s === "-") return s;
  const negative = s.startsWith("-");
  const raw = (negative ? s.slice(1) : s).replace(/,/g, "");
  const [intRaw, decRaw] = raw.split(".");
  const cleanInt = (intRaw || "").replace(/[^0-9]/g, "");
  const withCommas = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const out =
    decRaw !== undefined
      ? `${withCommas || "0"}.${decRaw.replace(/[^0-9]/g, "")}`
      : withCommas;
  return negative ? `-${out}` : out;
};

export const parseNumberString = (v: string): number => {
  const cleaned = String(v ?? "").replace(/,/g, "").trim();
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
};