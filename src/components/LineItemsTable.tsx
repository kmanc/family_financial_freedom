import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { MoneyInput } from "./MoneyInput";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { addLineItem, updateLineItem, deleteLineItem } from "@/lib/finance.functions";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export interface LineItem {
  id: string;
  person_id: string | null;
  category: string;
  name: string;
  amount_cents: number;
  cadence: "monthly" | "yearly";
  meta: unknown;
}

export function LineItemsTable({
  category,
  personId,
  items,
  namePlaceholder = "Name",
  emptyText = "No items yet.",
  include401kToggle = false,
}: {
  category: string;
  personId: string | null;
  items: LineItem[];
  namePlaceholder?: string;
  emptyText?: string;
  include401kToggle?: boolean;
}) {
  const qc = useQueryClient();
  const add = useServerFn(addLineItem);
  const update = useServerFn(updateLineItem);
  const del = useServerFn(deleteLineItem);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["snapshot"] });

  const addM = useMutation({
    mutationFn: (v: { name: string }) =>
      add({
        data: {
          person_id: personId,
          category,
          name: v.name || "New item",
          amount_cents: 0,
          cadence: "monthly",
        },
      }),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });
  const updM = useMutation({ mutationFn: update, onSuccess: invalidate });
  const delM = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: invalidate,
  });

  const [newName, setNewName] = useState("");

  return (
    <div className="rounded-md border overflow-hidden w-full min-w-0">
      <div className="divide-y">
        <div className="px-3 py-2 flex gap-2 items-center bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground min-w-0">
          {include401kToggle && (
            <div
              className="w-8 shrink-0 text-center"
              title="Include this row's amount in 401(k) / RIPC eligible wages"
            >
              401k
            </div>
          )}
          <div className="flex-1 min-w-0">Name</div>
          <div className="flex gap-2 shrink-0">
            <div className="w-24 text-right pr-2">Monthly</div>
            <div className="w-24 text-right pr-2">Yearly</div>
          </div>
          <div className="w-8 shrink-0" />
        </div>
        {items.length === 0 && (
          <div className="px-4 py-6 text-sm text-muted-foreground text-center">{emptyText}</div>
        )}
        {items.map((it, i) => (
          <div
            key={it.id}
            style={i % 2 === 1 ? { backgroundColor: "var(--row-alt)" } : undefined}
            className={i % 2 === 0 ? "bg-background" : ""}
          >
            <LineRow
              item={it}
              onSave={(v) => updM.mutate({ data: v })}
              onDelete={() => delM.mutate(it.id)}
              include401kToggle={include401kToggle}
            />
          </div>
        ))}
        <div className="px-3 py-3 flex gap-2 items-center bg-muted/20 min-w-0">
          {include401kToggle && <div className="w-8 shrink-0" />}
          <Input
            placeholder={namePlaceholder}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 min-w-0"
          />
          <Button
            size="sm"
            onClick={() => {
              addM.mutate({ name: newName });
              setNewName("");
            }}
            disabled={addM.isPending}
          >
            <Plus className="w-4 h-4 mr-1" /> Add
          </Button>
        </div>
      </div>
    </div>
  );
}

function LineRow({
  item,
  onSave,
  onDelete,
  include401kToggle = false,
}: {
  item: LineItem;
  onSave: (v: {
    id: string;
    name?: string;
    amount_cents?: number;
    cadence?: "monthly" | "yearly";
    meta?: Record<string, unknown>;
  }) => void;
  onDelete: () => void;
  include401kToggle?: boolean;
}) {
  const [name, setName] = useState(item.name);
  const meta = (item.meta as Record<string, unknown> | null) ?? {};
  const count401k = meta.count401k === true;
  return (
    <div className="px-3 py-3 flex gap-2 items-center min-w-0">
      {include401kToggle && (
        <div
          className="w-8 shrink-0 flex justify-center"
          title="Include in 401(k) / RIPC eligible wages"
        >
          <Checkbox
            checked={count401k}
            onCheckedChange={(checked) =>
              onSave({ id: item.id, meta: { ...meta, count401k: checked === true } })
            }
          />
        </div>
      )}
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name !== item.name && onSave({ id: item.id, name })}
        className="flex-1 min-w-0 h-11"
      />
      <MoneyInput
        cents={item.amount_cents}
        cadence={item.cadence}
        onChange={({ cents, cadence }) => onSave({ id: item.id, amount_cents: cents, cadence })}
      />
      <Button variant="ghost" size="icon" className="shrink-0 h-9 w-9" onClick={onDelete}>
        <Trash2 className="w-4 h-4" />
      </Button>
    </div>
  );
}
