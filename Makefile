COMMIT_SHA_SHORT ?= $(shell git rev-parse --short=12 HEAD)
PWD_DIR := ${CURDIR}

# Address the vite dev server binds to. Default keeps it local-only;
# use HOST=0.0.0.0 to reach it from other devices on the LAN (e.g. a phone).
HOST ?= localhost

#==========================================================================================
#  Tool versions: the one place local make and CI read them from
#==========================================================================================
# The npm tools (ESLint, Prettier, Vitest, lefthook, ...) are pinned by package-lock.json. The tools below are release
# binaries: `make tools` (or the first target that needs one) downloads them into TOOLS_BIN, the version in the file
# name, and checks each archive against the sha256 pinned here per platform. A checksums file from the same release
# would catch a corrupt download but not a compromised release; a pinned sha256 catches both. Bump a version together
# with its four sums, taken from the digest GitHub lists per asset
# (gh release view --repo <owner/repo> <version> --json assets) and checked against a download of your own.
GITLEAKS_VERSION := v8.30.1
GITLEAKS_SHA256_linux_amd64 := 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
GITLEAKS_SHA256_linux_arm64 := e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080
GITLEAKS_SHA256_darwin_amd64 := dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709
GITLEAKS_SHA256_darwin_arm64 := b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5
ACTIONLINT_VERSION := v1.7.12
ACTIONLINT_SHA256_linux_amd64 := 8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8
ACTIONLINT_SHA256_linux_arm64 := 325e971b6ba9bfa504672e29be93c24981eeb1c07576d730e9f7c8805afff0c6
ACTIONLINT_SHA256_darwin_amd64 := 5b44c3bc2255115c9b69e30efc0fecdf498fdb63c5d58e17084fd5f16324c644
ACTIONLINT_SHA256_darwin_arm64 := aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f
# actionlint runs the shell of workflow run: blocks through this shellcheck, never one found on PATH, so a CI runner
# with its own shellcheck gets the same result as a local run.
SHELLCHECK_VERSION := v0.12.0
SHELLCHECK_SHA256_linux_amd64 := 11b3672390576d2dc9d7172d52d51a90f917100b07e0f840a1a96bcc6bc9294e
SHELLCHECK_SHA256_linux_arm64 := 67c620344c90f87fe229844d537bc45499c9e6bb93efeb136d0ccf05b6f51aed
SHELLCHECK_SHA256_darwin_amd64 := 5d7d970bb3b1f4bbc085bb832931732628969873df9e13678cd0204ab540fc65
SHELLCHECK_SHA256_darwin_arm64 := c014f7e5f766d68c9ce6f2cd322f8c2b7e531dc7ad7f008b30ec76b6d606a307
TYPOS_VERSION := v1.53.0
TYPOS_SHA256_linux_amd64 := e9f7ad767336661a22b4977e929bdb8fef3d3d1ddb630e0cace651058e762681
TYPOS_SHA256_linux_arm64 := 836dc050ba38f728ec8ed35ecb6d47d2959a8a6a9f22003c2dac0e08e605f7e6
TYPOS_SHA256_darwin_amd64 := 5324d78ad8e0ee0579e515fdfb473c5730b5c76ebbc3da99832f5c48bd08e3b2
TYPOS_SHA256_darwin_arm64 := a4877e9ec7062dcd4115a65184c31452dbdc59f06e42c81e13a2230710d92717
ZIZMOR_VERSION := v1.33.1
ZIZMOR_SHA256_linux_amd64 := 3e6a301c7a820a2501915f5a9de8c0486da82bdec7965f068477538a98743d43
ZIZMOR_SHA256_linux_arm64 := aa487c792a7cbbe86e4f8dccd3b66de33b3b51813c090aaa0842d7ea08a3fc35
ZIZMOR_SHA256_darwin_amd64 := 8b609d38243c6dd6ddd29bf93d02d886eb507383fe4735b1cde73e66e4de4f29
ZIZMOR_SHA256_darwin_arm64 := 68516d45723aac36e9c87c47d56e8418009fcb919c6ceb44514d85b9d0c1c011

