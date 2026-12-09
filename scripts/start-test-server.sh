#!/bin/sh
# Test sunucusunu ayrı bir ortamla (PORT=3100) başlatır; gerçek .env sırları kullanılmaz.
# Kullanım: sh scripts/start-test-server.sh
set -e
cd "$(dirname "$0")/.."
npx esbuild server/_core/index.ts --platform=node --packages=external --bundle --format=cjs --outfile=dist-test/index.cjs
node -e '
const fs=require("fs");
const env={DATABASE_URL:"mysql://network:test@127.0.0.1:3306/network",NETWORK_OWNER_PASSWORD:"TestOwnerParola123",PORT:"3100",NETWORK_EMAIL_CODE_SECRET:"test-only-csrf-ve-kod-sirri-32bayt",NETWORK_CSRF_SECRET:"test-only-csrf-sirri-32-bayt-uzunlugunda",LOCAL_STORAGE_DIR:"data/storage-test",NODE_ENV:"development"};
const a=Object.entries(env).map(([k,v])=>"process.env["+JSON.stringify(k)+"]="+JSON.stringify(v)+";").join("\n");
fs.writeFileSync("dist-test/run.cjs",a+"\nrequire(\"./index.cjs\");\n");
'
node dist-test/run.cjs
