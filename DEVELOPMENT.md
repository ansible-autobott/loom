# Developing loom

Everything runs through `make`; `make help` lists the targets. CI runs the same targets, so a
local run and a CI run cannot disagree.

## Prerequisites

- Node, at the major version in `.nvmrc` (`nvm use` picks it up).
- `curl`, `tar`, `zip` and `unzip`, for the pinned tools and the release zip.
- Linux or macOS, on amd64 or arm64: the pinned tools exist for those four platforms.

## Run it

1. `make prepare` installs the dependencies exactly as `package-lock.json` pins them (`npm ci`).
   Add or bump a dependency with `npm install` and commit the changed lock file.
2. `make run` starts the dev server at `/transmission/web/`. It proxies the RPC to
   `TRANSMISSION_URL` (default `http://localhost:9091`) and adds Basic auth from
   `TRANSMISSION_USER` and `TRANSMISSION_PASSWORD`. Use `HOST=0.0.0.0` to reach it from a phone;
   anyone on the LAN who reaches it then gets the proxy's credentials.

   For a daemon behind a reverse proxy or an SSO login, open a tunnel yourself
   (`ssh -L 9091:127.0.0.1:9091 myserver`), then run `make run` as usual.
3. `make build` writes the production build to `dist/`. You can point `TRANSMISSION_WEB_HOME` at
   it directly while you work.

## Checks

Two runs, each made of gates. Each run runs every gate, then fails if any failed, so one run
reports every problem.

- `make check` is the fast run: `lint`, `fmt-check`, `type-check`, `test`. The pre-commit hook
  runs it.
- `make verify` is the full run: `lint`, `fmt-check`, `type-check`, `coverage`, `build`,
  `license-check`, `spell`, `secrets`, `lint-actions`. The PR check (`ci / verify`), the release
  workflow and `make tag` run it.

Each gate is a make target of its own:

| Target | What it checks |
|---|---|
| `lint` | ESLint (`eslint.config.js`). A warning fails it too. |
| `fmt-check` | Prettier formatting. `make fmt` fixes it. |
| `type-check` | `vue-tsc`. |
| `test` / `coverage` | The Vitest suite; `coverage` also gates on the thresholds in `vitest.config.ts`. |
| `build` | The production build, so a broken bundle fails the PR and not the release. |
| `license-check` | Every production dependency's license is on the allowlist of `licenses.json`. |
| `spell` | typos (`_typos.toml`). |
| `secrets` | gitleaks over the working tree, untracked files included (`.gitleaks.toml`). |
| `lint-actions` | actionlint and zizmor over `.github/workflows`. |

Two checks run outside `verify`:

- `make secrets-range BASE=<commit>` scans the commits `BASE..HEAD` for secrets. CI runs it on
  the commits of each PR.
- `make audit` runs `npm audit` on the production dependencies. Its database changes daily, so
  the same commit can pass today and fail tomorrow. `.github/workflows/audit.yml` runs it every
  day, and `make tag` runs it before a release.

### Coverage floor

The thresholds in `vitest.config.ts` are a floor: the coverage measured when the gate was
added, each rounded down to a multiple of 5. Raise them as coverage grows. Never lower one to
make a change pass; add the missing tests instead.

### Dependency licenses

`licenses.json` holds the allowed SPDX licenses, all compatible with loom's GPL-3.0-or-later.
The same rule runs in two places: `make license-check` over the production dependency tree, and
the production build over what it bundles. The build also writes the notices of every bundled
package to `dist/THIRD_PARTY_LICENSES.txt`, which ships in the release zip.

When a package's metadata is wrong but its real license is fine, add an override to
`licenses.json`, keyed `<name>@<version>`, with `license` (the real SPDX id) and `checked` (where
you confirmed it, a URL). An override covers that version only, so an upgrade gets checked
again. A package with a license off the list is not allowed: find another package.

CSS, fonts and the service worker's workbox runtime never pass through the bundler as JS, so
the plugin cannot see them. `vite.config.ts` lists those packages by name; update the list when
`src/main.ts` gains or drops a CSS import, or the workbox modules in `dist/workbox-*.js` change.

A package another one bundles into its own dist is invisible to the plugin too: SortableJS
ships inside `vue-draggable-plus`. Its notice is written out in `scripts/licenses.mjs`
(`inlinedNotices`), and `scripts/licenses.spec.ts` fails when the bundled version moves.

## Tools

The npm tools (ESLint, Prettier, Vitest, lefthook) are pinned by `package-lock.json`. gitleaks,
actionlint, shellcheck, typos and zizmor are release binaries: `make tools`, or the first target
that needs one, downloads them into `bin/` and checks each archive against the sha256 pinned in
the Makefile. To bump one, change its version and its four sums together; the Makefile comment
says where the sums come from.

## Git hooks

`make hooks` installs the pre-commit hook of `lefthook.yml`, which runs `make check`.

lefthook refuses to install when git's `core.hooksPath` is set, for example to a global hooks
folder. `make hooks` does not override that, since it would change your git setup. You have two
options:

1. Use this repo's own hooks folder. Run `git config --local core.hooksPath .git/hooks`, then
   `npx lefthook install --force`. The local setting wins over the global one for this repo only,
   and `--force` installs into `.git/hooks`; your global hooks folder stays as it is, and its
   hooks no longer run in this repo.
2. Keep your global hooks, and call `make check` from your own pre-commit hook.

## Releasing

1. Merge the work into `main` through a PR, so `ci / verify` passed on it.
2. On an up-to-date, clean `main`, run `make tag version=v1.2.3`. Use a suffix
   (`v1.2.3-rc1`) for a pre-release.

`make tag` checks the version format, the branch and a clean tree. It refuses a tag that
already exists, locally or on origin: a published release is never moved or replaced, so
release a fix under a new version. It then runs `make verify` and `make audit`, and creates and
pushes an annotated tag.

The pushed tag starts `.github/workflows/release.yml`. It runs `make verify` again, then
`make package version=<tag>`, and creates the GitHub release with generated notes and two files:

- `loom-v1.2.3.zip`: the build, flat (`index.html` at the top), plus `LICENSE`,
  `THIRD_PARTY_LICENSES.txt` and `config.json.defaults`. The About screen shows `1.2.3`.
- `loom-v1.2.3.zip.sha256`: its checksum, for `sha256sum -c`.

`make package version=v1.2.3` builds the same zip locally.

## GitHub settings

These live in the repository settings, not in the repo, so set them by hand:

1. Add a ruleset on `main` that requires the `ci / verify` status check before a merge.
2. Optionally, add a tag ruleset that limits who may create `v*` tags.
