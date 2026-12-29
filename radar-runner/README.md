# Radar Runner

Can yesterday's working project still build today?

Radar Runner is a public, read-only website and JSON API. Once a day it runs a small probe and a tiny test project on GitHub's hosted machines, keeps what it measured, and lets a visitor compare two machine images: which tools and default versions changed, and whether the unchanged test project still built.

AEMU is the scheduler. It starts each stage, waits for it, and sends the summary. This server does the work of each stage and owns the data.

## What is here

| Folder | What it holds |
|---|---|
| `packages/probe` | The probe. It records which tools answer by default, the installed .NET SDKs, and builds and runs the test project |
| `packages/contracts` | The rules: what a valid report is, how two are compared, what each verdict means |
| `fixtures/dotnet-hello` | The test project: a tiny C# program that must print one exact line. No downloads are allowed while it builds |
| `apps/web` | The server: website, public API, private routes, database code |
| `db/migrations` | The database tables. Live data is kept outside this folder |
| `ops` | Commands: migrate, load or remove the example data, check a running site |
| `samples` | Two made-up reports from the build kit, used for the example and the tests |
| `aemu` | The AEMU task to import |
| `tests` | Automated tests |

The workflow that runs on GitHub's machines is at the top of the repository, in `.github/workflows/radar-sample.yml`, because GitHub only reads workflows from there.

## Run it on your own computer

It needs Node 22.13 or later and nothing else. There is nothing to install.

```sh
npm run example
npm start
```

Then open http://127.0.0.1:8090. `npm run example` loads the two made-up reports so there is something to compare; the site shows an "Example data" banner while they are there. `npm run remove-example` takes them out again.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run probe` | Measures this computer and builds the test project, then prints the report. The test project needs the .NET 10 SDK |
| `npm run config` | Prints the settings the server would start with, without starting it |
| `npm run migrate` | Brings the database up to date. The server also does this when it starts |
| `npm run smoke -- https://your-site` | Checks that a running site answers |

## What the site answers

Public, read-only, cacheable:

| Address | Answer |
|---|---|
| `/` | The website: "What changed since my last green build?" |
| `/api/v1/latest` | The published report: for each platform the newest sample, its tools, test results and links to the evidence. A platform with no result this time keeps its older one, marked `stale` |
| `/api/v1/samples?label=&limit=&offset=` | Published samples, newest first |
| `/api/v1/images?label=ubuntu-latest` | Each image version seen for that label, with first and last time seen and how many samples |
| `/api/v1/compare?from=ID&to=ID` | Two samples compared |
| `/api/v1/reports/ID.json` | One sample's report, exactly as kept |
| `/health` | Whether the server is up, and the published cycle |

Private, for AEMU and for you. Each needs the admin key in an `X-Radar-Key` header. With no admin key set, these are closed.

| Address | What it does |
|---|---|
| `POST /internal/stage/start` | Opens today's cycle and starts the sample. Answers at once; AEMU is called back when the sample is in |
| `POST /internal/stage/publish` | Publishes the staged cycle and checks the public page shows it. If the check fails it is taken back |
| `POST /internal/cycles` | Opens a cycle by hand |
| `POST /internal/cycles/ID/samples` | Adds one report to an open cycle |
| `POST /internal/cycles/ID/stage`, `/publish`, `/fail`, `/status` | Moves a cycle on by hand, marks it failed, or shows where it is |

## Rules the data follows

- **A sample is one job on one machine.** Nothing here claims how far an image has rolled out.
- **Three separate questions.** Is a version installed, is it the one used by default, and did the test project build. A tool that is not found by default is not reported as removed.
- **A tool that could not be read is "no claim",** never "removed".
- **Samples from a different label, system, architecture or probe version are not compared.**
- **A failing test project is data.** The workflow still succeeds if it captured a valid report. Only a missing or invalid report counts as the observer failing.
- **The same report sent twice changes nothing.** A different report for the same job is refused and the first one stands.
- **Reports are small and checked.** Only known fields, tools and test projects are kept. No paths, user names, environment variables or build output.
- **Publishing never loses the last good report.** If no platform reports, the cycle fails and the earlier report keeps showing. If one platform is missing, the rest publish and the gap is shown.
- **Made-up data is marked.** Example reports and fake runs are stored as example data, show a banner, and are refused when `RADAR_ENV=production`.

