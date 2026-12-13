# Contributing

Thanks for looking at `pi-freebuff`.

## Before you open a PR

```bash
npm install
npm test
```

`npm test` runs the manifest checks and loads the extension against a mock `pi` object. If your change
touches registration (provider, command, hooks, tools), extend `scripts/validate.mjs` so the new
behaviour is covered — the extension has no other test surface.

## Project conventions

- `extensions/freebuff.js` is hand-maintained ESM with no build step. Do not introduce a bundler,
  TypeScript compilation, or a `dist/` directory: Pi loads the file you publish.
- Host packages (`@earendil-works/pi-ai`, `pi-agent-core`, `pi-coding-agent`, `pi-tui`, `typebox`)
  stay in `peerDependencies` with `"*"`. Never move them to `dependencies` — a second physical copy
  duplicates Pi's classes and registries.
- Keep the file self-contained. Vendored upstream helpers already carry their Apache-2.0 notices at
  the bottom of the file; keep them when you edit around them.
- Tools registered by this package must tolerate siblings: check existing tool names before
  registering, as `registerOfficialTools` does.

## Changing behaviour that upstream checks

Client identity, version, tool declarations, and the system opening exist because the server
validates them. When you touch one, note in the PR what you verified against the server and whether
`FREEBUFF_APP_VERSION` still needs to be the escape hatch. Include the `/freebuff details` body for
any refusal you hit.

## Commit messages

One line, imperative, scoped where it helps:

```
provider: release the session before switching models
docs: document FREEBUFF_APP_VERSION
ci: add windows to the validation matrix
```

## Reporting bugs

Include:

- Pi version (`pi --version`) and Node version (`node --version`)
- package version (`pi list`)
- platform
- what you ran, what you expected, what happened
- `/freebuff details` output for refusals — it is the unmodified upstream body
- whether the failure is at login or on the first prompt

Redact anything private from the details output before pasting; the command exists so you can review
it first.

## Scope

Out of scope: bundling your account, raising free-hour limits, or reimplementing the model backends.
If a request depends on changing something server-side, it belongs upstream.
