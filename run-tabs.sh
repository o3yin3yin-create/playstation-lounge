#!/bin/bash
cd /workspace/repo
pkill -f "next-server" 2>/dev/null; sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv12.log 2>&1 &
sleep 11
node tests/measure-tabs.cjs
pkill -f "next-server" 2>/dev/null
