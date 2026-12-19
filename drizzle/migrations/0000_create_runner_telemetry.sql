CREATE TABLE public.runner_run_snapshots (
  run_id text PRIMARY KEY,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.runner_events (
  event_id text PRIMARY KEY,
  run_id text NOT NULL,
  event jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX runner_events_run_created_idx ON public.runner_events (run_id, created_at DESC);

ALTER TABLE public.runner_run_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runner_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.runner_run_snapshots FROM anon, authenticated;
REVOKE ALL ON TABLE public.runner_events FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.runner_run_snapshots TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.runner_events TO service_role;

COMMENT ON TABLE public.runner_run_snapshots IS 'Latest validated runner state per run; access only through trusted server routes.';
COMMENT ON TABLE public.runner_events IS 'Append-only runner evidence events, deduplicated by event_id; access only through trusted server routes.';