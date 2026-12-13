# Changelog

All notable changes to this project are documented here. Pi shows these entries after an update;
the heading is matched against `version` in `package.json`.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.1] - 2026-12-13

### Fixed

- Freebuff models no longer show up as opaque ids (`m-096e75164d`) in the footer status line, the
  `/model` picker and `Model:` messages. Each model now gets an id slugged from its catalog display
  name (`deepseek-v4.1-flash-fast`, `solar-mini-4.5`, …), while the opaque key stays internal and is
  still what the Freebuff API receives.
- Model ids stay unique when two catalog names slug the same way: the later row gets a numeric
  suffix.
- Models cached by older releases are re-slugged on restore, and models selected before this change
  still resolve, so existing sessions and `freebuff/m-…` ids keep working.

### Changed

- The recommended model check compares the catalog key rather than the Pi model id, and session
  admission validates the key Freebuff echoes back, so readable ids cannot break session ownership.

## [0.6.0] - 2026-12-13

### Added

- `pi-freebuff` package manifest with the `pi-package` keyword and an explicit `pi.extensions`
  manifest, so the package installs through npm, git, or a local path.
- Install, login, configuration, and troubleshooting documentation in `README.md`.
- `scripts/validate.mjs`: manifest, publish-list, and extension-load validation used by `npm test`.
- GitHub Actions CI on Node 22 and 24, plus a tag-driven release workflow.
- Apache-2.0 license file with upstream copyright notices preserved.

### Changed

- Extension distributed as `extensions/freebuff.js`, loaded directly as ESM with no build step.
- Host packages (`@earendil-works/pi-ai`, `pi-agent-core`, `pi-coding-agent`, `pi-tui`, `typebox`)
  declared as `peerDependencies` so Pi supplies a single shared instance of each.
- Package metadata (`description`, `repository`, `bugs`, `homepage`, `engines`) filled in for npm
  and the Pi package gallery.

### Fixed

- `model_select` releases the previous Freebuff session before a different model is used, so stale
  sessions no longer keep counting against free hours.
- `session_shutdown` clears the interactive confirmation callback and releases the session, so
  headless runs do not hang on the session price prompt.
- Duplicate official tool names are skipped at `session_start` instead of failing the whole
  extension when another package already registered them.

### Notes

- `FREEBUFF_APP_VERSION` overrides the client version sent in the desktop identity group.