# Where and for which platform `make tools` downloads. Override TOOLS_OS and TOOLS_ARCH together with another TOOLS_BIN
# to fetch for another platform (TOOLS_OS=darwin TOOLS_ARCH=arm64 TOOLS_BIN=/tmp/darwin-tools make tools).
TOOLS_BIN ?= $(CURDIR)/bin
TOOLS_OS ?= $(shell uname -s | tr '[:upper:]' '[:lower:]')
TOOLS_ARCH ?= $(shell uname -m | sed -e 's/^x86_64$$/amd64/' -e 's/^aarch64$$/arm64/')
SHA256 ?= $(shell command -v sha256sum >/dev/null 2>&1 && echo sha256sum || echo 'shasum -a 256')

GITLEAKS := $(TOOLS_BIN)/gitleaks-$(GITLEAKS_VERSION)
# gitleaks names its archives gitleaks_<version>_<os>_<arch> with x64 for amd64.
GITLEAKS_ARCH = $(patsubst amd64,x64,$(TOOLS_ARCH))
ACTIONLINT := $(TOOLS_BIN)/actionlint-$(ACTIONLINT_VERSION)
SHELLCHECK := $(TOOLS_BIN)/shellcheck-$(SHELLCHECK_VERSION)
# shellcheck names its archives shellcheck-<version>.<os>.<arch> with x86_64 and aarch64.
SHELLCHECK_ARCH = $(patsubst arm64,aarch64,$(patsubst amd64,x86_64,$(TOOLS_ARCH)))
TYPOS := $(TOOLS_BIN)/typos-$(TYPOS_VERSION)
# typos names its archives typos-<version>-<target> with Rust target triples (static musl builds on linux).
TYPOS_TARGET = $(patsubst arm64,aarch64,$(patsubst amd64,x86_64,$(TOOLS_ARCH)))-$(patsubst darwin,apple-darwin,$(patsubst linux,unknown-linux-musl,$(TOOLS_OS)))
ZIZMOR := $(TOOLS_BIN)/zizmor-$(ZIZMOR_VERSION)
# zizmor names its archives zizmor-<target> with Rust target triples (glibc builds on linux), no version in the name.
ZIZMOR_TARGET = $(patsubst arm64,aarch64,$(patsubst amd64,x86_64,$(TOOLS_ARCH)))-$(patsubst darwin,apple-darwin,$(patsubst linux,unknown-linux-gnu,$(TOOLS_OS)))

default: help

prepare: ## install the dependencies exactly as package-lock.json pins them (npm ci)
	@npm ci

fmt: ## format code
	@npm run format

# The dev server proxies /transmission/rpc to TRANSMISSION_URL (default http://localhost:9091).
# With HOST=0.0.0.0 anyone on the LAN who reaches it gets the proxy's credentials.
run: ## run the local dev server (TRANSMISSION_URL, TRANSMISSION_USER, TRANSMISSION_PASSWORD; HOST=0.0.0.0 to expose it on the LAN)
	@npm run dev -- --host $(HOST)

build: ## build a production release into dist/
	@npm run build

#==========================================================================================
##@ Testing
#==========================================================================================
lint: ## run ESLint (eslint.config.js); a warning fails it too
	@npm run -s lint
	@echo "✅ eslint found no issues"

fmt-check: ## check the code is formatted with prettier (make fmt fixes it)
	@npm run -s format:check

type-check: ## check the types with vue-tsc
	@npm run -s type-check
	@echo "✅ vue-tsc found no type errors"

test: ## run the unit tests
	@npm test

coverage: ## run the unit tests and gate on the coverage thresholds of vitest.config.ts (report in coverage/)
	@npm run -s test:coverage

