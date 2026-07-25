import { createFileRoute } from "@tanstack/react-router";
import { useSnapshot } from "@/hooks/useFinance";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { buildPersonSnapshots } from "@/lib/derive";
import { computePersonTaxes } from "@/lib/calculations";
import { formatCurrency, centsFromDollars } from "@/lib/money";
import { AVAILABLE_TAX_YEARS } from "@/lib/tax-data";
import { useServerFn } from "@tanstack/react-start";
import { updateAssumptions, updatePerson } from "@/lib/finance.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/taxes")({ component: TaxesPage });

function TaxesPage() {
  const { data, isLoading } = useSnapshot();
  const qc = useQueryClient();
  const upd = useServerFn(updateAssumptions);
  const updPersonFn = useServerFn(updatePerson);
  const updM = useMutation({
    mutationFn: (year: number) => upd({ data: { tax_year: year } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  const updPersonM = useMutation({
    mutationFn: (v: { id: string; state_tax_rate: number }) => updPersonFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });

  if (isLoading || !data?.people) return <div className="text-muted-foreground">Loading…</div>;
  const { people, lineItems, assumptions } = data;
  const snaps = buildPersonSnapshots(people, lineItems);
  const taxYear = assumptions?.tax_year ?? new Date().getFullYear();
  const { results, filing, data: yr } = computePersonTaxes(snaps, taxYear);
  const totalGross = snaps.reduce((s, p) => s + p.grossAnnual + p.extraIncomeAnnual, 0);
  const totalFederal = results.reduce((s, r) => s + r.federal, 0);
  const effectiveFedRate = totalGross > 0 ? (totalFederal / totalGross) * 100 : 0;
  const brackets = filing === "mfj" ? yr.brackets.mfj : yr.brackets.single;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Taxes</h1>
          <p className="text-sm text-muted-foreground">
            {filing === "mfj" ? "Married Filing Jointly" : "Single"} · Standard deduction{" "}
            {formatCurrency(
              centsFromDollars(
                filing === "mfj" ? yr.standardDeduction.mfj : yr.standardDeduction.single,
              ),
            )}{" "}
            · Data source: bundled ({yr.year})
          </p>
          <p className="text-sm mt-1">
            <span className="text-muted-foreground">Effective federal tax rate:</span>{" "}
            <span className="font-semibold tabular-nums">{effectiveFedRate.toFixed(2)}%</span>
          </p>
        </div>
        <Select value={String(taxYear)} onValueChange={(v) => updM.mutate(Number(v))}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AVAILABLE_TAX_YEARS.map((y) => (
              <SelectItem key={y} value={String(y)}>
                Tax year {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {people.map((p, i) => {
          const r = results[i];
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>
                  Federal, Social Security, and Medicare auto-computed from income & 401(k).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <StateRateInput
                  initial={Number(p.state_tax_rate)}
                  onSave={(rate) => updPersonM.mutate({ id: p.id, state_tax_rate: rate })}
                />
                <Row label="Federal" value={r.federal} />
                <Row label="Social Security" value={r.socialSecurity} />
                <Row label="Medicare" value={r.medicare} />
                {r.additionalMedicare > 0 && (
                  <Row label="Additional Medicare (0.9%)" value={r.additionalMedicare} />
                )}
                <Row
                  label={`State (${(Number(p.state_tax_rate) * 100).toFixed(2)}%)`}
                  value={r.state}
                />
                <div className="border-t pt-2 mt-2 flex justify-between font-medium">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {formatCurrency(centsFromDollars(r.total))}/year
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Net (after tax + 401k)</span>
                  <span className="tabular-nums">
                    {formatCurrency(centsFromDollars(r.netIncome))}/year
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="flex justify-center pt-4">
        <Card className="w-full max-w-xl">
          <CardHeader className="text-center">
            <CardTitle>
              {filing === "mfj" ? "Married Filing Jointly" : "Single"} · {yr.year} federal brackets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-hidden">
              <div className="grid grid-cols-2 bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground px-4 py-2">
                <div>Taxable income</div>
                <div className="text-right">Rate</div>
              </div>
              {brackets.map((b, idx) => {
                const prev = idx === 0 ? 0 : (brackets[idx - 1].upTo ?? 0);
                const range =
                  b.upTo == null
                    ? `Over ${formatCurrency(centsFromDollars(prev))}`
                    : `${formatCurrency(centsFromDollars(prev))} – ${formatCurrency(centsFromDollars(b.upTo))}`;
                return (
                  <div
                    key={idx}
                    className={`grid grid-cols-2 px-4 py-2 text-sm ${idx % 2 === 0 ? "bg-background" : "bg-muted/30"}`}
                  >
                    <div className="tabular-nums">{range}</div>
                    <div className="text-right tabular-nums font-medium">
                      {(b.rate * 100).toFixed(2)}%
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{formatCurrency(centsFromDollars(value))}/year</span>
    </div>
  );
}

function StateRateInput({ initial, onSave }: { initial: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(((Number(initial) || 0) * 100).toFixed(2));
  useEffect(() => setV(((Number(initial) || 0) * 100).toFixed(2)), [initial]);
  return (
    <div className="flex items-center gap-2 pb-3 mb-2 border-b">
      <Label className="text-xs whitespace-nowrap">State tax %</Label>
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
        className="h-9 max-w-28 text-right"
      />
    </div>
  );
}
