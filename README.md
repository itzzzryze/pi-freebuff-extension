<h1 align="center">Freebuff for Pi</h1>

<p align="center">
  Use your <a href="https://freebuff.com">Freebuff</a> account, switch models, and track your hours directly in <a href="https://pi.dev">Pi</a>.
</p>

<p align="center">
  <a href="https://github.com/itzzzryze/pi-freebuff-extension/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/itzzzryze/pi-freebuff-extension?style=for-the-badge&amp;label=stars&amp;labelColor=1e1e2e&amp;color=cba6f7" /></a>
  <a href="https://github.com/itzzzryze/pi-freebuff-extension/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/itzzzryze/pi-freebuff-extension?style=for-the-badge&amp;label=release&amp;labelColor=1e1e2e&amp;color=89b4fa" /></a>
  <a href="https://github.com/itzzzryze/pi-freebuff-extension/forks"><img alt="GitHub forks" src="https://img.shields.io/github/forks/itzzzryze/pi-freebuff-extension?style=for-the-badge&amp;label=forks&amp;labelColor=1e1e2e&amp;color=a6e3a1" /></a>
  <a href="./LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/github/license/itzzzryze/pi-freebuff-extension?style=for-the-badge&amp;label=license&amp;labelColor=1e1e2e&amp;color=f5c2e7" /></a>
</p>

