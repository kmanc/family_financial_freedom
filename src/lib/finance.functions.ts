import { randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import type { SQLQueryBindings } from "bun:sqlite";
import { db } from "./db";
import { requireAuth } from "./auth";

type Household = { id: string; owner_id: string; created_at: string };
type Person = {
  id: string;
  household_id: string;
  name: string;
  position: number;
  gross_income_cents_monthly: number;
  gross_income_cents_yearly: number;
  state_tax_rate: number;
  employer_match_percent: number;
  employer_match_limit_percent: number;
  created_at: string;
};
type Assumptions = {
  household_id: string;
  current_investment_value_cents: number;
  expected_return_rate: number;
  desired_retirement_income_cents_yearly: number;
  withdrawal_rate: number;
  tax_year: number;
};
type LineItemRow = {
  id: string;
  household_id: string;
  person_id: string | null;
  category: string;
  name: string;
  amount_cents: number;
  cadence: "monthly" | "yearly";
  meta: string;
  created_at: string;
};

function parseLineItem(row: LineItemRow) {
  return { ...row, meta: JSON.parse(row.meta) };
}

// Ensure the signed-in user has a household + primary person + assumptions row.
export const ensureHousehold = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    let household = db
      .query("SELECT * FROM households WHERE owner_id = ?")
      .get(context.userId) as Household | null;
    if (!household) {
      const id = randomUUID();
      db.query("INSERT INTO households (id, owner_id) VALUES (?, ?)").run(id, context.userId);
      db.query(
        "INSERT INTO people (id, household_id, name, position) VALUES (?, ?, 'Person 1', 1)",
      ).run(randomUUID(), id);
      db.query("INSERT INTO assumptions (household_id) VALUES (?)").run(id);
      household = db.query("SELECT * FROM households WHERE id = ?").get(id) as Household;
    }
    return household;
  });

export const getSnapshot = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const household = db
      .query("SELECT * FROM households WHERE owner_id = ?")
      .get(context.userId) as Household | null;
    if (!household) {
      return {
        household: null,
        people: [] as Person[],
        lineItems: [] as ReturnType<typeof parseLineItem>[],
        assumptions: null as Assumptions | null,
      };
    }
    const people = db
      .query("SELECT * FROM people WHERE household_id = ? ORDER BY position")
      .all(household.id) as Person[];
    const lineItems = (
      db
        .query("SELECT * FROM line_items WHERE household_id = ? ORDER BY created_at")
        .all(household.id) as LineItemRow[]
    ).map(parseLineItem);
    const assumptions =
      (db.query("SELECT * FROM assumptions WHERE household_id = ?").get(household.id) as
        | Assumptions
        | undefined) ?? null;
    return { household, people, lineItems, assumptions };
  });

export const updatePerson = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      id: string;
      name?: string;
      gross_income_cents_monthly?: number;
      gross_income_cents_yearly?: number;
      state_tax_rate?: number;
      employer_match_percent?: number;
      employer_match_limit_percent?: number;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const entries = Object.entries(patch);
    if (entries.length === 0) return { ok: true };
    const setClause = entries.map(([k]) => `${k} = ?`).join(", ");
    const values = entries.map(([, v]) => v) as SQLQueryBindings[];
    // household_id ownership check: without it, any signed-in user could edit
    // another household's person row by guessing its id (no RLS backstop here).
    db.query(
      `UPDATE people SET ${setClause} WHERE id = ? AND household_id IN (SELECT id FROM households WHERE owner_id = ?)`,
    ).run(...values, id, context.userId);
    return { ok: true };
  });

export const addSecondPerson = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const household = db
      .query("SELECT id FROM households WHERE owner_id = ?")
      .get(context.userId) as { id: string } | null;
    if (!household) throw new Error("No household");
    db.query(
      "INSERT INTO people (id, household_id, name, position) VALUES (?, ?, 'Person 2', 2)",
    ).run(randomUUID(), household.id);
    return { ok: true };
  });

export const removeSecondPerson = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const household = db
      .query("SELECT id FROM households WHERE owner_id = ?")
      .get(context.userId) as { id: string } | null;
    if (!household) throw new Error("No household");
    db.query("DELETE FROM people WHERE household_id = ? AND position = 2").run(household.id);
    return { ok: true };
  });

export const addLineItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      person_id: string | null;
      category: string;
      name: string;
      amount_cents: number;
      cadence: "monthly" | "yearly";
      meta?: Record<string, unknown>;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const household = db
      .query("SELECT id FROM households WHERE owner_id = ?")
      .get(context.userId) as { id: string } | null;
    if (!household) throw new Error("No household");
    const id = randomUUID();
    db.query(
      "INSERT INTO line_items (id, household_id, person_id, category, name, amount_cents, cadence, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      household.id,
      data.person_id,
      data.category,
      data.name,
      data.amount_cents,
      data.cadence,
      JSON.stringify(data.meta ?? {}),
    );
    const row = db.query("SELECT * FROM line_items WHERE id = ?").get(id) as LineItemRow;
    return parseLineItem(row);
  });

