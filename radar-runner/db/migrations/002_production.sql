ALTER TABLE cycle ADD COLUMN scope TEXT NOT NULL DEFAULT 'staging';
ALTER TABLE cycle ADD COLUMN synthetic INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cycle ADD COLUMN closed_at TEXT;
ALTER TABLE cycle ADD COLUMN note TEXT;
ALTER TABLE sample ADD COLUMN synthetic INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sample ADD COLUMN sdks TEXT;
ALTER TABLE sample ADD COLUMN source_sha TEXT;
CREATE INDEX sample_cycle ON sample(cycle_id);
CREATE TABLE check_result_next(
  sample_id TEXT NOT NULL REFERENCES sample, fixture TEXT NOT NULL, recipe TEXT NOT NULL,
  result TEXT NOT NULL CHECK(result IN ('pass','compile_failed','run_failed','output_mismatch','sdk_unavailable','infrastructure_failed','skipped')),
  evidence TEXT, PRIMARY KEY(sample_id,fixture,recipe)
);
INSERT INTO check_result_next SELECT sample_id, fixture, recipe, result, evidence FROM check_result;
DROP TABLE check_result;
ALTER TABLE check_result_next RENAME TO check_result;
CREATE TABLE cycle_label(
  cycle_id TEXT NOT NULL REFERENCES cycle, label TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('expected','received','missing','rejected')),
  note TEXT, PRIMARY KEY(cycle_id,label)
);
CREATE TABLE report(
  payload_sha TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('sample','manifest')),
  bytes INTEGER NOT NULL, body TEXT NOT NULL, stored_at TEXT NOT NULL
);
CREATE TABLE stage(
  cycle_id TEXT NOT NULL REFERENCES cycle, stage TEXT NOT NULL, attempt INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('started','succeeded','failed')),
  run_id TEXT, run_attempt INTEGER, detail TEXT, started_at TEXT NOT NULL, finished_at TEXT,
  PRIMARY KEY(cycle_id,stage,attempt)
);
CREATE TABLE upstream_release(
  release_id TEXT PRIMARY KEY, family TEXT NOT NULL, version TEXT NOT NULL, prerelease INTEGER NOT NULL,
  url TEXT NOT NULL, published_at TEXT, fetched_at TEXT NOT NULL
);
CREATE TABLE candidate(
  candidate_id TEXT PRIMARY KEY, cycle_id TEXT NOT NULL REFERENCES cycle, sample_id TEXT NOT NULL REFERENCES sample,
  fixture TEXT NOT NULL, recipe TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('open','confirmed','not_reproduced','inconclusive')),
  confirm_sample_id TEXT REFERENCES sample, opened_at TEXT NOT NULL, closed_at TEXT
);