# The production dependency tree against licenses.json; the build applies the same rule to what it bundles and writes
# dist/THIRD_PARTY_LICENSES.txt. Reads node_modules, so run make prepare first.
license-check: ## fail if a production dependency's license is not allowed by licenses.json
	@node scripts/license-check.mjs

# typos (https://github.com/crate-ci/typos) walks the repo like git (ignored files skipped, dotfiles included) and checks
# docs, comments, strings and identifiers; the exclusions and allowed words are in _typos.toml.
spell: $(TYPOS) ## check docs and code for typos (allowed words and exclusions in _typos.toml)
	@$(TYPOS)
	@echo "✅ typos found no typos"

# gitleaks (https://github.com/gitleaks/gitleaks). `gitleaks dir` scans the files of the working tree, untracked ones
# included, so a new file is caught before it is committed. Its config, .gitleaks-worktree.toml, is the rules of
# .gitleaks.toml plus an allowlist of the gitignored paths. --redact keeps a found secret out of the output, which a CI
# log would publish.
secrets: $(GITLEAKS) ## scan the working tree, untracked files included, for secrets with gitleaks (.gitleaks-worktree.toml)
	@$(GITLEAKS) dir . --config=.gitleaks-worktree.toml --no-banner --redact --verbose
	@echo "✅ gitleaks found no secrets in the working tree"

# The commits BASE..HEAD, so a secret added and removed again inside a branch fails too: `make secrets` no longer sees
# it in the working tree. CI runs it with BASE=HEAD^1: a pull_request run checks out the PR's merge commit, whose first
# parent is the tip of the base branch, so the range is the PR's own commits plus that merge commit. It needs the
# history of the range (CI checks out with fetch-depth: 0): a BASE that is not a local commit fails instead of scanning
# nothing. --remerge-diff (git 2.36+) shows a merge commit as its change against git's own automatic merge, so a
# secret added while resolving a conflict is scanned too. Its config, .gitleaks.toml, has no path allowlist: a gitignored
# file a PR force-adds (.env, say) is scanned like any other.
secrets-range: $(GITLEAKS) ## scan the commits BASE..HEAD for secrets (BASE=<commit>; CI: HEAD^1 of the PR merge commit)
	@if [ -z "$(BASE)" ]; then echo "❌ BASE is not set: make secrets-range BASE=<commit>"; exit 1; fi
	@git rev-parse --quiet --verify "$(BASE)^{commit}" >/dev/null || { echo "❌ BASE $(BASE) is not a local commit"; exit 1; }
	@$(GITLEAKS) git . --config=.gitleaks.toml --no-banner --redact --verbose --log-opts="--remerge-diff $(BASE)..HEAD"
	@echo "✅ gitleaks found no secrets in the commits $(BASE)..HEAD"

# actionlint (https://github.com/rhysd/actionlint) checks the syntax and expressions of every workflow, and the shell of
# run: blocks through the pinned shellcheck; -pyflakes= turns off its python check (no workflow holds python). zizmor
# (https://github.com/zizmorcore/zizmor) audits them for security issues: an action not pinned to a commit SHA, a
# checkout that keeps its credentials, template injection in run:, a cache in a release. --offline makes no GitHub API
# call, so the result depends on the files alone. Both run, then the target fails if either found an issue.
lint-actions: $(ACTIONLINT) $(SHELLCHECK) $(ZIZMOR) ## check the GitHub workflows with actionlint and zizmor
	@fail=0; \
	$(ACTIONLINT) -shellcheck=$(SHELLCHECK) -pyflakes= || { echo "❌ actionlint found issues"; fail=1; }; \
	$(ZIZMOR) --offline .github/workflows || { echo "❌ zizmor found issues"; fail=1; }; \
	if [ $$fail -ne 0 ]; then exit 1; fi; \
	echo "✅ actionlint and zizmor found no issues"