## Settings

| Name | Default | What it is |
|---|---|---|
| `PORT` | 8090 | Port to listen on |
| `RADAR_ENV` | staging | `staging` or `production`. Production refuses example data and fake runs |
| `RADAR_DATA` | `./data` | Folder for the database. Put it on a disk that is kept |
| `RADAR_ADMIN_KEY` | none | The key for the private routes. Make it long and random |
| `RADAR_DISPATCH` | off | `off`: samples cannot be started. `fake`: made-up runs on this server, nothing sent to GitHub. `live`: starts the real workflow |
| `GITHUB_TOKEN` | none | Needed for `live`. A fine-grained token for this one repository with Actions read and write, and Contents read |
| `RADAR_REPO` | Mapleware-apps/AEMU-Samples | Repository the workflow is in |
| `RADAR_WORKFLOW` | radar-sample.yml | The workflow file |
| `RADAR_REF` | main | Trusted branch. Samples are only taken from commits on it |
| `RADAR_LABELS` | ubuntu-latest | Machines to sample, separated by commas. The workflow accepts `ubuntu-latest`, `windows-latest` and `macos-latest` |
| `RADAR_WAIT_MINUTES` | 45 | How long to wait for a sample run before giving up |
| `AEMU_HOOK_URL` | none | Your AEMU runner's webhook address, such as `https://runner.aemu.app/hook` |
| `AEMU_HOOK_KEY` | none | An AEMU webhook key the runner accepts |

`npm run config` shows what the server would use. Check it before setting `RADAR_DISPATCH=live`.

## Deploy

On Coolify, add this repository with the **Dockerfile** build pack and set **Base Directory** to `/radar-runner`.

1. Set **Ports Exposes** to `8090` and give it an `https://` address.
2. Add persistent storage mounted at `/data`.
3. Set `RADAR_ADMIN_KEY`. Leave `RADAR_DISPATCH` off until the site is up, then try `fake` in staging before `live`.
4. For `live`, add `GITHUB_TOKEN`, and set `AEMU_HOOK_URL` and `AEMU_HOOK_KEY` so AEMU is told when a sample is in.

## The AEMU task

`aemu/radar-runner-daily.aemu-task.json` is the daily task. In AEMU open **Schedule**, click **Import** and choose it. Before saving:

1. Replace `https://radar.example.com` in the two webhook events with this site's address.
2. Enter the admin key as the header value of both. The file never carries keys.
3. Choose a notification for the last event, or switch that event off.
4. In **Settings**, **Webhooks**, make a key that may reach this task, and give the same key to this server as `AEMU_HOOK_KEY`.

What the task does, top to bottom:

| Event | What happens |
|---|---|
| Start today's sample | Calls `/internal/stage/start`. The server opens a cycle and starts the workflow |
| Wait until the sample is collected | Pauses until the server calls AEMU with the event `radar-sampled`, or 60 minutes pass |
| Publish the report | Calls `/internal/stage/publish`. If the sample failed there is nothing staged, the call is refused and the task stops, so the earlier report stays |
| Say what was published | Sends "Radar Runner (cycle): (summary)" |

To run it on your runner, right-click the saved task and choose **Send to** the runner.

## Pinned actions

The workflow uses two outside actions, pinned to exact commits:

| Action | Commit | Version tag it matched on 2026-12-29 |
|---|---|---|
| `actions/checkout` | `11d5960a326750d5838078e36cf38b85af677262` | v4 |
| `actions/upload-artifact` | `ea165f8d65b6e75b540449e92b4886f43607fa02` | v4 |

## Not built yet

These belong to the later milestones in the build kit:

- Windows and macOS in the daily run, and the notes GitHub publishes for each image (R3).
- A second run to confirm a failure, and trying an explicit SDK as a workaround (R3).
- A history view by tool, stable feeds and the workflow inspector (R4).
