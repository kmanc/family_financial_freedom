import { createFileRoute } from "@tanstack/react-router";
import { useSnapshot } from "@/hooks/useFinance";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { buildPersonSnapshots, jointAnnualCents } from "@/lib/derive";
import { computePersonTaxes, jointShareForPerson, yearsToFI } from "@/lib/calculations";
import { formatCurrency, centsFromDollars, formatWithCommas, parseNumberString } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/MoneyInput";
import { useServerFn } from "@tanstack/react-start";
import {
  addSecondPerson,
  removeSecondPerson,
  updatePerson,
  updateAssumptions,
} from "@/lib/finance.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { UserPlus, UserMinus, Eye, EyeOff } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

export const Route = createFileRoute("/_authenticated/overview")({ component: Overview });

// Stand-in shown wherever a dollar amount would be while the mask is on.
const MASK = "••••••";
const MASK_KEY = "ff.overview.mask";

// Single choke point for turning cents into on-screen text on this page.
const maskMoney = (cents: number, masked: boolean, opts?: Intl.NumberFormatOptions): string =>
  masked ? MASK : formatCurrency(cents, opts);

function Overview() {
  const { data, isLoading } = useSnapshot();
  const qc = useQueryClient();
  const addFn = useServerFn(addSecondPerson);
  const rmFn = useServerFn(removeSecondPerson);
  const upd = useServerFn(updatePerson);
  const updAssump = useServerFn(updateAssumptions);
  const addM = useMutation({
    mutationFn: () => addFn(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  const rmM = useMutation({
    mutationFn: () => rmFn(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  const updM = useMutation({
    mutationFn: (v: { id: string; name: string }) => upd({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  const assumpM = useMutation({
    mutationFn: (v: Parameters<typeof updAssump>[0]["data"]) => updAssump({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });

  const [whatIf, setWhatIf] = useState("0");
  const [masked, setMasked] = useState<boolean>(
    () => typeof window !== "undefined" && window.localStorage.getItem(MASK_KEY) === "1",
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(MASK_KEY, masked ? "1" : "0");
    } catch {
      // Storage unavailable (private mode). The mask still works for this session.
    }
  }, [masked]);

  if (isLoading || !data?.people) return <div className="text-muted-foreground">Loading…</div>;
  const { people, lineItems, assumptions } = data;
  const money = (cents: number, opts?: Intl.NumberFormatOptions) => maskMoney(cents, masked, opts);
  const snaps = buildPersonSnapshots(people, lineItems);
  const taxYear = assumptions?.tax_year ?? new Date().getFullYear();
  const { results, filing } = computePersonTaxes(snaps, taxYear);
  const jointAnnualC = jointAnnualCents(lineItems);
  const nets = results.map((r) => r.netIncome);
  const shares = jointShareForPerson(nets);

  const totalInvestmentsAnnual = snaps.reduce(
    (s, p, i) =>
      s +
      p.employee401kPct * p.grossAnnual +
      p.rothInPlanAnnual +
      p.otherInvestmentsAnnual +
      results[i].employerMatch,
    0,
  );

  const jointAnnual = jointAnnualC / 100;
  const perPerson = snaps.map((p, i) => {
    const r = results[i];
    const grossAnnual = p.grossAnnual + p.extraIncomeAnnual;
    const invAnnual = r.employee401k + p.rothInPlanAnnual + p.otherInvestmentsAnnual;
    const savAnnual = p.savingsAnnual;
    const jointShare = jointAnnual * (shares[i] ?? 0);
    const expensesOnlyAnnual = p.fixedExpensesAnnual + p.discretionaryExpensesAnnual + jointShare;
    const taxesAnnual = r.total;
    const expAnnual = expensesOnlyAnnual + taxesAnnual;
    const netAnnual = Math.max(0, grossAnnual - invAnnual - savAnnual - expAnnual);
    return {
      p,
      r,
      grossAnnual,
      invAnnual,
      savAnnual,
      expensesOnlyAnnual,
      taxesAnnual,
      expAnnual,
      netAnnual,
    };
  });

  const fi = yearsToFI({
    currentValue: (assumptions?.current_investment_value_cents ?? 0) / 100,
    annualContribution: totalInvestmentsAnnual,
    returnRate: Number(assumptions?.expected_return_rate ?? 0.07),
    desiredAnnualIncome: (assumptions?.desired_retirement_income_cents_yearly ?? 0) / 100,
    withdrawalRate: Number(assumptions?.withdrawal_rate ?? 0.04),
  });

  // The what-if may be negative ("what if I invested less"). You can't invest less than
  // nothing, so the scenario contribution floors at zero — which also guarantees the
  // projected balance never goes negative.
  const extra = parseNumberString(whatIf);
  const hasScenario = extra !== 0;
  const scenarioContribution = Math.max(0, totalInvestmentsAnnual + extra);
  const scenarioClamped = totalInvestmentsAnnual + extra < 0;
  const fiWithExtra = hasScenario
    ? yearsToFI({
        currentValue: (assumptions?.current_investment_value_cents ?? 0) / 100,
        annualContribution: scenarioContribution,
        returnRate: Number(assumptions?.expected_return_rate ?? 0.07),
        desiredAnnualIncome: (assumptions?.desired_retirement_income_cents_yearly ?? 0) / 100,
        withdrawalRate: Number(assumptions?.withdrawal_rate ?? 0.04),
      })
    : null;

  const currentYear = new Date().getFullYear();
  // Drop scenarios that never reach the target so they don't distort the axis.
  const reachYears = [fi.years, fiWithExtra?.years].filter((y): y is number => y != null);
  const horizon = Math.min(
    60,
    Math.max(10, Math.ceil(reachYears.length ? Math.max(...reachYears) : 30)),
  );
  const chartData = buildGrowthSeries({
    currentValue: (assumptions?.current_investment_value_cents ?? 0) / 100,
    annualContribution: totalInvestmentsAnnual,
    scenarioContribution: hasScenario ? scenarioContribution : null,
    returnRate: Number(assumptions?.expected_return_rate ?? 0.07),
    horizon,
    baseYear: currentYear,
  });

  const scenarioColor = extra > 0 ? "var(--income)" : "var(--expense)";

  return (
    <div className="space-y-6">
      <section className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm">
            {filing === "mfj" ? "Married Filing Jointly" : "Single"} · Tax year {taxYear}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={masked}
          onClick={() => setMasked((v) => !v)}
        >
          {masked ? <Eye className="w-4 h-4 mr-1" /> : <EyeOff className="w-4 h-4 mr-1" />}
          {masked ? "Show amounts" : "Hide amounts"}
        </Button>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {people.map((p, i) => {
          const pp = perPerson[i];
          return (
            <Card key={p.id}>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <NameEditor initial={p.name} onSave={(name) => updM.mutate({ id: p.id, name })} />
                {p.position === 2 && (
                  <Button variant="ghost" size="sm" onClick={() => rmM.mutate()}>
                    <UserMinus className="w-4 h-4 mr-1" /> Remove
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Net / month
                    </div>
                    <div
                      className="text-lg font-semibold tabular-nums"
                      style={{ color: "var(--income)" }}
                    >
                      {money(centsFromDollars(pp.netAnnual / 12))}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Net / year
                    </div>
                    <div
                      className="text-lg font-semibold tabular-nums"
                      style={{ color: "var(--income)" }}
                    >
                      {money(centsFromDollars(pp.netAnnual))}
                    </div>
                  </div>
                </div>
                <PersonPie
                  expenses={pp.expensesOnlyAnnual / 12}
                  taxes={pp.taxesAnnual / 12}
                  investments={pp.invAnnual / 12}
                  savings={pp.savAnnual / 12}
                  net={pp.netAnnual / 12}
                  masked={masked}
                />
              </CardContent>
            </Card>
          );
        })}
        {people.length < 2 && (
          <Button variant="outline" onClick={() => addM.mutate()} className="h-full min-h-24">
            <UserPlus className="w-4 h-4 mr-1" /> Add second person
          </Button>
        )}
      </section>

      {people.length === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>Joint expense split</CardTitle>
            <CardDescription>Proportional to after-tax income.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 md:grid-cols-2">
            {people.map((p, i) => (
              <div key={p.id} className="flex justify-between border rounded-md px-3 py-2">
                <span>{p.name}</span>
                <span className="tabular-nums">
                  {(shares[i] * 100).toFixed(2)}%
                  {masked
                    ? ` · ${MASK}`
                    : ` · ${formatCurrency(centsFromDollars(((jointAnnualC / 100) * shares[i]) / 12))}/month · ${formatCurrency(centsFromDollars((jointAnnualC / 100) * shares[i]))}/year`}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Financial freedom</CardTitle>
          <CardDescription>Target nest egg = desired income ÷ withdrawal rate.</CardDescription>
        </CardHeader>
        {assumptions && (
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Current invested value
              </Label>
              <MaskedMoneyField
                masked={masked}
                cents={assumptions.current_investment_value_cents}
                onSave={(cents) => assumpM.mutate({ current_investment_value_cents: cents })}
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Desired retirement income (yearly)
              </Label>
              <MaskedMoneyField
                masked={masked}
                cents={assumptions.desired_retirement_income_cents_yearly}
                onSave={(cents) =>
                  assumpM.mutate({ desired_retirement_income_cents_yearly: cents })
                }
              />
            </div>
            <PctRow
              label="Expected annual return %"
              initial={Number(assumptions.expected_return_rate)}
              onSave={(v) => assumpM.mutate({ expected_return_rate: v })}
            />
            <div>
              <PctRow
                label="Withdrawal rate %"
                initial={Number(assumptions.withdrawal_rate)}
                onSave={(v) => assumpM.mutate({ withdrawal_rate: v })}
              />
              {!Number.isFinite(fi.target) && (
                <p className="text-xs text-destructive mt-1">
                  Set a rate above 0 to compute a target.
                </p>
              )}
            </div>
          </CardContent>
        )}
        <CardContent className="grid gap-2 sm:grid-cols-3 border-t pt-6">
          <Stat
            label="Target nest egg"
            value={Number.isFinite(fi.target) ? money(centsFromDollars(fi.target)) : "—"}
          />
          <Stat
            label="Time to freedom"
            value={
              fi.years == null
                ? "—"
                : fi.years === 0
                  ? "You're there"
                  : `${fi.years.toFixed(1)} years`
            }
          />
          <Stat
            label="Target date"
            value={
              fi.years == null || fi.years === 0
                ? "—"
                : isoDate(new Date(Date.now() + fi.years * 365.25 * 24 * 3600 * 1000))
            }
          />
        </CardContent>
        <CardContent className="border-t pt-4">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex-1 min-w-56">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                What if you invested more (or less) per year?
              </Label>
              {masked ? (
                <Input readOnly tabIndex={-1} value={MASK} className="text-right h-11" />
              ) : (
                <Input
                  inputMode="decimal"
                  value={whatIf}
                  onChange={(e) => setWhatIf(formatWithCommas(e.target.value))}
                  placeholder="0"
                  className="text-right h-11"
                />
              )}
              <p className="text-xs text-muted-foreground mt-1">
                You currently invest {money(centsFromDollars(totalInvestmentsAnnual))}/year. Use a
                minus sign to model investing less.
              </p>
            </div>
            {hasScenario && (
              <div className="flex-1 min-w-48">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  With {extra > 0 ? "more" : "less"}: time to freedom
                </div>
                <div
                  className="text-lg font-semibold tabular-nums"
                  style={{ color: scenarioColor }}
                >
                  {fiWithExtra?.years == null
                    ? "Never reaches target"
                    : fiWithExtra.years === 0
                      ? "You're there"
                      : `${fiWithExtra.years.toFixed(1)} years`}
                </div>
                <div className="text-xs text-muted-foreground">
                  {fiWithExtra?.years == null || fiWithExtra.years === 0
                    ? ""
                    : isoDate(new Date(Date.now() + fiWithExtra.years * 365.25 * 24 * 3600 * 1000))}
                </div>
                {scenarioClamped && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Capped at investing nothing — you only invest{" "}
                    {money(centsFromDollars(totalInvestmentsAnnual))}/year today.
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
        {chartData.length > 1 && Number.isFinite(fi.target) && (
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="year" className="text-xs" stroke="currentColor" />
                  <YAxis
                    tickFormatter={(v: number) =>
                      masked
                        ? "•••"
                        : v >= 1_000_000
                          ? `$${(v / 1_000_000).toFixed(1)}M`
                          : `$${Math.round(v / 1000)}k`
                    }
                    className="text-xs"
                    stroke="currentColor"
                  />
                  <Tooltip
                    formatter={(v: number) => money(centsFromDollars(v))}
                    labelFormatter={(v: number) => `Year ${v}`}
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }}
                  />
                  <ReferenceLine
                    y={fi.target}
                    stroke="var(--primary)"
                    strokeDasharray="4 4"
                    label={{
                      value: "Target",
                      position: "insideTopRight",
                      fill: "var(--primary)",
                      fontSize: 12,
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name="Current plan"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    dot={false}
                  />
                  {hasScenario && (
                    <Line
                      type="monotone"
                      dataKey="valueExtra"
                      name={extra > 0 ? "Investing more" : "Investing less"}
                      stroke={scenarioColor}
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}

function buildGrowthSeries({
  currentValue,
  annualContribution,
  scenarioContribution,
  returnRate,
  horizon,
  baseYear,
}: {
  currentValue: number;
  annualContribution: number;
  // Absolute $/yr for the scenario line, already floored at 0. Null omits the series.
  scenarioContribution: number | null;
  returnRate: number;
  horizon: number;
  baseYear: number;
}): Array<{ year: number; value: number; valueExtra?: number }> {
  const out: Array<{ year: number; value: number; valueExtra?: number }> = [
    {
      year: baseYear,
      value: currentValue,
      ...(scenarioContribution != null ? { valueExtra: currentValue } : {}),
    },
  ];
  let bal = currentValue;
  let balExtra = currentValue;
  for (let n = 1; n <= horizon; n++) {
    bal = bal * (1 + returnRate) + annualContribution;
    if (scenarioContribution != null) {
      balExtra = balExtra * (1 + returnRate) + scenarioContribution;
    }
    out.push({
      year: baseYear + n,
      value: bal,
      ...(scenarioContribution != null ? { valueExtra: balExtra } : {}),
    });
  }
  return out;
}

function NameEditor({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <Input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== initial && v.trim() && onSave(v.trim())}
      className="text-base font-semibold max-w-xs"
    />
  );
}

// A yearly money field that becomes a read-only placeholder while the mask is on, so the
// real value leaves the DOM entirely rather than just being visually obscured.
function MaskedMoneyField({
  masked,
  cents,
  onSave,
}: {
  masked: boolean;
  cents: number;
  onSave: (cents: number) => void;
}) {
  if (masked) {
    return (
      <Input
        readOnly
        tabIndex={-1}
        value={MASK}
        className="text-right h-11 text-base w-full min-w-0"
      />
    );
  }
  return (
    <MoneyInput single cents={cents} cadence="yearly" onChange={(next) => onSave(next.cents)} />
  );
}

function PctRow({
  label,
  initial,
  onSave,
}: {
  label: string;
  initial: number;
  onSave: (v: number) => void;
}) {
  const [v, setV] = useState(((Number(initial) || 0) * 100).toFixed(2));
  useEffect(() => setV(((Number(initial) || 0) * 100).toFixed(2)), [initial]);
  return (
    <div>
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      <Input
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = Number(v);
          const rounded = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
          setV(rounded.toFixed(2));
          onSave(rounded / 100);
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function isoDate(d: Date): string {
  return d.toLocaleDateString("en-CA");
}

function PersonPie({
  expenses,
  taxes,
  investments,
  savings,
  net,
  masked,
}: {
  expenses: number;
  taxes: number;
  investments: number;
  savings: number;
  net: number;
  masked: boolean;
}) {
  const data = [
    { name: "Taxes", value: Math.max(0, taxes), color: "var(--tax)" },
    { name: "Expenses", value: Math.max(0, expenses), color: "var(--expense)" },
    { name: "Investments", value: Math.max(0, investments), color: "var(--invest)" },
    { name: "Savings", value: Math.max(0, savings), color: "var(--savings)" },
    { name: "Net", value: Math.max(0, net), color: "var(--income)" },
  ].filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">
        Enter income to see allocation.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius="75%" innerRadius="0%">
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(v: number) =>
              masked
                ? MASK
                : `${formatCurrency(centsFromDollars(v))}/month (${formatCurrency(centsFromDollars(v * 12))}/year)`
            }
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }}
          />
          <Legend verticalAlign="bottom" iconType="circle" />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
