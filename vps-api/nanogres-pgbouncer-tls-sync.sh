#!/bin/sh
set -eu

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script as root." >&2
  exit 1
fi

NANOGRES_CERT_DIR=/etc/letsencrypt/live/nanogres.duckdns.org
CERT_DIR=${RENEWED_LINEAGE:-$NANOGRES_CERT_DIR}
if [ ! -s "$CERT_DIR/fullchain.pem" ] || [ ! -s "$CERT_DIR/privkey.pem" ]; then
  echo "Nanogres PgBouncer TLS certificate files are missing in $CERT_DIR." >&2
  exit 1
fi

if ! openssl x509 -in "$CERT_DIR/fullchain.pem" -noout -checkhost nanogres.duckdns.org >/dev/null 2>&1; then
  if [ -n "${RENEWED_LINEAGE:-}" ]; then
    echo "Skipping PgBouncer TLS sync for $CERT_DIR; its certificate does not cover nanogres.duckdns.org."
    exit 0
  fi
  echo "Nanogres PgBouncer TLS certificate in $CERT_DIR does not cover nanogres.duckdns.org." >&2
  exit 1
fi

install -d -o root -g postgres -m 0750 /etc/nanogres/pgbouncer
install -o root -g postgres -m 0640 "$CERT_DIR/fullchain.pem" /etc/nanogres/pgbouncer/server.crt
install -o root -g postgres -m 0640 "$CERT_DIR/privkey.pem" /etc/nanogres/pgbouncer/server.key

for service in nanogres-pgbouncer-runtime.service nanogres-pgbouncer-migrations.service nanogres-pgbouncer-identity-runtime.service nanogres-pgbouncer-identity-migrations.service; do
  if systemctl is-active --quiet "$service"; then
    systemctl reload "$service"
  fi
done
