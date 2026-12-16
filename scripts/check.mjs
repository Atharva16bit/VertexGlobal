import {spawnSync} from 'node:child_process';
for(const file of ['src/site.js','src/enquiry-security.js','scripts/serve.mjs','scripts/build.mjs','server/catalog-migration.mjs','server/app.mjs','server/enquiry-mail.mjs','server/config.mjs','server/security.mjs','server/store.mjs','server/content.mjs','server/backup.mjs','server/index.mjs','admin/admin.js','src/enquiry-submit.js','scripts/setup.mjs']){const r=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(r.status)process.exit(r.status)}
const motion=spawnSync(process.execPath,['--test','scripts/security.test.mjs'],{stdio:'inherit'});if(motion.status)process.exit(motion.status);
const admin=spawnSync(process.execPath,['--test','--test-concurrency=1','scripts/admin.test.mjs','scripts/catalog.test.mjs','scripts/enquiry-mail.test.mjs'],{stdio:'inherit'});if(admin.status)process.exit(admin.status);
const release=spawnSync(process.execPath,['scripts/check-release.mjs'],{stdio:'inherit'});if(release.status)process.exit(release.status);
const r=spawnSync(process.platform==='win32'?'python':'python3',['scripts/check.py'],{stdio:'inherit'});process.exit(r.status??1);
