import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Ensure the signed-in user has a household + primary person + assumptions row.
export const ensureHousehold = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    // Try to fetch existing
    let { data: household } = await supabase
      .from("households")
      .select("*")
      .eq("owner_id", userId)
      .maybeSingle();
    if (!household) {
      const ins = await supabase
        .from("households")
        .insert({ owner_id: userId })
        .select()
        .single();
      if (ins.error) throw new Error(ins.error.message);
      household = ins.data;
      await supabase.from("people").insert({
        household_id: household.id,
        name: "Person 1",
        position: 1,
      });
      await supabase
        .from("assumptions")
        .insert({ household_id: household.id });
    }
    return household;
  });

export const getSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: household } = await supabase
      .from("households")
      .select("*")
      .eq("owner_id", userId)
      .maybeSingle();
    if (!household) return { household: null, people: [], lineItems: [], assumptions: null };
    const [{ data: people }, { data: lineItems }, { data: assumptions }] = await Promise.all([
      supabase.from("people").select("*").eq("household_id", household.id).order("position"),
      supabase.from("line_items").select("*").eq("household_id", household.id).order("created_at"),
      supabase.from("assumptions").select("*").eq("household_id", household.id).maybeSingle(),
    ]);
    return { household, people: people ?? [], lineItems: lineItems ?? [], assumptions };
  });

export const updatePerson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    id: string;
    name?: string;
    gross_income_cents_monthly?: number;
    gross_income_cents_yearly?: number;
    state_tax_rate?: number;
    employer_match_percent?: number;
    employer_match_limit_percent?: number;
  }) => d)
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("people").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addSecondPerson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: household } = await supabase
      .from("households")
      .select("id")
      .eq("owner_id", userId)
      .single();
    if (!household) throw new Error("No household");
    const { error } = await supabase
      .from("people")
      .insert({ household_id: household.id, name: "Person 2", position: 2 });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeSecondPerson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: household } = await supabase
      .from("households")
      .select("id")
      .eq("owner_id", userId)
      .single();
    if (!household) throw new Error("No household");
    const { error } = await supabase
      .from("people")
      .delete()
      .eq("household_id", household.id)
      .eq("position", 2);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addLineItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    person_id: string | null;
    category: string;
    name: string;
    amount_cents: number;
    cadence: "monthly" | "yearly";
    meta?: Record<string, unknown>;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: household } = await supabase
      .from("households")
      .select("id")
      .eq("owner_id", userId)
      .single();
    if (!household) throw new Error("No household");
    const { error, data: row } = await supabase
      .from("line_items")
      .insert({
        household_id: household.id,
        person_id: data.person_id,
        category: data.category as never,
        name: data.name,
        amount_cents: data.amount_cents,
        cadence: data.cadence,
        meta: (data.meta ?? {}) as never,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateLineItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    id: string;
    name?: string;
    amount_cents?: number;
    cadence?: "monthly" | "yearly";
    meta?: Record<string, unknown>;
  }) => d)
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("line_items").update(patch as never).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteLineItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("line_items").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateAssumptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    current_investment_value_cents?: number;
    expected_return_rate?: number;
    desired_retirement_income_cents_yearly?: number;
    withdrawal_rate?: number;
    tax_year?: number;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: household } = await supabase
      .from("households")
      .select("id")
      .eq("owner_id", userId)
      .single();
    if (!household) throw new Error("No household");
    const { error } = await supabase
      .from("assumptions")
      .update(data)
      .eq("household_id", household.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

type ImportPerson = {
  name: string;
  position: number;
  gross_income_cents_monthly?: number;
  gross_income_cents_yearly?: number;
  state_tax_rate?: number;
  employer_match_percent?: number;
  employer_match_limit_percent?: number;
};
type ImportLineItem = {
  person_id: string | null;
  category: string;
  name: string;
  amount_cents: number;
  cadence: "monthly" | "yearly";
  meta?: unknown;
};
type ImportAssumptions = {
  current_investment_value_cents?: number;
  expected_return_rate?: number;
  desired_retirement_income_cents_yearly?: number;
  withdrawal_rate?: number;
  tax_year?: number;
};

export const importSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    people: ImportPerson[];
    lineItems: ImportLineItem[];
    assumptions?: ImportAssumptions | null;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    let { data: household } = await supabase
      .from("households")
      .select("id")
      .eq("owner_id", userId)
      .maybeSingle();
    if (!household) {
      const ins = await supabase
        .from("households")
        .insert({ owner_id: userId })
        .select("id")
        .single();
      if (ins.error) throw new Error(ins.error.message);
      household = ins.data;
    }
    const hid = household.id;

    // Wipe existing data (cascade order: line_items -> people; assumptions upsert)
    const delLI = await supabase.from("line_items").delete().eq("household_id", hid);
    if (delLI.error) throw new Error(delLI.error.message);
    const delP = await supabase.from("people").delete().eq("household_id", hid);
    if (delP.error) throw new Error(delP.error.message);

    // Insert people, keep mapping oldId -> newId based on position
    const peopleRows = data.people.map((p) => ({
      household_id: hid,
      name: p.name,
      position: p.position,
      gross_income_cents_monthly: p.gross_income_cents_monthly ?? 0,
      gross_income_cents_yearly: p.gross_income_cents_yearly ?? 0,
      state_tax_rate: p.state_tax_rate ?? 0,
      employer_match_percent: p.employer_match_percent ?? 0,
      employer_match_limit_percent: p.employer_match_limit_percent ?? 0,
    }));
    const insP = await supabase.from("people").insert(peopleRows).select("id, position");
    if (insP.error) throw new Error(insP.error.message);
    const posToId = new Map<number, string>();
    for (const row of insP.data ?? []) posToId.set(row.position, row.id);

    // Remap line items via person position (source of truth in export)
    // Group source people by id -> position
    const srcIdToPos = new Map<string | null, number | null>();
    for (const p of data.people as (ImportPerson & { id?: string })[]) {
      if (p.id) srcIdToPos.set(p.id, p.position);
    }
    const liRows = data.lineItems.map((it) => {
      let newPid: string | null = null;
      if (it.person_id) {
        const pos = srcIdToPos.get(it.person_id) ?? null;
        newPid = pos != null ? (posToId.get(pos) ?? null) : null;
      }
      return {
        household_id: hid,
        person_id: newPid,
        category: it.category as never,
        name: it.name,
        amount_cents: it.amount_cents,
        cadence: it.cadence,
        meta: (it.meta ?? {}) as never,
      };
    });
    if (liRows.length > 0) {
      const insLI = await supabase.from("line_items").insert(liRows);
      if (insLI.error) throw new Error(insLI.error.message);
    }

    // Assumptions upsert
    if (data.assumptions) {
      const existing = await supabase
        .from("assumptions")
        .select("household_id")
        .eq("household_id", hid)
        .maybeSingle();
      if (existing.data) {
        const upd = await supabase
          .from("assumptions")
          .update(data.assumptions)
          .eq("household_id", hid);
        if (upd.error) throw new Error(upd.error.message);
      } else {
        const insA = await supabase
          .from("assumptions")
          .insert({ household_id: hid, ...data.assumptions });
        if (insA.error) throw new Error(insA.error.message);
      }
    }

    return { ok: true };
  });