# npm audit of the dependencies the release ships (--omit=dev), failing at high severity. The advisory database changes
# over time, so the same commit can pass today and fail tomorrow: not in verify, but run daily by
# .github/workflows/audit.yml and by make tag before it creates a tag.
audit: ## report known vulnerabilities of the production dependencies with npm audit (not in verify)
	@npm audit --omit=dev --audit-level=high
	@echo "✅ npm audit found no high or critical vulnerabilities"

test-watch: ## run tests in watch mode
	@npm run test:watch

# The gates of `make check`, the fast run of the pre-commit hook (lefthook.yml), and of `make verify`, the full run of
# CI, the release workflow and `make tag`. verify does not call check: one list each, so no gate runs twice. coverage
# runs the unit tests, so verify has no test of its own.
CHECK_TARGETS := lint fmt-check type-check test
VERIFY_TARGETS := lint fmt-check type-check coverage build license-check spell secrets lint-actions

# run-gates: run every make target of the list 1 in order, then fail if any failed, so one run reports every failure.
# 2 names the run in the result line. The + runs the loop under make -n too, so make -n lists the commands of every
# gate.
define run-gates
@+fail=0; \
for target in $(1); do \
	echo "==================== make $$target ===================="; \
	$(MAKE) --no-print-directory $$target || fail=1; \
done; \
if [ $$fail -ne 0 ]; then \
	echo "❌ $(2) failed (see above)"; \
	exit 1; \
fi; \
echo "✅ $(2) passed"
endef

check: ## run the fast gates of the pre-commit hook; runs every one and fails if any fail
	$(call run-gates,$(CHECK_TARGETS),check)

verify: ## run all gates (CI, the release and make tag run it); runs every one and fails if any fail
	$(call run-gates,$(VERIFY_TARGETS),verify)

#==========================================================================================
##@ Release
#==========================================================================================
# The tags release.yml publishes: v1.2.3, or v1.2.3-<suffix> for a pre-release.
TAG_REGEX := ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$$
RELEASE_ZIP = loom-$(version).zip

# The zip a Transmission user unzips into the folder TRANSMISSION_WEB_HOME points at, so it is flat: index.html at its
# root, no dist/ folder. It holds the whole build (config.json.defaults and THIRD_PARTY_LICENSES.txt included) plus
# LICENSE. The build gets the version without its v (LOOM_VERSION), which the About screen shows. The recipe fails when
# the zip's layout is wrong, so a release never ships a zip that unzips into a subfolder.
package: ## build and zip the release into loom-<version>.zip and its .sha256 (version=v1.2.3)
	@echo "$(version)" | grep -Eq '$(TAG_REGEX)' || { echo "❌ version \"$(version)\" must look like v1.2.3 or v1.2.3-rc1: make package version=v1.2.3"; exit 1; }
	@LOOM_VERSION=$(version:v%=%) npm run build
	@rm -f loom-*.zip loom-*.zip.sha256
	@cd dist && zip -qr -X ../$(RELEASE_ZIP) .
	@zip -qj -X $(RELEASE_ZIP) LICENSE
	@$(SHA256) $(RELEASE_ZIP) > $(RELEASE_ZIP).sha256
	@entries=$$(unzip -Z1 $(RELEASE_ZIP)) && \
	for want in index.html LICENSE THIRD_PARTY_LICENSES.txt config.json.defaults; do \
		printf '%s\n' "$$entries" | grep -qx "$$want" || { echo "❌ $(RELEASE_ZIP) has no $$want at its root"; exit 1; }; \
	done && \
	if printf '%s\n' "$$entries" | grep -q '^dist/'; then echo "❌ $(RELEASE_ZIP) nests a dist/ folder"; exit 1; fi
	@echo "✅ $(RELEASE_ZIP) and $(RELEASE_ZIP).sha256"

check-branch: # check the current branch is main
	@current_branch=$$(git symbolic-ref --short HEAD) && \
	if [ "$$current_branch" != "main" ]; then \
		echo "❌ you are on branch '$$current_branch': switch to main to tag a release"; \
		exit 1; \
	fi

