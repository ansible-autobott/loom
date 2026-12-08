COMMIT_SHA_SHORT ?= $(shell git rev-parse --short=12 HEAD)
PWD_DIR := ${CURDIR}

# Address the vite dev server binds to. Default keeps it local-only;
# use HOST=0.0.0.0 to reach it from other devices on the LAN (e.g. a phone).
HOST ?= localhost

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

test-watch: ## run tests in watch mode
	@npm run test:watch

# The gates of `make check`, the fast run of the pre-commit hook (lefthook.yml), and of `make verify`, the full run of
# CI, the release workflow and `make tag`. verify does not call check: one list each, so no gate runs twice. coverage
# runs the unit tests, so verify has no test of its own.
CHECK_TARGETS := lint fmt-check type-check test
VERIFY_TARGETS := lint fmt-check type-check coverage build license-check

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

.PHONY: default prepare fmt run build lint fmt-check type-check test coverage license-check test-watch check verify help
help: # Display this help.
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z_0-9-]+:.*?##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)
