#!/bin/sh
set -eu
data_dir="${HKJC_DATA_DIR:-/data}"
mkdir -p "${data_dir}/cache"
chown -R nextjs:nodejs "${data_dir}"
exec runuser -u nextjs -- node server.js