check-git-clean: # check the git tree is clean: no staged, unstaged or untracked changes
	@dirty=$$(git status --porcelain) && \
	if [ -n "$$dirty" ]; then \
		echo "❌ git tree is not clean:"; \
		echo "$$dirty"; \
		exit 1; \
	fi

# Runs the checks one after the other, the cheap ones first, and stops at the first that fails: the version format,
# check-branch, check-git-clean, HEAD being the main of origin (so neither a stale main nor an unpushed commit that
# skipped the PR gate gets released), a tag of that name locally or on origin, the whole verify, then audit, before it
# creates any tag. They are recipe lines, not prerequisites, which make -j could run in parallel. TAG_SHA is HEAD when
# make reads the Makefile, before verify starts, and the tag points at it, so a commit made during a long verify is
# never tagged unverified. An existing tag fails the target: it never deletes or moves a tag, because a published
# release's zip must stay what users already downloaded. Release a fix under a new version instead.
tag: TAG_SHA := $(shell git rev-parse --verify HEAD 2>/dev/null)
tag: ## run verify and audit on HEAD, then create and push the tag that publishes a release (version=v1.2.3; main, clean tree)
	@echo "$(version)" | grep -Eq '$(TAG_REGEX)' || { echo "❌ version \"$(version)\" must look like v1.2.3 or v1.2.3-rc1: make tag version=v1.2.3"; exit 1; }
	@[ -n "$(TAG_SHA)" ] || { echo "❌ could not read the HEAD commit"; exit 1; }
	@$(MAKE) --no-print-directory check-branch
	@$(MAKE) --no-print-directory check-git-clean
	@git fetch --quiet origin main || { echo "❌ could not fetch main from origin"; exit 1; }
	@[ "$(TAG_SHA)" = "$$(git rev-parse FETCH_HEAD)" ] || { echo "❌ HEAD is not the main of origin: pull it, or land your commits through a PR, so the tag points at the commit that passed ci / verify"; exit 1; }
	@if git rev-parse --quiet --verify "refs/tags/$(version)" >/dev/null; then echo "❌ tag $(version) already exists locally"; exit 1; fi
	@remote=$$(git ls-remote --tags origin "refs/tags/$(version)") || { echo "❌ could not list the tags of origin"; exit 1; }; \
	if [ -n "$$remote" ]; then echo "❌ tag $(version) already exists on origin"; exit 1; fi
	@$(MAKE) --no-print-directory verify
	@$(MAKE) --no-print-directory audit
	@git tag -a $(version) $(TAG_SHA) -m "Release version: $(version)"
	@git push origin $(version)

#==========================================================================================
##@ Tools
#==========================================================================================
# fetch-release: download a release archive, check it against a pinned sha256, and install one binary from it.
# Arguments: 1 release download URL, 2 archive name, 3 the expected sha256, 4 path of the binary in the archive,
# 5 target file. tar -xf detects the compression. The binary is copied next to the target and renamed onto it, so an
# interrupted run never leaves a half-written tool behind.
define fetch-release
@case "$(TOOLS_OS)/$(TOOLS_ARCH)" in \
	linux/amd64|linux/arm64|darwin/amd64|darwin/arm64) ;; \
	*) echo "❌ no pinned $(notdir $(5)) for $(TOOLS_OS)/$(TOOLS_ARCH): only linux and darwin on amd64 and arm64"; exit 1 ;; \
esac; \
tmp=$$(mktemp -d) && trap 'rm -rf "$$tmp"' EXIT && \
echo "downloading $(1)/$(2)" && \
curl -fsSL --retry 3 -o "$$tmp/$(2)" "$(1)/$(2)" && \
want="$(3)" && \
got=$$($(SHA256) "$$tmp/$(2)" | awk '{ print $$1 }') && \
if [ -z "$$want" ] || [ "$$want" != "$$got" ]; then \
	echo "❌ checksum mismatch for $(2): want '$$want', got '$$got'"; \
	exit 1; \
