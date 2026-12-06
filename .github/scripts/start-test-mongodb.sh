#!/usr/bin/env bash
# CI only: starts an isolated single-node replica set with authentication for the test
# database. Credentials are generated for this run under the runner's temporary
# directory and are never printed. The replica set and users are created afterwards by
# `npm run test:db` / `npm run test:e2e`.
set -euo pipefail

: "${BANKMANAGER_DB_HOME:?}" "${MONGODB_IMAGE:?}" "${RUNNER_TEMP:?}"
PORT=27118
KEYFILE="$RUNNER_TEMP/mongodb.keyfile"

npm run db:prepare -- test

# mongod runs as user 999 in the image and requires a private key file.
sudo install -m 400 -o 999 -g 999 "$BANKMANAGER_DB_HOME/secrets/test.keyfile" "$KEYFILE"

docker run --detach --name bankmanager-test-mongodb --network host \
  --volume "$KEYFILE:/etc/mongodb.keyfile:ro" \
  "$MONGODB_IMAGE" \
  mongod --replSet rs0 --bind_ip 127.0.0.1 --port "$PORT" --auth \
  --keyFile /etc/mongodb.keyfile --wiredTigerCacheSizeGB 0.25 --oplogSize 128

for _ in $(seq 1 120); do
  if docker exec bankmanager-test-mongodb mongosh --quiet --port "$PORT" \
    --eval 'db.adminCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
    echo "MongoDB is ready."
    exit 0
  fi
  sleep 1
done

echo "MongoDB did not become ready in time." >&2
docker logs --tail 50 bankmanager-test-mongodb >&2
exit 1
