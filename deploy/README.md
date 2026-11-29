# Deployment helpers

These are the host-level pieces that are already live on the VPS.

## Journal backup

The live journal is `/srv/hledger-web/journal` (local working copy). The Synology copy is backup
only. Install:

```sh
install -m 0755 deploy/hledger-web-backup /usr/local/bin/hledger-web-backup
install -m 0644 deploy/hledger-web-backup.service /etc/systemd/system/
install -m 0644 deploy/hledger-web-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hledger-web-backup.timer
systemctl start hledger-web-backup.service
```

The script expects:

- the `nas` rclone remote configured for root (`/root/.config/rclone/rclone.conf`)
- `/srv/hledger-web/journal` owned by uid/gid 1000
- the shared Postgres container named `systemd-postgres`
- the app database `hledger_web`

Restore checks:

```sh
rclone copy nas:/documents/ledger/backups/hledger-web/<timestamp> /tmp/hledger-restore --ignore-checksum
hledger -f /tmp/hledger-restore/main.ledger check
sha256sum /tmp/hledger-restore/main.ledger

rclone cat nas:/backup/Postgres/hledger_web/hledger_web-<timestamp>.dump \
  | podman exec -i systemd-postgres pg_restore --list
```
