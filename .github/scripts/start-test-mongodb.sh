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

start_container() {
  docker rm --force bankmanager-test-mongodb >/dev/null 2>&1 || true
  docker run --detach --name bankmanager-test-mongodb --network host     --volume "$KEYFILE:/etc/mongodb.keyfile:ro"     "$MONGODB_IMAGE"     mongod --replSet rs0 --bind_ip 127.0.0.1 --port "$PORT" --auth     --keyFile /etc/mongodb.keyfile --wiredTigerCacheSizeGB 0.25 --oplogSize 128
}

# Waits for the server. Gives up early when the container has stopped, so a crash is
# reported with its log instead of after the full wait.
wait_ready() {
  for _ in $(seq 1 90); do
    if [ "$(docker inspect --format '{{.State.Running}}' bankmanager-test-mongodb 2>/dev/null)" != "true" ]; then
      return 1
    fi
    if docker exec bankmanager-test-mongodb mongosh --quiet --port "$PORT"       --eval 'db.adminCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

for attempt in 1 2; do
  start_container
  if wait_ready; then
    echo "MongoDB is ready."
    exit 0
  fi
  echo "MongoDB was not ready (attempt $attempt of 2)." >&2
  docker ps --all --filter name=bankmanager-test-mongodb --format '{{.Status}}' >&2 || true
  docker logs --tail 50 bankmanager-test-mongodb >&2 || true
done

echo "MongoDB did not become ready in time." >&2
exit 1
