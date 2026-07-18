import { createFileRoute } from "@tanstack/react-router";
import { useSnapshot } from "@/hooks/useFinance";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/MoneyInput";
import { useServerFn } from "@tanstack/react-start";
import { updateAssumptions } from "@/lib/finance.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/_authenticated/assumptions")({ component: AssumptionsPage });

function AssumptionsPage() {
  const { data, isLoading } = useSnapshot();
  const qc = useQueryClient();
  const upd = useServerFn(updateAssumptions);
  const updM = useMutation({
    mutationFn: (v: Parameters<typeof upd>[0]["data"]) => upd({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["snapshot"] }),
  });

  if (isLoading || !data?.assumptions) return <div className="text-muted-foreground">Loading…</div>;
  const a = data.assumptions;

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Freedom</h1>
      <Card>
        <CardHeader>
          <CardTitle>Financial freedom inputs</CardTitle>
          <CardDescription>Used to compute time to freedom.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Current invested value</Label>
            <MoneyInput
              single
              cents={a.current_investment_value_cents}
              cadence="yearly"
              onChange={({ cents }) => updM.mutate({ current_investment_value_cents: cents })}
            />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Desired retirement income (yearly)
            </Label>
            <MoneyInput
              single
              cents={a.desired_retirement_income_cents_yearly}
              cadence="yearly"
              onChange={({ cents }) =>
                updM.mutate({ desired_retirement_income_cents_yearly: cents })
              }
            />
          </div>
          <PctRow
            label="Expected annual return %"
            initial={Number(a.expected_return_rate)}
            onSave={(v) => updM.mutate({ expected_return_rate: v })}
          />
          <PctRow
            label="Withdrawal rate %"
            initial={Number(a.withdrawal_rate)}
            onSave={(v) => updM.mutate({ withdrawal_rate: v })}
          />
        </CardContent>
      </Card>
    </div>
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