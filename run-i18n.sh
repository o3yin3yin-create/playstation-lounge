#!/bin/bash
cd /workspace/repo
pkill -f "next start" 2>/dev/null; pkill -f "next-server" 2>/dev/null; sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv.log 2>&1 &
sleep 10
node tests/i18n-shot.cjs
BASE=http://localhost:3010 PW=admin123 node tests/latin-scan.cjs
pkill -f "next-server" 2>/dev/null
exit 0
