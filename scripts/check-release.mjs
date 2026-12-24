import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base={...process.env};delete base.SITE_ORIGIN;delete base.PUBLIC_SITE;
function build(env,ok=true){const r=spawnSync(process.execPath,['scripts/build.mjs'],{env:{...base,...env},encoding:'utf8'});assert.equal(r.status===0,ok,r.stderr);}
try{
 build({PUBLIC_SITE:'true'},false);
 build({PUBLIC_SITE:'true',SITE_ORIGIN:'http://invalid.example'},false);
 build({PUBLIC_SITE:'true',SITE_ORIGIN:'https://invalid.example/path'},false);
 build({PUBLIC_SITE:'true',SITE_ORIGIN:'https://launch-check.invalid'});
 const home=await readFile('dist/index.html','utf8'),missing=await readFile('dist/404.html','utf8'),headers=await readFile('dist/_headers','utf8');
 assert.match(home,/<meta name="robots" content="index, follow/);
 assert.match(home,/<link rel="canonical" href="https:\/\/launch-check.invalid\/"/);
 assert.match(missing,/<meta name="robots" content="noindex, nofollow/);
 assert.ok(!headers.includes('X-Robots-Tag: noindex'));
 assert.ok(headers.includes('Strict-Transport-Security: max-age=31536000'));
 assert.match(await readFile('dist/robots.txt','utf8'),/Allow: \/\nDisallow: \/account\/\nDisallow: \/admin\/\nSitemap: https:\/\/launch-check.invalid\/sitemap.xml/);
 assert.ok(!(await readFile('dist/llms.txt','utf8')).includes('chatgpt.site'));
 console.log('Public-release guards, canonical URLs, robots, sitemap, llms and HTTPS header configuration passed.');
}finally{build({});}
assert.match(await readFile('dist/index.html','utf8'),/noindex, nofollow/);
console.log('Private preview output restored.');
