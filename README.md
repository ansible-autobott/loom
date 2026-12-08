# loom

A web interface for [Transmission](https://transmissionbt.com), built with Vue 3 and PrimeVue.
It replaces the stock web UI: filter and sort your torrents, add and remove them, inspect files,
peers and trackers, and change the daemon's settings, on desktop or phone.

**Requires Transmission 4.1 or later.** Loom speaks only the JSON-RPC 2.0 API of 4.1+.

## Install

Transmission serves any web UI from the folder in `TRANSMISSION_WEB_HOME`.

1. Download `loom-vX.Y.Z.zip` from the
   [latest release](https://github.com/ansible-autobott/loom/releases/latest). The `.sha256` file
   next to it lets you check the download (`sha256sum -c loom-vX.Y.Z.zip.sha256`).
2. Unzip it into an empty folder, for example `/opt/loom`. `index.html` sits at the top of the zip.
3. Point `TRANSMISSION_WEB_HOME` at that folder, as below for your system.

To build loom from source instead, see [DEVELOPMENT.md](DEVELOPMENT.md).

**Linux (systemd)**

1. Run `sudo systemctl edit transmission-daemon`.
2. Add these lines, using the absolute path of your loom folder:
   ```ini
   [Service]
   Environment=TRANSMISSION_WEB_HOME=/opt/loom
   ```
3. Run `sudo systemctl restart transmission-daemon`.

**Windows**

1. Open "Edit the system environment variables" and add a system variable
   `TRANSMISSION_WEB_HOME` set to the full path of your loom folder.
2. Restart the Transmission service (or the app, then sign out and in if it does not pick it up).

**macOS**

1. Quit Transmission.
2. Run `launchctl setenv TRANSMISSION_WEB_HOME /path/to/loom`.
3. Start Transmission again.

Loom is then served at `http://host:9091/transmission/web/`. Transmission's own Basic auth
applies; loom stores no credentials.

To upgrade, empty the folder and unzip the new release into it. Keep your `config.json` (below)
and copy it back.

## config.json

Copy `config.json.defaults` in the web root to `config.json` to change the defaults for everyone
who opens loom. Keys: `NOTATION_24H`, `SWITCH_COLORS`, `WRAP_HEADER`, `COMMON_PATH` (download
folders offered in dialogs), `COLUMNS` (label, width, enabled), `SORT_COLUMN`, `SORT_DIRECTION`,
`SHOW_DISK_USAGE`, `POLL_INTERVAL_MS`, `PEER_COUNTRY_LOOKUP`. A user's own choices in Settings
override the file. An upgrade replaces the folder's content, so keep a copy of `config.json`
outside it and copy it back after each upgrade.

## Mobile and PWA

On a phone the filters open as a bottom sheet and each torrent is a stacked row. Loom can be
installed as an app, which needs HTTPS. The service worker caches only the static app shell and
never `/rpc`.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) to run, test, build and release loom.

## License

Loom is licensed under the [GNU General Public License v3.0 or later](LICENSE)
(GPL-3.0-or-later). The release zip lists the licenses of the third-party code it bundles in
`THIRD_PARTY_LICENSES.txt`.
