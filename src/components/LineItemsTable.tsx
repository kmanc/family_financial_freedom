import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  getRowNote,
}: {
  category: string;
  personId: string | null;
  items: LineItem[];
  namePlaceholder?: string;
  emptyText?: string;
  getRowNote?: (item: LineItem) => string | null;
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
  const delM = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: invalidate });

  const [newName, setNewName] = useState("");

  return (
    <div className="rounded-md border overflow-hidden w-full min-w-0">
      <div className="divide-y">
        <div className="px-3 py-2 flex gap-2 items-center bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground min-w-0">
          <div className="w-32 shrink-0">Name</div>
          <div className="flex-1 flex gap-2 min-w-0">
            <div className="flex-1 text-right pr-2">Monthly</div>
            <div className="flex-1 text-right pr-2">Yearly</div>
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
              yearlyNote={getRowNote?.(it) ?? null}
            />
          </div>
        ))}
        <div className="px-3 py-3 flex gap-2 items-center bg-muted/20 min-w-0">
          <Input
            placeholder={namePlaceholder}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-32 shrink-0"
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
  yearlyNote,
}: {
  item: LineItem;
  onSave: (v: { id: string; name?: string; amount_cents?: number; cadence?: "monthly" | "yearly" }) => void;
  onDelete: () => void;
  yearlyNote?: string | null;
}) {
  const [name, setName] = useState(item.name);
  return (
    <div className="px-3 py-3 flex gap-2 items-center min-w-0">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name !== item.name && onSave({ id: item.id, name })}
        className="w-32 shrink-0 h-11"
      />
      <div className="flex-1 min-w-0">
        <MoneyInput
          cents={item.amount_cents}
          cadence={item.cadence}
          onChange={({ cents, cadence }) => onSave({ id: item.id, amount_cents: cents, cadence })}
          yearlyNote={yearlyNote ?? null}
        />
      </div>
      <Button variant="ghost" size="icon" className="shrink-0 h-9 w-9" onClick={onDelete}>
        <Trash2 className="w-4 h-4" />
      </Button>
    </div>
  );
}