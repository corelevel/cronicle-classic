# Cronicle Classic Changelog

## Version v0.1.0

> Dec 2x, 2026

Cronicle Classic starts its release series at v0.1.0, based on Cronicle v0.9.149.

### Upgrade notes

- Fresh Linux installations run the service and its jobs as the dedicated `cronicle-classic` system user. Upgrades preserve the existing service account.
- Upgrading from upstream Cronicle to Cronicle Classic requires **Cronicle 0.9.149 or later**.
- **Node.js 26.0.0 or later is required** on every primary and worker. The daemon and installer exit on older versions.
- The generated systemd unit is now `cronicleclassic.service`. On an in-place upgrade, check whether `cronicle.service` is still enabled and update scripts or monitoring that use the old name. Non-root npm installs now skip startup service registration.
- To switch from upstream Cronicle, install the fork explicitly. The existing `bin/control.sh upgrade` command uses the installer already on disk. After migration, `upgrade` defaults to the fork’s `master` branch. Use `upgrade --branch dev` for the development branch or `upgrade <version>` for a tagged release.

### Dependencies

- Updated `engine.io-client` from 6.6.8 to 6.6.9.
- Updated `nanoid` from 3.3.18 to 3.3.20.
- Updated `ws` from 8.21.0 to 8.23.0.
- Updated the Material Design Icons font from `mdi` 1.9.33 to `@mdi/font` 7.4.47.

### Fixes

- The plugin editor now identifies duplicate parameter IDs and prompts for a unique ID.
- When an event-error notification reaches the daily email limit, the scheduler logs the limit without throwing an exception.
