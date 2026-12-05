-- ============================================================================
-- Member signup forms (owner, 5 Dec 2026).
--
-- A member fills in their own data through a form the site publishes as a
-- link (or QR code). What they send lands in this site's database as an
-- APPLICATION; the site's staff accept it (it becomes a site_members row,
-- the account found or created by email) or reject it. Owner's choices:
-- the form is the standard member data PLUS fields the site defines itself,
-- and nothing becomes a member without a person accepting it.
--
--   site_member_forms         a form: title, intro, the site's own fields
--                             (jsonb), and an unguessable public token.
--   site_member_applications  one submission: the standard fields as
--                             columns, the site's fields as answers (a
--                             snapshot with labels, so editing the form later
--                             does not change what was answered), status.
--
-- The public page reads the form by token with the service role; there is no
-- anon access to either table. Service-role only (§19.15).
-- ============================================================================

CREATE TABLE public.site_member_forms (
  id            uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id       uuid        NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  title         text        NOT NULL CHECK (btrim(title) <> ''),
  intro         text,
  -- The link: /daftar/<public_token>. Random, never derived from the id.
  public_token  text        NOT NULL UNIQUE CHECK (length(public_token) >= 20),
  status        text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  -- [{ "id": "f1", "label": "...", "type": "text|textarea|number|date|select|checkbox",
  --    "options": ["..."], "required": true }]
  fields        jsonb       NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(fields) = 'array'),
  created_by    uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_member_forms_id_site_key UNIQUE (id, site_id)
);
CREATE INDEX site_member_forms_site_idx ON public.site_member_forms (site_id);

COMMENT ON TABLE public.site_member_forms IS
  'A signup form a site publishes for members to fill in themselves: standard member data plus the site''s own fields. Service-role only.';

CREATE TRIGGER site_member_forms_set_updated_at BEFORE UPDATE ON public.site_member_forms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_member_forms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_member_forms FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_member_forms TO service_role;

CREATE TABLE public.site_member_applications (
  id              uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid        NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  form_id         uuid        NOT NULL,
  name            text        NOT NULL CHECK (btrim(name) <> ''),
  email           text        NOT NULL CHECK (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  phone           text,
  company_name    text,
  gender          text        CHECK (gender IN ('male', 'female')),
  profession      text,
  -- [{ "id": "f1", "label": "...", "value": "..." }] — labels copied at submit time.
  answers         jsonb       NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(answers) = 'array'),
  status          text        NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected')),
  -- Set on approval: the member it became (or already was).
  site_member_id  uuid,
  review_note     text,
  reviewed_by     uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_member_applications_form_fkey
    FOREIGN KEY (form_id, site_id) REFERENCES public.site_member_forms (id, site_id) ON DELETE RESTRICT,
  CONSTRAINT site_member_applications_member_fkey
    FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id) ON DELETE RESTRICT,
  CONSTRAINT site_member_applications_approved_member
    CHECK (status <> 'approved' OR site_member_id IS NOT NULL)
);
CREATE INDEX site_member_applications_site_idx ON public.site_member_applications (site_id, status, created_at DESC);
CREATE INDEX site_member_applications_member_idx ON public.site_member_applications (site_member_id) WHERE site_member_id IS NOT NULL;
-- One waiting application per form and email: sending the form twice does
-- not queue the same person twice.
CREATE UNIQUE INDEX site_member_applications_one_pending
  ON public.site_member_applications (form_id, lower(email)) WHERE status = 'pending';

COMMENT ON TABLE public.site_member_applications IS
  'What a person sent through a site''s signup form; staff accept it (becomes a site member) or reject it. Service-role only.';

ALTER TABLE public.site_member_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_member_applications FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_member_applications TO service_role;
