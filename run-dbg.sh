#!/bin/bash
cd /workspace/repo
pkill -f "next-server" 2>/dev/null; sleep 1
rm -rf data
PORT=3010 npx next start -p 3010 > /tmp/srv11.log 2>&1 &
sleep 10
TOK=$(curl -s -X POST http://localhost:3010/api/auth/login -H 'Content-Type: application/json' -d '{"password":"admin123"}' | jq -r .token)
echo "state:"; curl -s -H "Authorization: Bearer $TOK" http://localhost:3010/api/lounge | jq -c '{version, resetEpoch}'
echo "version endpoint:"; curl -s -H "Authorization: Bearer $TOK" http://localhost:3010/api/lounge/version
echo; echo "second call:"; curl -s -H "Authorization: Bearer $TOK" http://localhost:3010/api/lounge/version
pkill -f "next-server" 2>/dev/null
