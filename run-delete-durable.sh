#!/bin/bash
cd /workspace/repo
pkill -f "next start" 2>/dev/null
pkill -f "next-server" 2>/dev/null
sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv.log 2>&1 &
SRV=$!
sleep 9
node tests/delete-durable.cjs
kill $SRV 2>/dev/null
pkill -f "next-server" 2>/dev/null
exit 0
