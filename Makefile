COMMIT_SHA_SHORT ?= $(shell git rev-parse --short=12 HEAD)
PWD_DIR := ${CURDIR}

# Address the vite dev server binds to. Default keeps it local-only;
# use HOST=0.0.0.0 to reach it from other devices on the LAN (e.g. a phone).
HOST ?= localhost

default: help

prepare: ## run dev preparation
	@npm install

fmt: ## format code
	@npm run format

type-check: ## check correct types
	@npm run type-check

# The dev server proxies /transmission/rpc to TRANSMISSION_URL (default http://localhost:9091).
# With HOST=0.0.0.0 anyone on the LAN who reaches it gets the proxy's credentials.
run: ## run the local dev server (TRANSMISSION_URL, TRANSMISSION_USER, TRANSMISSION_PASSWORD; HOST=0.0.0.0 to expose it on the LAN)
	@npm run dev -- --host $(HOST)

build: ## build a production release
	@npm run build

##@ Testing

test: ## run all tests
	@npm test

test-watch: ## run tests in watch mode
	@npm run test:watch

#==========================================================================================
#  Help
#==========================================================================================
.PHONY: help
help: # Display this help.
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z_0-9-]+:.*?##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)
