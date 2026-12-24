import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
for(const file of ['server/roles.mjs','server/team.mjs','admin/invite.js','admin/google-verify.js','account/header.js','server/accounts.mjs','account/account.js','scripts/dev-local.mjs','scripts/scheduled-backup.mjs','src/site.js','src/enquiry-security.js','scripts/serve.mjs','scripts/build.mjs','server/catalog-migration.mjs','server/app.mjs','server/enquiry-mail.mjs','server/database-import.mjs','scripts/database-check.mjs','scripts/database-import.mjs','server/config.mjs','server/security.mjs','server/store.mjs','server/content.mjs','server/backup.mjs','server/index.mjs','admin/admin.js','src/enquiry-submit.js','scripts/setup.mjs','server/postgres-client.mjs','server/managed-store.mjs','server/hosted-setup.mjs','admin/setup.js','scripts/setup-token.mjs']){const r=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(r.status)process.exit(r.status)}
// Run tests in a dedicated root. Cleanup of final fixtures is deferred until
// the child test workers have exited, so the OS has released native handles.
// Actual cache deletion during restart tests is still performed in the tests.
const fixtureRoot=await mkdtemp(path.join(tmpdir(),'vertex-global-check-'));
const testEnv={...process.env,TEMP:fixtureRoot,TMP:fixtureRoot,TMPDIR:fixtureRoot,VG_CHECK_FIXTURE_ROOT:fixtureRoot};
// Remote integration tests run separately against a deliberately provisioned database.
delete testEnv.VG_TEST_DATABASE_URL;
let result=0;
try{
 const motion=spawnSync(process.execPath,['--test','scripts/security.test.mjs'],{stdio:'inherit',env:testEnv});
 result=motion.status??1;
 if(result===0){
  const admin=spawnSync(process.execPath,['--test','--test-concurrency=1','scripts/admin.test.mjs','scripts/cms.test.mjs','scripts/catalog.test.mjs','scripts/hosted.test.mjs','scripts/enquiry-mail.test.mjs','scripts/enquiry-submit.test.mjs','scripts/durable.test.mjs','scripts/postgres.test.mjs','scripts/accounts.test.mjs','scripts/restore.test.mjs','scripts/team.test.mjs'],{stdio:'inherit',env:testEnv});
  result=admin.status??1;
 }
}finally{
 try{
  await rm(fixtureRoot,{recursive:true,force:true,maxRetries:10,retryDelay:250});
  console.log('Temporary test fixtures cleaned.');
 }catch(error){
  console.error('Temporary test fixture cleanup failed:',error.code||error.message,fixtureRoot);
  result=result||1;
 }
}
if(result)process.exit(result);
const release=spawnSync(process.execPath,['scripts/check-release.mjs'],{stdio:'inherit'});if(release.status)process.exit(release.status);
const r=spawnSync(process.platform==='win32'?'python':'python3',['scripts/check.py'],{stdio:'inherit'});process.exit(r.status??1);