fi && \
tar -xf "$$tmp/$(2)" -C "$$tmp" "$(4)" && \
chmod +x "$$tmp/$(4)" && \
mkdir -p "$(dir $(5))" && \
cp "$$tmp/$(4)" "$(5).partial" && \
mv -f "$(5).partial" "$(5)" && \
echo "✅ $(5)"
endef

$(GITLEAKS):
	$(call fetch-release,https://github.com/gitleaks/gitleaks/releases/download/$(GITLEAKS_VERSION),gitleaks_$(GITLEAKS_VERSION:v%=%)_$(TOOLS_OS)_$(GITLEAKS_ARCH).tar.gz,$(GITLEAKS_SHA256_$(TOOLS_OS)_$(TOOLS_ARCH)),gitleaks,$@)

$(ACTIONLINT):
	$(call fetch-release,https://github.com/rhysd/actionlint/releases/download/$(ACTIONLINT_VERSION),actionlint_$(ACTIONLINT_VERSION:v%=%)_$(TOOLS_OS)_$(TOOLS_ARCH).tar.gz,$(ACTIONLINT_SHA256_$(TOOLS_OS)_$(TOOLS_ARCH)),actionlint,$@)

$(SHELLCHECK):
	$(call fetch-release,https://github.com/koalaman/shellcheck/releases/download/$(SHELLCHECK_VERSION),shellcheck-$(SHELLCHECK_VERSION).$(TOOLS_OS).$(SHELLCHECK_ARCH).tar.gz,$(SHELLCHECK_SHA256_$(TOOLS_OS)_$(TOOLS_ARCH)),shellcheck-$(SHELLCHECK_VERSION)/shellcheck,$@)

$(TYPOS):
	$(call fetch-release,https://github.com/crate-ci/typos/releases/download/$(TYPOS_VERSION),typos-$(TYPOS_VERSION)-$(TYPOS_TARGET).tar.gz,$(TYPOS_SHA256_$(TOOLS_OS)_$(TOOLS_ARCH)),./typos,$@)

$(ZIZMOR):
	$(call fetch-release,https://github.com/zizmorcore/zizmor/releases/download/$(ZIZMOR_VERSION),zizmor-$(ZIZMOR_TARGET).tar.gz,$(ZIZMOR_SHA256_$(TOOLS_OS)_$(TOOLS_ARCH)),zizmor,$@)

tools: $(GITLEAKS) $(ACTIONLINT) $(SHELLCHECK) $(TYPOS) $(ZIZMOR) ## download the pinned release binaries into bin/

# lefthook (https://github.com/evilmartians/lefthook), pinned in package-lock.json and configured in lefthook.yml: its
# pre-commit hook runs `make check`. Plain `lefthook install`: it refuses when git's core.hooksPath is set (a global
# hooks dir, say), and this target never overrides that, since --force or --reset-hooks-path would change your git
# setup. DEVELOPMENT.md says what to do then.
hooks: ## install the git hooks of lefthook.yml (pre-commit: make check)
	@npx --no-install lefthook install

#==========================================================================================
#  Help
#==========================================================================================
# Print a make variable, so CI reads values from here: `make -s print-VERIFY_TARGETS`. A name make does not know fails,
# so a misspelled name stops CI instead of handing it an empty string.
print-%:
	@if [ "$(origin $*)" = undefined ]; then \
		echo "❌ make variable $* is not defined" >&2; \
		exit 1; \
	fi
	@printf '%s\n' '$($*)'

.PHONY: default prepare fmt run build lint fmt-check type-check test coverage license-check spell secrets secrets-range lint-actions audit test-watch check verify package check-branch check-git-clean tag tools hooks help
help: # Display this help.
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z_0-9-]+:.*?##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)