![Freebuff quick start: install pi-freebuff, launch Pi, run /login freebuff, then /model.](https://raw.githubusercontent.com/itzzzryze/pi-freebuff-extension/main/docs/images/quickstart.png)

## Quick start

With [Pi and Node.js installed](#requirements), install [pi-freebuff](https://www.npmjs.com/package/pi-freebuff) and start Pi:

```bash
pi install npm:pi-freebuff
pi
```

In Pi, run `/login freebuff` and approve the link in your browser. Then run `/model` and select a `freebuff` model. Use `/freebuff usage` to see how many hours you have left.

<details>
<summary>Contents</summary>

- [What you get](#what-you-get)
- [Requirements](#requirements)
- [Install](#install)
- [Log in](#log-in)
- [Usage](#usage)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [Transparency: what this extension tells the server](#transparency-what-this-extension-tells-the-server)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Uninstall](#uninstall)
- [License and credits](#license-and-credits)

</details>

## What you get

| Feature | Detail |
|---|---|
| Provider `freebuff` | Registers Freebuff as a Pi provider, so it shows up in `/model` next to your other providers. |
| Device-link login | `/login freebuff` prints a `freebuff.com` link. Approve it on any device; Pi polls until the account is linked, then registers the installation. |
| Live model catalog | Models are fetched after login, persisted with the credential, and re-read without network on startup. |
| Session lifecycle | One Freebuff session per Pi session, released on model switch and on exit, with `/freebuff end` to release early. |
| Usage reporting | `/freebuff usage` shows remaining hours and the current session state. |
| Free-mode tools | The official tool names are advertised to the server and answered locally, so upstream client checks pass without breaking Pi's own tools. |
| Headless-safe | In `-p`/RPC mode there is no dialog: the session cost is accepted automatically, matching the CLI's `--trust`. |

## Requirements

- **Pi** `1.10.0` or newer — `pi --version`
- **Node.js** `22.19.0` or newer — `node --version`
- A **Freebuff account** with free hours available — sign up at [freebuff.com](https://freebuff.com)
- `rg` (ripgrep) on `PATH` if you want the upstream `code_search` tool to return results

## Install

Any of these work. Pick one.

### npm (recommended)

```bash
pi install npm:pi-freebuff
```

Pin a version if you prefer reproducible installs:

```bash
pi install npm:pi-freebuff@0.6.0
```

### git

```bash
pi install git:github.com/itzzzryze/pi-freebuff-extension
```

`pi update --extensions` reconciles a git install against the configured ref.

### Try once, without installing

```bash
pi -e npm:pi-freebuff
```

### Manual

```bash
git clone https://github.com/itzzzryze/pi-freebuff-extension.git pi-freebuff
pi install ./pi-freebuff
```

A bare file path also works if you only want the extension:

```bash
pi install /absolute/path/to/pi-freebuff/extensions/freebuff.js
```

### Verify

```bash
pi list
```

`pi-freebuff` should appear in the list. Packages declared in `~/.pi/agent/settings.json` load on
every start; project-scoped installs (`pi install --local`) load after project trust is granted.

## Log in

Start Pi and run:

```
/login freebuff
```

Pi prints a link to `freebuff.com`. Open it in a browser **on any device**, approve the request, and
Pi continues automatically — typically within a few seconds. The credential is stored by Pi next to
your other provider logins; this package never writes tokens itself.

Then pick a model:

```
/model
```

Choose a `freebuff` model. The catalog is fetched during login and cached, so the list is available
on the next start even offline. Model names are readable in Pi: each model gets an id derived from
its catalog name (for example `deepseek-v4.1-flash-fast`), so the footer, `/model` list and
`Model:` messages show a name instead of Freebuff's opaque `m-…` key. The opaque key is still what
the API sees, and models selected before this scheme existed keep working.

> **Free hours:** Freebuff meters free usage in hours per period. `/freebuff usage` reports what is
> left. If you see `free_mode_cli_required` or an hours refusal, the account is out of free hours —
> this package cannot create them.

## Usage

### Commands

| Command | Description |
|---|---|
| `/login freebuff` | Link a Freebuff account and register this installation. |
| `/freebuff` | Same as `/freebuff usage`. |
| `/freebuff usage` | Remaining hours plus current session state. |
| `/freebuff end` | Release Pi's Freebuff session now (must be idle). |
| `/freebuff details` | Show the last client or update refusal, verbatim, for review before sharing in a bug report. |
| `/model` | Pick a `freebuff` model from the live catalog. |

### Typical loop

```bash
pi
```

```
/login freebuff        # first run only
/model                 # choose freebuff/<model>
> refactor this module  # work as usual
/freebuff usage        # check hours
```

Running out of hours mid-task: the turn fails with the upstream message. `/freebuff details` shows
the raw body, which is what upstream actually said rather than a paraphrase.

![Buffy sleeps beside the campfire after ending a Freebuff session.](https://raw.githubusercontent.com/itzzzryze/pi-freebuff-extension/main/docs/images/session-end.png)

**Taking a break?** A live session counts against your hours. Run `/freebuff end` while Pi is idle to release the session without logging out.

### Headless and scripted use

The extension needs no interaction beyond the initial login. Login is interactive by nature (you
must approve the link), so authenticate once in the TUI, then reuse the stored credential:

```bash
pi -p "summarize this repo" --model freebuff/<model>
```

Without a UI, the session price prompt is auto-accepted instead of shown — the same behaviour as the
Freebuff CLI with `--trust`.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `FREEBUFF_APP_VERSION` | `0.2.39` | Value sent as the desktop client version. Override if upstream moves the goalposts and the client check starts rejecting requests. |
| `TERM`, `COLORTERM` | inherited | Forwarded in the environment descriptor of session metadata, exactly as the official client does. Nothing else from your environment is read. |

There is nothing else to configure. Models, tokens, and session state live in Pi's own storage.

## How it works

The package is a single ESM extension, `extensions/freebuff.js`, with no build step and no runtime
dependencies beyond Node built-ins and the host packages Pi already provides.

```
freebuff.js
├─ client        device login, install registration, authenticated fetch, refusals
├─ session       session create/release/endTurn, hours and status reporting
├─ catalog       model list refresh and mapping into Pi model objects
├─ chat          request shaping: system opening, tool declarations, metadata
├─ hours         refusal classification (out of hours, client check, update required)
├─ run           Pi provider wiring: stream / streamSimple via openAICompletionsApi
└─ tools         local implementations of the official tool set
```

**Startup.** `refreshModels` restores the persisted catalog without network access, so `/model` is
populated before the first request. Restored models get their id re-derived from the display name,
so a catalog cached by an older release also shows readable model ids.

**Login.** `POST /api/auth/cli/code` returns `{ loginUrl, fingerprintHash, expiresAt }`. Pi shows the
link and polls `/api/auth/cli/status` until a user object with `authToken` comes back, then registers
the installation and stores the credential.

**Requests.** Chats go to `https://www.codebuff.com/api/v1`. The extension adds the system opening,
declares the official tool set in the request body, attaches the input profile, repo snapshot, and
environment descriptors, and gzips the payload. Responses stream back through Pi's standard
`openai-completions` adapter, so reasoning effort, cancellation, and retries behave like any other
provider.

**Sessions.** A session is created on first use and released on `model_select` (when leaving
`freebuff`), `agent_end`, and `session_shutdown`. Freebuff counts a live session against your hours,
so leaving Pi sitting in a session burns time — use `/freebuff end` if you are stepping away.

**Model ids.** Each catalog row carries two identifiers: the opaque Freebuff key (sent to the API)
and a readable Pi model id slugged from the display name. Pi prints the model id in the footer, the
`/model` picker and `Model:` messages, which is why the readable id is the one it sees. Uniqueness is
enforced per refresh: if two display names slug to the same id, the later one gets a numeric suffix.

**Tools.** The server checks that the request advertises the official tool names. Pi's own tools have
different names, so the extension registers the official set alongside them and answers each locally
(read, write, replace, run, list, glob, search). Duplicate names are skipped at `session_start`, so
another package registering `read` or `glob` will not break loading.

## Transparency: what this extension tells the server

This matters for bug reports, and for anyone auditing the package. Be aware:

1. **It presents a desktop client identity.** Upstream only serves chats for sessions opened by its
   desktop app. The extension therefore sends `client` / `client-version` / `install-id` fields shaped
   like the desktop client's, using a stable per-installation ID derived from a hash of the
   credential’s key id. The CLI surface marker goes in a separate `cli:`-prefixed instance id.
2. **The system prompt is replaced.** Requests carry Freebuff's official "You are Buffy" opening
   instead of Pi's system prompt. Your `AGENTS.md`, Pi's tool instructions, and conversation history
   are still sent, but the agent behaves as the upstream client describes.
3. **Tool names are advertised, not all executed upstream.** The official tools are declared on the
   wire; calls come back to Pi and are executed locally by this extension.
4. **A root prompt may appear.** The server can return a session price notice; with a UI it is shown
   as a confirmation, headless it is accepted.

If upstream changes its checks, `FREEBUFF_APP_VERSION` is the first knob to try, and
`/freebuff details` shows the unmodified refusal body.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `freebuff` missing from `/model` | Package not loaded, or not logged in | `pi list` to confirm, then `/login freebuff` |
| `Run /login freebuff and choose a model with /model.` | No credential for the current model | Run the login again |
| Login link expires | Approval took longer than the 10-minute window | Run `/login freebuff` again |
| `free_mode_cli_required` | Upstream client check rejected the request | Set `FREEBUFF_APP_VERSION` to a newer desktop version, restart Pi |
| Hours refusal / zero remaining | Free hours used for the period | `/freebuff usage`, wait for the reset, or use another provider |
| `freebuffExtension` warning about duplicate tools | Another package registers the same official tool names | Expected — duplicates are skipped, not fatal |
| Session keeps counting | Pi is in a live Freebuff session | `/freebuff end`, or switch models to release it |
| `Unexpected Freebuff response (HTTP …)` | Upstream returned HTML or a redirect | `/freebuff details`; report the status code in an issue |

Diagnostics worth including in an issue: Pi version (`pi --version`), Node version, package version
(`npm ls -g pi-freebuff` or `pi list`), platform, the `/freebuff details` output, and whether the
failure is at login or on the first prompt.

## Development

[![CI](https://img.shields.io/github/actions/workflow/status/itzzzryze/pi-freebuff-extension/ci.yml?style=flat-square&label=ci)](https://github.com/itzzzryze/pi-freebuff-extension/actions/workflows/ci.yml)

```bash
git clone https://github.com/itzzzryze/pi-freebuff-extension.git pi-freebuff
cd pi-freebuff
npm install          # pulls the peer packages the extension imports
npm test             # manifest + load + registration checks
```

`npm test` validates the manifest, confirms every declared Pi resource exists and is published, then
loads the extension against a mock `pi` object and asserts the provider, command, hooks, and tool set
register correctly. It is the same check CI runs on Node 22 and 24.

Load your working copy into Pi without publishing:

```bash
pi -e ./pi-freebuff
```

### Layout

```
pi-freebuff/
├── extensions/freebuff.js   the whole extension (ESM, no build step)
├── scripts/validate.mjs     package + load validation used by tests and CI
├── .github/workflows/       CI and release
├── package.json             pi manifest, peer deps, publish file list
├── CHANGELOG.md             versioned changes, shown on update by Pi
└── README.md
```

### Releasing

1. Bump `version` in `package.json` **and** in `CHANGELOG.md`.
2. Commit, tag `v<version>`, push the tag — the release workflow creates a GitHub Release.
3. `npm publish` (the `prepublishOnly` script runs the same validation as CI).

Because the extension loads without a build step, the published tarball is the source.

## Uninstall

```bash
pi remove npm:pi-freebuff
```

Tokens stay in Pi's credential store; remove them with `/logout freebuff` if you also want to revoke
the link locally.

## License and credits

Apache-2.0 — see [LICENSE](./LICENSE).

Portions of `extensions/freebuff.js` are adapted from the Freebuff SDK chat request helpers in
[CodebuffAI/freebuff](https://github.com/CodebuffAI/freebuff) (commit `5561b42`), and from
`@ai-sdk/provider` / `@ai-sdk/provider-utils`, Copyright 2023 Vercel, Inc. — both Apache-2.0. The
original copyright notices are preserved in the file header.

Not affiliated with, endorsed by, or sponsored by Freebuff or Codebuff. "Freebuff", "Codebuff", and
"Buffy" are the property of their respective owners. Use of this package is subject to Freebuff's
terms of service, including its fair-use limits on free hours.
