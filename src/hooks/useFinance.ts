import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSnapshot, ensureHousehold } from "@/lib/finance.functions";

export type Person = {
  id: string;
  name: string;
  position: number;
  gross_income_cents_monthly: number;
  gross_income_cents_yearly: number;
  state_tax_rate: number;
  employer_match_percent: number;
  employer_match_limit_percent: number;
};

export type Assumptions = {
  household_id: string;
  current_investment_value_cents: number;
  expected_return_rate: number;
  desired_retirement_income_cents_yearly: number;
  withdrawal_rate: number;
  tax_year: number;
};

export type LineItem = {
  id: string;
  person_id: string | null;
  category: string;
  name: string;
  amount_cents: number;
  cadence: "monthly" | "yearly";
  meta: unknown;
};

export function useSnapshot() {
  const ensure = useServerFn(ensureHousehold);
  const fetchSnap = useServerFn(getSnapshot);
  return useQuery({
    queryKey: ["snapshot"],
    queryFn: async () => {
      await ensure();
      return fetchSnap();
    },
  });
}
