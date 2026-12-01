-- Piantina della casa associata all'account: una riga per utente, visibile solo al proprietario.
CREATE TABLE IF NOT EXISTS public.diary_home_plans (
  user_id text NOT NULL DEFAULT auth.user_id(),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diary_home_plans_pkey PRIMARY KEY (user_id),
  CONSTRAINT diary_home_plans_payload_check CHECK (
    jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 1000000
  )
);

ALTER TABLE public.diary_home_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS diary_home_plans_owner_policy ON public.diary_home_plans;
CREATE POLICY diary_home_plans_owner_policy
  ON public.diary_home_plans
  TO authenticated
  USING (user_id = auth.user_id())
  WITH CHECK (user_id = auth.user_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.diary_home_plans
  TO authenticated;
