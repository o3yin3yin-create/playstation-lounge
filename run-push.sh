#!/bin/bash
cd /workspace/repo
pkill -f "next-server" 2>/dev/null; sleep 1
export ADMIN_PASSWORD=localtest123
export IT_PASSWORD=localtest123
export SUPABASE_URL=https://cwnbdavhfiucuilsdnks.supabase.co
export SUPABASE_SERVICE_ROLE_KEY="$(cat /tmp/srk.txt)"
export VAPID_PUBLIC_KEY="$(jq -r .publicKey /tmp/vapid.json)"
export VAPID_PRIVATE_KEY="$(jq -r .privateKey /tmp/vapid.json)"
export VAPID_SUBJECT=https://playstation-lounge-ten.vercel.app
export CRON_SECRET="$(cat /tmp/cron_secret.txt)"
PORT=3010 npx next start -p 3010 > /tmp/srv9.log 2>&1 &
sleep 12
node tests/push-e2e.cjs
pkill -f "next-server" 2>/dev/null
