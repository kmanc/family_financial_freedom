import { createFileRoute } from "@tanstack/react-router";
import { useSnapshot } from "@/hooks/useFinance";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { LineItemsTable } from "@/components/LineItemsTable";
import { getTaxYearData } from "@/lib/tax-data";
import { useServerFn } from "@tanstack/react-start";
import { addLineItem, updateLineItem } from "@/lib/finance.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatCurrency, centsFromDollars } from "@/lib/money";
import { useEffect, useState } from "react";
import { ripcCapAnnualCents } from "@/lib/derive";

export const Route = createFileRoute("/_authenticated/investments")({ component: InvestmentsPage });

function InvestmentsPage() {
  const { data, isLoading } = useSnapshot();
  const qc = useQueryClient();
  const updFn = useServerFn(updateLineItem);
  const updM = useMutation({
    mutationFn: updFn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  const taxYear = data?.assumptions?.tax_year ?? new Date().getFullYear();

  // Auto-clamp any RIPC investment rows to their §415(c) cap.
  useEffect(() => {
    if (!data?.people) return;
    const isRipc = (name: string) => name.trim().toUpperCase() === "RIPC";
    for (const p of data.people) {
      const capAnnual = ripcCapAnnualCents(p, data.lineItems, taxYear);
      const ripcItems = data.lineItems.filter(
        (i) => i.person_id === p.id && i.category === "investment" && isRipc(i.name),
      );
      let remaining = capAnnual;
      for (const it of ripcItems) {
        const annual = it.cadence === "monthly" ? it.amount_cents * 12 : it.amount_cents;
        const allowed = Math.max(0, Math.min(annual, remaining));
        if (allowed !== annual) {
          const newCents =
            it.cadence === "monthly" ? Math.round(allowed / 12) : allowed;
          updM.mutate({ data: { id: it.id, amount_cents: newCents } });
        }
        remaining = Math.max(0, remaining - allowed);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.people, data?.lineItems, taxYear]);

  if (isLoading || !data?.people) return <div className="text-muted-foreground">Loading…</div>;
  const { people, lineItems } = data;
  const yr = getTaxYearData(taxYear);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Investments</h1>
        <p className="text-sm text-muted-foreground">
          Tax year {yr.year}: 401(k) limit {formatCurrency(centsFromDollars(yr.retirement.elective401kLimit))},
          §415(c) total {formatCurrency(centsFromDollars(yr.retirement.total415cLimit))}.
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          To log a <span className="font-medium text-foreground">Roth in-plan conversion</span>, add an
          investment named <code className="px-1 py-0.5 rounded bg-muted text-foreground">RIPC</code>.
          The §415(c) cap (minus 401(k) + employer match) is automatically enforced on any row named RIPC —
          if you enter a value that exceeds the cap it will be reduced.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {people.map((p) => {
          const mine = lineItems.filter((i) => i.person_id === p.id && i.category === "investment");
          const the401kRaw = mine.find((i) => (i.meta as { kind?: string } | null)?.kind === "401k");
          const the401k = the401kRaw
            ? {
                id: the401kRaw.id,
                meta: (the401kRaw.meta as Record<string, unknown>) ?? {},
                amount_cents: the401kRaw.amount_cents,
                cadence: the401kRaw.cadence,
              }
            : undefined;
          const other = mine.filter((i) => (i.meta as { kind?: string } | null)?.kind !== "401k");
          const isRipc = (n: string) => n.trim().toUpperCase() === "RIPC";
          const capAnnual = ripcCapAnnualCents(p, lineItems, taxYear);
          const ripcSumAnnual = other
            .filter((i) => isRipc(i.name))
            .reduce(
              (s, i) => s + (i.cadence === "monthly" ? i.amount_cents * 12 : i.amount_cents),
              0,
            );
          const ripcCapped = ripcSumAnnual >= capAnnual && capAnnual >= 0;
          const rowNote = (item: { name: string }) => {
            if (!isRipc(item.name)) return null;
            if (capAnnual === 0) return "§415(c) cap $0";
            return ripcCapped ? "Capped at §415(c) limit" : null;
          };
          const salaryAnnualCents =
            p.gross_income_cents_yearly && p.gross_income_cents_yearly > 0
              ? p.gross_income_cents_yearly
              : p.gross_income_cents_monthly * 12;
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>
                  Salary: {formatCurrency(centsFromDollars(salaryAnnualCents / 100))}/yr
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FourOhOneK
                  personId={p.id}
                  salaryAnnualCents={salaryAnnualCents}
                  the401k={the401k}
                  yrLimit={yr.retirement.elective401kLimit}
                />
                <div>
                  <Label className="text-xs uppercase tracking-wide text-muted-foreground mb-2 block">
                    Investments (name a row "RIPC" for Roth in-plan)
                  </Label>
                  <LineItemsTable
                    category="investment"
                    personId={p.id}
                    items={other}
                    namePlaceholder="e.g. Brokerage, HSA, RIPC"
                    emptyText="No other investments."
                    getRowNote={rowNote}
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function FourOhOneK({
  personId,
  salaryAnnualCents,
  the401k,
  yrLimit,
}: {
  personId: string;
  salaryAnnualCents: number;
  the401k?: { id: string; meta: Record<string, unknown>; amount_cents: number; cadence: "monthly" | "yearly" };
  yrLimit: number;
}) {
  const qc = useQueryClient();
  const add = useServerFn(addLineItem);
  const upd = useServerFn(updateLineItem);
  const inv = () => qc.invalidateQueries({ queryKey: ["snapshot"] });
  const addM = useMutation({ mutationFn: add, onSuccess: inv });
  const updM = useMutation({ mutationFn: upd, onSuccess: inv });

  const initialPct = the401k
    ? Number((the401k.meta as { percent?: number }).percent ?? 0) * 100
    : 0;
  const [pct, setPct] = useState(initialPct.toFixed(2));
  useEffect(() => setPct(initialPct.toFixed(2)), [initialPct]);

  const salaryDollars = salaryAnnualCents / 100;
  const contributionUncapped = (Number(pct) / 100) * salaryDollars;
  const contribution = Math.min(contributionUncapped, yrLimit);
  const capped = contributionUncapped > yrLimit + 0.5;

  function saveWithPct(percent: number) {
    const contribCents = Math.round(Math.min(percent * salaryDollars, yrLimit) * 100);
    const monthlyCents = Math.round(contribCents / 12);
    if (the401k) {
      updM.mutate({
        data: {
          id: the401k.id,
          amount_cents: monthlyCents,
          cadence: "monthly",
          meta: { kind: "401k", percent },
        },
      });
    } else {
      addM.mutate({
        data: {
          person_id: personId,
          category: "investment",
          name: "401(k)",
          amount_cents: monthlyCents,
          cadence: "monthly",
          meta: { kind: "401k", percent },
        },
      });
    }
  }

  return (
    <div className="border rounded-md p-3 space-y-2">
      <div className="flex justify-between items-center">
        <Label className="text-sm font-medium">401(k) — % of salary (pre-tax)</Label>
        {capped && <span className="text-xs text-destructive">Capped at IRS limit</span>}
      </div>
      <div className="flex gap-2 items-center">
        <Input
          inputMode="decimal"
          className="max-w-24 text-right h-11"
          value={pct}
          onChange={(e) => setPct(e.target.value)}
          onBlur={() => {
            const n = Number(pct);
            const rounded = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
            setPct(rounded.toFixed(2));
            saveWithPct(rounded / 100);
          }}
        />
        <span className="text-sm text-muted-foreground">
          = {formatCurrency(centsFromDollars(contribution))}/yr
        </span>
      </div>
    </div>
  );
}