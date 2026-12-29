CREATE TABLE cycle(
  cycle_id TEXT PRIMARY KEY, day_utc TEXT NOT NULL, source_sha TEXT NOT NULL,
  phase TEXT NOT NULL CHECK(phase IN ('open','staged','published','failed')),
  opened_at TEXT NOT NULL
);
CREATE TABLE sample(
  sample_id TEXT PRIMARY KEY, cycle_id TEXT NOT NULL REFERENCES cycle,
  label TEXT NOT NULL, os TEXT NOT NULL, arch TEXT NOT NULL, image TEXT,
  collector TEXT NOT NULL, run_id TEXT NOT NULL, attempt INTEGER NOT NULL,
  job_key TEXT NOT NULL, observed_at TEXT NOT NULL, payload_sha TEXT NOT NULL,
  UNIQUE(run_id,attempt,job_key)
);
CREATE INDEX sample_history ON sample(label,os,arch,collector,observed_at);
CREATE TABLE tool(
  sample_id TEXT NOT NULL REFERENCES sample, name TEXT NOT NULL, status TEXT NOT NULL
    CHECK(status IN ('found','not_on_path','unknown')), version TEXT,
  CHECK((status='found' AND version IS NOT NULL) OR (status<>'found' AND version IS NULL)),
  PRIMARY KEY(sample_id,name)
);
CREATE TABLE check_result(
  sample_id TEXT NOT NULL REFERENCES sample, fixture TEXT NOT NULL, recipe TEXT NOT NULL,
  result TEXT NOT NULL CHECK(result IN ('pass','compile_failed','infrastructure_failed','skipped')),
  evidence TEXT, PRIMARY KEY(sample_id,fixture,recipe)
);
CREATE TABLE publication(
  cycle_id TEXT PRIMARY KEY REFERENCES cycle, manifest_sha TEXT NOT NULL,
  published_at TEXT NOT NULL, revision INTEGER NOT NULL UNIQUE
);
CREATE TABLE public_pointer(
  singleton INTEGER PRIMARY KEY CHECK(singleton=1), cycle_id TEXT NOT NULL REFERENCES publication
);
CREATE TABLE delivery(
  event_key TEXT PRIMARY KEY, cycle_id TEXT NOT NULL REFERENCES cycle,
  kind TEXT NOT NULL, delivered_at TEXT, tries INTEGER NOT NULL DEFAULT 0
);
