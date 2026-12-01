-- Palazzina digitale del titolare: una riga per utente, visibile e modificabile solo dal titolare.
-- Contiene nominativi di terzi (proprietari, occupanti): nessuna policy di lettura per altri ruoli.
-- Eventuali account "visualizzatori" futuri non devono ricevere accesso a questa tabella senza una
-- decisione esplicita del titolare e una nuova revisione privacy.
CREATE TABLE IF NOT EXISTS public.diary_buildings (
  user_id text NOT NULL DEFAULT auth.user_id(),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT diary_buildings_pkey PRIMARY KEY (user_id),
  CONSTRAINT diary_buildings_payload_check CHECK (
    jsonb_typeof(payload) = 'object'
    AND payload->>'format' = 'noise-diary-building'
    AND octet_length(payload::text) <= 2000000
  )
);

ALTER TABLE public.diary_buildings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS diary_buildings_owner_policy ON public.diary_buildings;
CREATE POLICY diary_buildings_owner_policy
  ON public.diary_buildings
  TO authenticated
  USING (user_id = auth.user_id())
  WITH CHECK (user_id = auth.user_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.diary_buildings
  TO authenticated;
