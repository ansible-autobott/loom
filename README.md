# loom

A web interface for [Transmission](https://transmissionbt.com), built with Vue 3 and PrimeVue.
It replaces the stock web UI: filter and sort your torrents, add and remove them, inspect files,
peers and trackers, and change the daemon's settings, on desktop or phone.

**Requires Transmission 4.1 or later.** Loom speaks only the JSON-RPC 2.0 API of 4.1+.

## Install

Transmission serves any web UI from the folder in `TRANSMISSION_WEB_HOME`. Build loom
(`make prepare && make build`, see below) and point that variable at the resulting `dist/` folder.

**Linux (systemd)**

1. Run `sudo systemctl edit transmission-daemon`.
2. Add these lines, using the absolute path of your `dist/` folder:
   ```ini
   [Service]
   Environment=TRANSMISSION_WEB_HOME=/path/to/loom/dist
   ```
3. Run `sudo systemctl restart transmission-daemon`.

**Windows**

1. Open "Edit the system environment variables" and add a system variable
   `TRANSMISSION_WEB_HOME` set to the full path of `dist`.
2. Restart the Transmission service (or the app, then sign out and in if it does not pick it up).

**macOS**

1. Quit Transmission.
2. Run `launchctl setenv TRANSMISSION_WEB_HOME /path/to/loom/dist`.
3. Start Transmission again.

Loom is then served at `http://host:9091/transmission/web/`. Transmission's own Basic auth
applies; loom stores no credentials.

## config.json

Copy `config.json.defaults` in the web root to `config.json` to change the defaults for everyone
who opens loom. Keys: `NOTATION_24H`, `SWITCH_COLORS`, `WRAP_HEADER`, `COMMON_PATH` (download
folders offered in dialogs), `COLUMNS` (label, width, enabled), `SORT_COLUMN`, `SORT_DIRECTION`,
`SHOW_DISK_USAGE`, `POLL_INTERVAL_MS`, `PEER_COUNTRY_LOOKUP`. A user's own choices in Settings
override the file. A rebuild wipes `dist/`, so keep `config.json` outside it and copy it in after
each build, or deploy `dist/` to a separate web root.

## Mobile and PWA

On a phone the filters open as a bottom sheet and each torrent is a stacked row. Loom can be
installed as an app, which needs HTTPS. The service worker caches only the static app shell and
never `/rpc`.

## Development

1. `make prepare` installs the dependencies.
2. `make run` starts the dev server at `/transmission/web/`. It proxies the RPC to
   `TRANSMISSION_URL` (default `http://localhost:9091`) and adds Basic auth from
   `TRANSMISSION_USER` and `TRANSMISSION_PASSWORD`. Use `HOST=0.0.0.0` to reach it from a phone.

   For a daemon behind a reverse proxy or an SSO login, open a tunnel yourself
   (`ssh -L 9091:127.0.0.1:9091 myserver`), then run `make run` as usual.
3. `make test` type-checks and runs the tests.
4. `make build` writes `dist/`.
