#!/bin/bash
cd /workspace/repo
pkill -f "next start" 2>/dev/null; pkill -f "next-server" 2>/dev/null; sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv5.log 2>&1 &
sleep 11
node tests/nav-check.cjs
pkill -f "next-server" 2>/dev/null
