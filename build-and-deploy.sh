#!/usr/bin/env bash
set -euo pipefail

TV_IP="${1:-10.0.0.119}"
CUSTOM_DIR="/opt/moonlight-tizen-ui"
IMAGE="ghcr.io/oneliberty/moonlight-chrome-tizen:samsung_wasm"

echo "=== Building Moonlight-Custom.wgt (target: ${TV_IP}) ==="

podman run --rm --network=host \
  -v "${CUSTOM_DIR}:/custom:Z" \
  "${IMAGE}" bash -c '
    set -euo pipefail

    echo "--- Step 1: Unpack base Moonlight.wgt ---"
    rm -rf /tmp/widget
    mkdir -p /tmp/widget
    unzip -q /home/moonlight/Moonlight.wgt -d /tmp/widget

    echo "--- Step 2: Remove old signatures & overlay custom UI ---"
    rm -f /tmp/widget/author-signature.xml /tmp/widget/signature1.xml
    cp -f /custom/index.html /tmp/widget/index.html
    cp -f /custom/static/css/style.css /tmp/widget/static/css/style.css
    cp -f /custom/static/js/utils.js /tmp/widget/static/js/utils.js
    cp -f /custom/platform/*.js /tmp/widget/platform/

    echo "--- Step 3: Syntax check (node --check) ---"
    for f in /custom/static/js/utils.js /custom/platform/*.js; do
      echo "Checking $f"
      node --check "$f"
    done

    echo "--- Step 4: Check forbidden ES2020 tokens (?. and ??) ---"
    if grep -rnE "\?\.|\?\?" /custom/static/js/utils.js /custom/platform/*.js; then
      echo "ERROR: Found ES2020 token incompatible with Tizen 5.5 Chromium 69!"
      exit 1
    fi
    echo "ES2017 token check OK."

    echo "--- Step 5: Package & sign with Tizen CLI ---"
    sed -i "s|/home/moonlight/tizen-studio-data/keystore/author/Moonlight.pwd||" /home/moonlight/tizen-studio-data/profile/profiles.xml
    sed -i "s|/home/moonlight/tizen-studio-data/tools/certificate-generator/certificates/distributor/tizen-distributor-signer.pwd|tizenpkcs12passfordsigner|" /home/moonlight/tizen-studio-data/profile/profiles.xml
    expect -c "
      set timeout -1
      spawn tizen package -t wgt -- /tmp/widget
      expect \"Author password:\"
      send -- \"1234\r\"
      expect {
        \"Yes: (Y), No: (N) ?\" { send -- \"N\r\"; exp_continue }
        eof
      }
    "

    OUT_WGT=$(find /tmp/widget -maxdepth 1 -name "*.wgt" | head -n 1)
    if [ -z "$OUT_WGT" ] || [ ! -s "$OUT_WGT" ]; then
      echo "ERROR: Packaged WGT not found!"
      exit 1
    fi
    cp -f "$OUT_WGT" /custom/Moonlight-Custom.wgt
    echo "Packaged OK:"
    ls -lh /custom/Moonlight-Custom.wgt
  '

if [ "${TV_IP}" != "--build-only" ]; then
  echo "--- Step 6: Install natively from host via SDB & tizen CLI (${TV_IP}:26101) ---"
  TMPDIR=$(mktemp -d /tmp/tizen-install.XXXXXX)
  CID=""
  cleanup() {
    /home/moonlight/tizen-studio/tools/sdb kill-server >/dev/null 2>&1 || true
    rm -f /home/moonlight/tizen-studio /home/moonlight/tizen-studio-data
    rmdir /home/moonlight 2>/dev/null || true
    [ -n "$CID" ] && podman rm -f "$CID" >/dev/null 2>&1 || true
    rm -rf "$TMPDIR"
  }
  trap cleanup EXIT

  CID=$(podman create "${IMAGE}")
  podman cp "${CID}:/home/moonlight/tizen-studio" "${TMPDIR}/tizen-studio"
  podman cp "${CID}:/home/moonlight/tizen-studio-data" "${TMPDIR}/tizen-studio-data"
  podman rm -f "${CID}" >/dev/null
  CID=""

  mkdir -p /home/moonlight
  ln -sfn "${TMPDIR}/tizen-studio" /home/moonlight/tizen-studio
  ln -sfn "${TMPDIR}/tizen-studio-data" /home/moonlight/tizen-studio-data

  export PATH="/home/moonlight/tizen-studio/tools/ide/bin:/home/moonlight/tizen-studio/tools:/home/moonlight/tizen-studio/jdk/bin:${PATH}"
  /home/moonlight/tizen-studio/tools/sdb kill-server >/dev/null 2>&1 || true
  /home/moonlight/tizen-studio/tools/sdb start-server
  sleep 1
  /home/moonlight/tizen-studio/tools/sdb connect "${TV_IP}:26101"
  sleep 1
  /home/moonlight/tizen-studio/tools/sdb devices
  DEV_ID=$(/home/moonlight/tizen-studio/tools/sdb devices | awk -v ip="${TV_IP}:26101" '$1 == ip && $2 == "device" { print $3; exit }')
  if [ -z "${DEV_ID}" ]; then
    echo "SDB_CONNECT_FAILED"
    exit 20
  fi
  echo "Installing ${CUSTOM_DIR}/Moonlight-Custom.wgt to ${DEV_ID} ..."
  tizen install -n "${CUSTOM_DIR}/Moonlight-Custom.wgt" -t "${DEV_ID}"
  echo "INSTALL_COMPLETE"
fi
