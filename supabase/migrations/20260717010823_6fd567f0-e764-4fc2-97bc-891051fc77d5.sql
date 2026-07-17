
-- ENUMS
CREATE TYPE public.line_category AS ENUM (
  'income_extra',
  'investment',
  'saving',
  'fixed_expense',
  'joint_expense',
  'discretionary_expense'
);

CREATE TYPE public.cadence AS ENUM ('monthly', 'yearly');

-- HOUSEHOLDS
CREATE TABLE public.households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.households TO authenticated;
GRANT ALL ON public.households TO service_role;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own household" ON public.households
  FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- PEOPLE
CREATE TABLE public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Person',
  position SMALLINT NOT NULL CHECK (position IN (1,2)),
  gross_income_cents_monthly BIGINT NOT NULL DEFAULT 0,
  state_tax_rate NUMERIC(6,4) NOT NULL DEFAULT 0,  -- e.g. 0.05 for 5%
  employer_match_percent NUMERIC(6,4) NOT NULL DEFAULT 0,  -- e.g. 0.05 = matches up to 5% of salary
  employer_match_limit_percent NUMERIC(6,4) NOT NULL DEFAULT 0, -- cap of employee contribution being matched
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(household_id, position)
);
CREATE INDEX ON public.people(household_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.people TO authenticated;
GRANT ALL ON public.people TO service_role;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own people" ON public.people
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  );

-- LINE ITEMS
CREATE TABLE public.line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  person_id UUID REFERENCES public.people(id) ON DELETE CASCADE, -- null = joint
  category public.line_category NOT NULL,
  name TEXT NOT NULL,
  amount_cents BIGINT NOT NULL DEFAULT 0,
  cadence public.cadence NOT NULL DEFAULT 'monthly',
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.line_items(household_id, category);
CREATE INDEX ON public.line_items(person_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.line_items TO authenticated;
GRANT ALL ON public.line_items TO service_role;
ALTER TABLE public.line_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own line_items" ON public.line_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  );

-- ASSUMPTIONS
CREATE TABLE public.assumptions (
  household_id UUID PRIMARY KEY REFERENCES public.households(id) ON DELETE CASCADE,
  current_investment_value_cents BIGINT NOT NULL DEFAULT 0,
  expected_return_rate NUMERIC(6,4) NOT NULL DEFAULT 0.07,
  desired_retirement_income_cents_yearly BIGINT NOT NULL DEFAULT 0,
  withdrawal_rate NUMERIC(6,4) NOT NULL DEFAULT 0.04,
  tax_year SMALLINT NOT NULL DEFAULT EXTRACT(YEAR FROM now())::SMALLINT
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assumptions TO authenticated;
GRANT ALL ON public.assumptions TO service_role;
ALTER TABLE public.assumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own assumptions" ON public.assumptions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.households h WHERE h.id = household_id AND h.owner_id = auth.uid())
  );
