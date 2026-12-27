#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
[ -x /usr/local/bin/manabi-update ] || { echo "manabi-update is missing. Create the server with deploy/aws.yaml first."; exit 1; }

cat > /etc/systemd/system/manabi-auto-update.service <<UNIT
[Unit]
Description=Update Manabi when main changes
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
ExecStart="$PWD/deploy/auto-update.sh"
StateDirectory=manabi
TimeoutStartSec=45min
UNIT

cat > /etc/systemd/system/manabi-auto-update.timer <<'UNIT'
[Unit]
Description=Check for Manabi updates every minute

[Timer]
OnBootSec=2min
OnActiveSec=5s
OnUnitInactiveSec=1min
AccuracySec=5s

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable manabi-auto-update.timer
systemctl restart manabi-auto-update.timer
echo "Automatic updates are on. Follow them with: sudo journalctl -fu manabi-auto-update"
