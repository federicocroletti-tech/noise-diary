-- Fascicolo privato dell'account e condivisione in sola lettura con professionisti invitati.
-- Migrazione additiva: non modifica tabelle e policy esistenti del diario.
-- Le tabelle restano visibili solo al proprietario tramite RLS; gli invitati leggono
-- esclusivamente attraverso funzioni SECURITY DEFINER che verificano l'invito e
-- registrano ogni accesso nel registro consultabile dal proprietario.

CREATE TABLE IF NOT EXISTS public.dossier_entries (
  id text NOT NULL,
  user_id text NOT NULL DEFAULT auth.user_id(),
  kind text NOT NULL CHECK (kind IN ('section', 'unit', 'document', 'communication', 'finding')),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dossier_entries_pkey PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS public.dossier_shares (
  id text NOT NULL,
  owner_id text NOT NULL DEFAULT auth.user_id(),
  grantee_email text NOT NULL CHECK (
    grantee_email = lower(btrim(grantee_email))
    AND grantee_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 120),
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT dossier_shares_pkey PRIMARY KEY (owner_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS dossier_shares_active_grantee_idx
  ON public.dossier_shares (owner_id, grantee_email)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS dossier_shares_grantee_idx
  ON public.dossier_shares (grantee_email)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.dossier_access_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id text NOT NULL,
  actor_id text NOT NULL,
  actor_email text NOT NULL,
  action text NOT NULL,
  target text,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dossier_access_log_owner_idx
  ON public.dossier_access_log (owner_id, at DESC);

ALTER TABLE public.dossier_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dossier_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dossier_access_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dossier_entries_owner_policy ON public.dossier_entries;
CREATE POLICY dossier_entries_owner_policy
  ON public.dossier_entries
  TO authenticated
  USING (user_id = auth.user_id())
  WITH CHECK (user_id = auth.user_id());

DROP POLICY IF EXISTS dossier_shares_owner_policy ON public.dossier_shares;
CREATE POLICY dossier_shares_owner_policy
  ON public.dossier_shares
  TO authenticated
  USING (owner_id = auth.user_id())
  WITH CHECK (owner_id = auth.user_id());

DROP POLICY IF EXISTS dossier_access_log_owner_read_policy ON public.dossier_access_log;
CREATE POLICY dossier_access_log_owner_read_policy
  ON public.dossier_access_log
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.user_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.dossier_entries, public.dossier_shares
  TO authenticated;
GRANT SELECT ON public.dossier_access_log TO authenticated;

-- Email verificata dell'utente autenticato, letta da Neon Auth e mai dal payload client.
CREATE OR REPLACE FUNCTION public.dossier_caller_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT lower(u.email)
  FROM neon_auth."user" AS u
  WHERE u.id::text = auth.user_id()
    AND u."emailVerified" IS TRUE
$$;

CREATE OR REPLACE FUNCTION public.dossier_can_read(p_owner text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT auth.user_id() IS NOT NULL
    AND p_owner IS NOT NULL
    AND (
      p_owner = auth.user_id()
      OR EXISTS (
        SELECT 1
        FROM public.dossier_shares AS s
        WHERE s.owner_id = p_owner
          AND s.revoked_at IS NULL
          AND (s.expires_at IS NULL OR s.expires_at > now())
          AND s.grantee_email = public.dossier_caller_email()
      )
    )
$$;

CREATE OR REPLACE FUNCTION public.dossier_shared_with_me()
RETURNS TABLE (
  owner_id text,
  owner_email text,
  owner_name text,
  share_id text,
  label text,
  created_at timestamptz,
  expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT s.owner_id, u.email, u.name, s.id, s.label, s.created_at, s.expires_at
  FROM public.dossier_shares AS s
  LEFT JOIN neon_auth."user" AS u ON u.id::text = s.owner_id
  WHERE s.revoked_at IS NULL
    AND (s.expires_at IS NULL OR s.expires_at > now())
    AND s.grantee_email = public.dossier_caller_email()
  ORDER BY s.created_at DESC
$$;

-- Fotografia in sola lettura di diario, metadati audio e fascicolo del proprietario.
CREATE OR REPLACE FUNCTION public.dossier_shared_snapshot(p_owner text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.dossier_can_read(p_owner) THEN
    RAISE EXCEPTION 'Accesso non autorizzato al fascicolo.' USING ERRCODE = '42501';
  END IF;
  IF p_owner <> auth.user_id() THEN
    INSERT INTO public.dossier_access_log (owner_id, actor_id, actor_email, action, target)
    VALUES (p_owner, auth.user_id(), public.dossier_caller_email(), 'view', NULL);
  END IF;
  SELECT jsonb_build_object(
    'events', COALESCE((
      SELECT jsonb_agg(e.payload ORDER BY e.payload ->> 'startedAt' DESC)
      FROM public.diary_events AS e
      WHERE e.user_id = p_owner
    ), '[]'::jsonb),
    'clips', COALESCE((
      SELECT jsonb_agg(c.payload)
      FROM public.diary_audio_clips AS c
      WHERE c.user_id = p_owner
    ), '[]'::jsonb),
    'entries', COALESCE((
      SELECT jsonb_agg(d.payload)
      FROM public.dossier_entries AS d
      WHERE d.user_id = p_owner
    ), '[]'::jsonb)
  )
  INTO result;
  RETURN result;
END;
$$;

-- Usata dalla Function file: autorizza e registra il download di un audio o di un documento.
CREATE OR REPLACE FUNCTION public.dossier_authorize_download(p_owner text, p_kind text, p_id text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  allowed boolean := false;
BEGIN
  IF NOT public.dossier_can_read(p_owner) THEN
    RETURN false;
  END IF;
  IF p_kind = 'audio' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.diary_audio_clips AS c
      WHERE c.user_id = p_owner AND c.id = p_id
    ) INTO allowed;
  ELSIF p_kind = 'document' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.dossier_entries AS d
      WHERE d.user_id = p_owner AND d.kind = 'document' AND d.payload -> 'file' ->> 'fileId' = p_id
    ) INTO allowed;
  END IF;
  IF allowed AND p_owner <> auth.user_id() THEN
    INSERT INTO public.dossier_access_log (owner_id, actor_id, actor_email, action, target)
    VALUES (p_owner, auth.user_id(), public.dossier_caller_email(), 'download-' || p_kind, p_id);
  END IF;
  RETURN allowed;
END;
$$;

REVOKE ALL ON FUNCTION public.dossier_caller_email() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dossier_can_read(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dossier_shared_with_me() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dossier_shared_snapshot(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dossier_authorize_download(text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.dossier_shared_with_me() TO authenticated;
GRANT EXECUTE ON FUNCTION public.dossier_shared_snapshot(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dossier_authorize_download(text, text, text) TO authenticated;
