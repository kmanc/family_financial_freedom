import { Input } from "@/components/ui/input";
import { useState, useEffect } from "react";
import {
  dollarsFromCents,
  centsFromDollars,
  formatWithCommas,
  parseNumberString,
} from "@/lib/money";

const fmt = (cents: number) => formatWithCommas(String(dollarsFromCents(cents)));

export function MoneyInput({
  cents,
  cadence,
  onChange,
  single = false,
  showLabels = false,
}: {
  cents: number;
  cadence: "monthly" | "yearly";
  onChange: (next: { cents: number; cadence: "monthly" | "yearly" }) => void;
  single?: boolean;
  showLabels?: boolean;
}) {
  const monthlyCents = cadence === "monthly" ? cents : Math.round(cents / 12);
  const yearlyCents = cadence === "yearly" ? cents : cents * 12;
  const [m, setM] = useState(fmt(monthlyCents));
  const [y, setY] = useState(fmt(yearlyCents));
  const [s, setS] = useState(fmt(cents));

  useEffect(() => {
    setM(fmt(monthlyCents));
    setY(fmt(yearlyCents));
  }, [monthlyCents, yearlyCents]);
  useEffect(() => setS(fmt(cents)), [cents]);

  if (single) {
    return (
      <Input
        inputMode="decimal"
        value={s}
        onChange={(e) => setS(formatWithCommas(e.target.value))}
        onBlur={() => onChange({ cents: centsFromDollars(parseNumberString(s)), cadence })}
        className="text-right h-11 text-base w-full min-w-0"
      />
    );
  }

  return (
    <div className="flex gap-2 shrink-0">
      <div className="w-24 shrink-0">
        {showLabels && (
          <span className="block text-xs text-muted-foreground mb-1">Monthly</span>
        )}
        <Input
          inputMode="decimal"
          value={m}
          onChange={(e) => setM(formatWithCommas(e.target.value))}
          onBlur={() =>
            onChange({ cents: centsFromDollars(parseNumberString(m)), cadence: "monthly" })
          }
          placeholder="Monthly"
          className="text-right h-11 text-base w-24"
        />
      </div>
      <div className="w-24 shrink-0">
        {showLabels && (
          <span className="block text-xs text-muted-foreground mb-1">Yearly</span>
        )}
        <Input
          inputMode="decimal"
          value={y}
          onChange={(e) => setY(formatWithCommas(e.target.value))}
          onBlur={() =>
            onChange({ cents: centsFromDollars(parseNumberString(y)), cadence: "yearly" })
          }
          placeholder="Yearly"
          className="text-right h-11 text-base w-24"
        />
      </div>
    </div>
  );
}