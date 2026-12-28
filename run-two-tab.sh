#!/bin/bash
cd /workspace/repo
pkill -f "next start" 2>/dev/null
pkill -f "next-server" 2>/dev/null
sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv.log 2>&1 &
SRV=$!
sleep 9
curl -s -m 5 http://localhost:3010/api/lounge | jq -c '{version,devices:(.devices|length),active:([.sessions[]|select(.status=="active")]|length)}'
node tests/two-tab-stale.cjs
kill $SRV 2>/dev/null
pkill -f "next-server" 2>/dev/null
exit 0