export const updateLineItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      id: string;
      name?: string;
      amount_cents?: number;
      cadence?: "monthly" | "yearly";
      meta?: Record<string, unknown>;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const patched: Record<string, unknown> = { ...patch };
    if ("meta" in patched) patched.meta = JSON.stringify(patched.meta);
    const entries = Object.entries(patched);
    if (entries.length === 0) return { ok: true };
    const setClause = entries.map(([k]) => `${k} = ?`).join(", ");
    const values = entries.map(([, v]) => v) as SQLQueryBindings[];
    // household_id ownership check: same rationale as updatePerson above.
    db.query(
      `UPDATE line_items SET ${setClause} WHERE id = ? AND household_id IN (SELECT id FROM households WHERE owner_id = ?)`,
    ).run(...values, id, context.userId);
    return { ok: true };
  });

export const deleteLineItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    // household_id ownership check: same rationale as updatePerson above.
    db.query(
      "DELETE FROM line_items WHERE id = ? AND household_id IN (SELECT id FROM households WHERE owner_id = ?)",
    ).run(data.id, context.userId);
    return { ok: true };
  });

export const updateAssumptions = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      current_investment_value_cents?: number;
      expected_return_rate?: number;
      desired_retirement_income_cents_yearly?: number;
      withdrawal_rate?: number;
      tax_year?: number;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const household = db
      .query("SELECT id FROM households WHERE owner_id = ?")
      .get(context.userId) as { id: string } | null;
    if (!household) throw new Error("No household");
    const entries = Object.entries(data);
    if (entries.length === 0) return { ok: true };
    const setClause = entries.map(([k]) => `${k} = ?`).join(", ");
    const values = entries.map(([, v]) => v) as SQLQueryBindings[];
    db.query(`UPDATE assumptions SET ${setClause} WHERE household_id = ?`).run(
      ...values,
      household.id,
    );
    return { ok: true };
  });

type ImportPerson = {
  id?: string;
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
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      people: ImportPerson[];
      lineItems: ImportLineItem[];
      assumptions?: ImportAssumptions | null;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const runImport = db.transaction(() => {
      let household = db
        .query("SELECT id FROM households WHERE owner_id = ?")
        .get(context.userId) as { id: string } | null;
      if (!household) {
        const id = randomUUID();
        db.query("INSERT INTO households (id, owner_id) VALUES (?, ?)").run(id, context.userId);
        household = { id };
      }
      const hid = household.id;

      // Wipe existing data (cascade order: line_items -> people; assumptions upsert)
      db.query("DELETE FROM line_items WHERE household_id = ?").run(hid);
      db.query("DELETE FROM people WHERE household_id = ?").run(hid);

      // Insert people, keep mapping oldPosition -> newId
      const posToId = new Map<number, string>();
      for (const p of data.people) {
        const newId = randomUUID();
        posToId.set(p.position, newId);
        db.query(
          `INSERT INTO people (id, household_id, name, position, gross_income_cents_monthly, gross_income_cents_yearly, state_tax_rate, employer_match_percent, employer_match_limit_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          newId,
          hid,
          p.name,
          p.position,
          p.gross_income_cents_monthly ?? 0,
          p.gross_income_cents_yearly ?? 0,
          p.state_tax_rate ?? 0,
          p.employer_match_percent ?? 0,
          p.employer_match_limit_percent ?? 0,
        );
      }

      // Remap line items via person position (source of truth in export)
      const srcIdToPos = new Map<string, number>();
      for (const p of data.people) {
        if (p.id) srcIdToPos.set(p.id, p.position);
      }
      for (const it of data.lineItems) {
        let newPid: string | null = null;
        if (it.person_id) {
          const pos = srcIdToPos.get(it.person_id);
          newPid = pos != null ? (posToId.get(pos) ?? null) : null;
        }
        db.query(
          `INSERT INTO line_items (id, household_id, person_id, category, name, amount_cents, cadence, meta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          randomUUID(),
          hid,
          newPid,
          it.category,
          it.name,
          it.amount_cents,
          it.cadence,
          JSON.stringify(it.meta ?? {}),
        );
      }

      // Assumptions upsert
      if (data.assumptions) {
        const existing = db
          .query("SELECT household_id FROM assumptions WHERE household_id = ?")
          .get(hid);
        if (!existing) db.query("INSERT INTO assumptions (household_id) VALUES (?)").run(hid);
        const entries = Object.entries(data.assumptions);
        if (entries.length > 0) {
          const setClause = entries.map(([k]) => `${k} = ?`).join(", ");
          const values = entries.map(([, v]) => v) as SQLQueryBindings[];
          db.query(`UPDATE assumptions SET ${setClause} WHERE household_id = ?`).run(
            ...values,
            hid,
          );
        }
      }
    });

    runImport();
    return { ok: true };
  });
