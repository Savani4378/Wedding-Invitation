-- Neon schema for the wedding invitation admin panel.
-- The API creates these tables automatically on first use; this file is
-- kept for documentation / manual setup in the Neon SQL editor.

CREATE TABLE IF NOT EXISTS site_content (
  id         int PRIMARY KEY CHECK (id = 1),   -- single row: the live site content (JSONB)
  content    jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rsvps (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  phone      text,
  attend     text,
  guests     int,
  message    text,
  lang       text,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rsvps_created_at_idx ON rsvps (created_at DESC);
