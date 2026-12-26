#!/bin/sh
# Run from the installation directory, just like pixl-boot.
set -eu

if [ "$(id -u)" != 0 ]; then
    echo "Register the startup service as root." >&2
    exit 1
fi

template=packaging/systemd/cronicleclassic.service.in
if [ "$#" -gt 0 ]; then
    if [ "$#" -ne 2 ] || [ "$1" != --unit-template ]; then
        echo "Usage: register-service.sh [--unit-template FILE]" >&2
        exit 1
    fi
    template=$2
fi

account=cronicle-classic
marker=.cronicle-service-account

# Existing installations retain their service identity. A staged dist already
# contains a config, but starts without runtime data.
if [ ! -f "$marker" ] && [ "${CRONICLE_INSTALL_UPGRADE:-0}" != 1 ] &&
   [ ! -e data ] && { [ ! -e conf ] || { [ -f .cronicle-build ] && [ ! -e logs ]; }; }; then
    if ! id "$account" >/dev/null 2>&1; then
        if [ "$(uname -s)" != Linux ]; then
            echo "Create the $account system account before registering the service." >&2
            exit 1
        fi
        useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /bin/false "$account"
    fi
    if [ "$(id -u "$account")" = 0 ] || [ "$(id -g "$account")" = 0 ]; then
        echo "The $account service account needs a non-root UID and primary GID." >&2
        exit 1
    fi

    # The marker lives alongside root-owned application code. Write it before
    # creating runtime directories so an interrupted install can be retried.
    touch "$marker"
fi

if [ -f "$marker" ]; then
    uid=$(id -u "$account")
    gid=$(id -g "$account")
    [ "$uid" != 0 ] && [ "$gid" != 0 ] || exit 1
    for dir in logs data queue; do
        if [ -L "$dir" ]; then
            echo "Expected a runtime directory at $dir." >&2
            exit 1
        fi
        mkdir -p "$dir"
        chown "$uid:$gid" "$dir"
        chmod 700 "$dir"
    done
fi
if [ "$(uname -s)" = Linux ] && command -v systemctl >/dev/null 2>&1; then
    unit=cronicleclassic.service
    unit_dir=/etc/systemd/system
    # Stage on the destination filesystem so replacement is atomic.
    staging=$(mktemp -d "$unit_dir/.cronicleclassic.XXXXXX")
    trap 'rm -rf "$staging"' EXIT
    node bin/render-systemd-unit.js "$template" "$(pwd -P)" > "$staging/$unit"
    chmod 644 "$staging/$unit"
    if command -v systemd-analyze >/dev/null 2>&1; then
        systemd-analyze verify "$staging/$unit"
    fi
    mv -f "$staging/$unit" "$unit_dir/$unit"
    systemctl daemon-reload
    systemctl enable "$unit"
    exit 0
fi
if [ "$#" -gt 0 ]; then
    echo "--unit-template requires Linux with systemd." >&2
    exit 1
fi

# The pixl-boot CLI prints registration errors but exits successfully.
exec node -e '
    const pkg = require("./package.json");
    require("pixl-boot").install({ name: pkg.name, script: pkg.bin }, err => {
        if (err) {
            console.error("Service registration failed:", err.message);
            process.exitCode = 1;
        }
    });
'
