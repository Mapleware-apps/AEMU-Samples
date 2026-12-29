# Radar Runner handoff

Written 2026-12-29, after milestones R1 and R2.

## Where things stand

- **R1, an offline report: done.** Server, database, compare page, read-only API, example data with a banner, and tests.
- **R2, one real build: built, not yet run on GitHub.** The workflow, the probe, the C# test project and the stage routes exist and pass locally. No live run has been started and nothing has been deployed.

## What was run, and what it showed

| Check | Result |
|---|---|
| `npm test` | 20 tests, all pass |
| `npm run probe` on Windows with .NET 10.0.402 | Valid report, test project `pass` |
| `npm run example`, `npm start`, compare page in a browser | Banner shows, comparison reads correctly |
| Probe start-up script (`bootstrap.sh`) | Runs the probe; its report passes validation |
| Docker image | Builds, starts, reports healthy |
| Whole chain with a test copy of AEMU and `RADAR_DISPATCH=fake` | AEMU called start, was called back with `radar-sampled`, called publish, report published |
| Import of `aemu/radar-runner-daily.aemu-task.json` into AEMU | Imports, with notes for the two header values and the notification |

## Not checked

- The workflow has never run on GitHub. Its file parses and its steps were tried piece by piece here, but not on a hosted machine.
- Live dispatch against GitHub's API: starting the workflow, reading the run, downloading the result file. The code follows the build kit and GitHub's documentation and is covered by the fake adapter only.
- Whether GitHub's dispatch call returns the run ID for this repository. If it does not, the server finds the run by its name, `Radar sample <cycle>`, and stops if it finds none or more than one.
- macOS and Windows machines.
- The `{{cycle}}` and `{{summary}}` values arriving in the notification text.

## Simulations

- `samples/sample-before.json` and `sample-after.json` are made up. They come from the build kit.
- `RADAR_DISPATCH=fake` makes up a run on the server: it measures the server itself and marks the result as example data.
- Both are refused when `RADAR_ENV=production`.

## Commands

```sh
npm test
npm run example
npm start
npm run config
npm run probe
npm run remove-example
```

## Before turning on live samples

1. Deploy to staging and run `npm run config` there. Check every line.
2. Run the **Radar sample** workflow once by hand from GitHub or AEMU, with the cycle left as `manual`. Look at the report in the run's artifacts.
3. Set `RADAR_DISPATCH=fake`, import the AEMU task, and run it once. The site should show an example-data report.
4. Run `npm run remove-example` on the server, set `RADAR_DISPATCH=live` and `GITHUB_TOKEN`, and run the task again.

## Next milestone

R3: add Windows and macOS, the official image notes, a confirmation workflow and the comparison policy. The tables `upstream_release` and `candidate` are already in the database for it and are unused so far.

## Files changed outside this folder

- `.github/workflows/radar-sample.yml` at the top of the repository.
