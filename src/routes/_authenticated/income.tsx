import { createFileRoute } from "@tanstack/react-router";
import { useSnapshot } from "@/hooks/useFinance";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { LineItemsTable } from "@/components/LineItemsTable";
import { MoneyInput } from "@/components/MoneyInput";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useServerFn } from "@tanstack/react-start";
import { updatePerson } from "@/lib/finance.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/_authenticated/income")({ component: IncomePage });

function IncomePage() {
  const { data, isLoading } = useSnapshot();
  const qc = useQueryClient();
  const upd = useServerFn(updatePerson);
  const updM = useMutation({
    mutationFn: (v: Parameters<typeof upd>[0]["data"]) => upd({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });
  if (isLoading || !data?.people) return <div className="text-muted-foreground">Loading…</div>;
  const { people, lineItems } = data;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Income</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {people.map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <CardTitle>{p.name}</CardTitle>
              <CardDescription>Base salary + any extra earnings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Base salary
                </Label>
                <MoneyInput
                  showLabels
                  cents={
                    p.gross_income_cents_yearly && p.gross_income_cents_yearly > 0
                      ? p.gross_income_cents_yearly
                      : p.gross_income_cents_monthly * 12
                  }
                  cadence="yearly"
                  onChange={({ cents, cadence }) => {
                    const yearly = cadence === "yearly" ? cents : cents * 12;
                    updM.mutate({
                      id: p.id,
                      gross_income_cents_yearly: yearly,
                      gross_income_cents_monthly: Math.round(yearly / 12),
                    });
                  }}
                />
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Extra income
                </Label>
                <p className="text-xs text-muted-foreground mb-1">
                  Check a row to count it toward 401(k) / RIPC eligible wages.
                </p>
                <LineItemsTable
                  category="income_extra"
                  personId={p.id}
                  items={lineItems.filter(
                    (i) => i.person_id === p.id && i.category === "income_extra",
                  )}
                  namePlaceholder="e.g. Side gig"
                  emptyText="No extra income."
                  include401kToggle
                />
              </div>
              <PersonMisc
                p={p}
                onSaveMatch={(pct) =>
                  updM.mutate({
                    id: p.id,
                    employer_match_percent: pct,
                    employer_match_limit_percent: pct,
                  })
                }
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function PersonMisc({
  p,
  onSaveMatch,
}: {
  p: { employer_match_percent: number };
  onSaveMatch: (pct: number) => void;
}) {
  const [matchPct, setMatchPct] = useState(
    ((Number(p.employer_match_percent) || 0) * 100).toFixed(2),
  );
  useEffect(
    () => setMatchPct(((Number(p.employer_match_percent) || 0) * 100).toFixed(2)),
    [p.employer_match_percent],
  );
  return (
    <div className="grid grid-cols-1 gap-2 pt-2 border-t">
      <div>
        <Label className="text-xs">Employer 401(k) match % of salary</Label>
        <Input
          inputMode="decimal"
          value={matchPct}
          onChange={(e) => setMatchPct(e.target.value)}
          onBlur={() => {
            const n = Number(matchPct);
            const rounded = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
            setMatchPct(rounded.toFixed(2));
            onSaveMatch(rounded / 100);
          }}
        />
      </div>
    </div>
  );
}
