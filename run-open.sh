#!/bin/bash
cd /workspace/repo
pkill -f "next-server" 2>/dev/null; sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv13.log 2>&1 &
sleep 11
node tests/open-advance.cjs
pkill -f "next-server" 2>/dev/null
