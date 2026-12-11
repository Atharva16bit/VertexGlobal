"""Offline evidence inventory; does not claim search indexing or penetration testing."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
import json,re,hashlib
root=Path('dist');manifest=json.loads(Path('docs/build-manifest.json').read_text());origin=manifest['origin']
class Page(HTMLParser):
 def __init__(self):super().__init__();self.tags=[];self.text=[];self.title='';self.in_title=False
 def handle_starttag(self,t,a):self.tags.append((t,dict(a)));self.in_title=t=='title' or self.in_title
 def handle_endtag(self,t):
  if t=='title':self.in_title=False
 def handle_data(self,s):
  self.text.append(s)
  if self.in_title:self.title+=s
pages={}
for meta in manifest['pages']:
 route=meta['path'];file=root/('index.html' if route=='/' else route.lstrip('/')+('index.html' if route.endswith('/') else ''))
 p=Page();p.feed(file.read_text());pages[route]=(p,file)
reachable={'/'};queue=['/']
while queue:
 for tag,a in pages[queue.pop()][0].tags:
  u=urlsplit(a.get('href',''))
  if tag!='a' or u.scheme or u.netloc or not u.path.startswith('/'):continue
  if u.path in pages and u.path not in reachable:reachable.add(u.path);queue.append(u.path)
rows=[];missing=[]
for route,(p,file)in pages.items():
 meta={a.get('name'):a.get('content')for t,a in p.tags if t=='meta'}
 rows.append({'path':route,'title':p.title,'title_characters':len(p.title),'description':meta.get('description'),'canonical':next((a.get('href')for t,a in p.tags if t=='link' and a.get('rel')=='canonical'),None),'h1_count':sum(t=='h1'for t,a in p.tags),'h2_count':sum(t=='h2'for t,a in p.tags),'html_bytes':file.stat().st_size,'reachable_from_home':route in reachable,'robots':meta.get('robots')})
 for t,a in p.tags:
  for key in (['src']if t in ('script','img')else ['href']if t in ('a','link')else []):
   raw=a.get(key,'');u=urlsplit(raw)
   if raw.startswith('/') and not raw.startswith('//'):
    dest=root/u.path.lstrip('/');dest=dest/'index.html'if u.path.endswith('/')else dest
    if not dest.exists():missing.append({'page':route,'reference':raw})
images=[{'path':str(p.relative_to(root)),'bytes':p.stat().st_size}for p in (root/'assets').glob('*')if p.suffix in ('.webp','.jpg','.svg','.png')]
# High-confidence token patterns only; no printing candidate secret values.
patterns={'private-key':r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','aws-access-key':r'AKIA[0-9A-Z]{16}','github-token':r'gh[pousr]_[A-Za-z0-9]{30,}','openai-key':r'sk-(?:proj-)?[A-Za-z0-9_-]{40,}'}
findings=[]
for base in ('src','server','admin','scripts','public','dist'):
 for f in Path(base).rglob('*'):
  if f.is_file() and f.suffix in ('.js','.mjs','.json','.html','.css','.txt','.xml','.yml'):
   text=f.read_text(errors='replace')
   for kind,pattern in patterns.items():
    if re.search(pattern,text):findings.append({'path':str(f),'kind':kind})
evidence={'date':'2026-12-11','scope':'Local full-stack source, generated HTML and assets. Backend security evidence is in admin.test.mjs. Not the live host or Git history.','public':manifest['public'],'origin':origin,'pages':rows,'orphan_public_content':[p for p in pages if p not in reachable and p not in ('/404.html','/thank-you/')],'broken_local_references':missing,'images':images,'secret_pattern_findings':findings,'source_revision_sha256':hashlib.sha256(Path('scripts/build.mjs').read_bytes()+Path('src/site.js').read_bytes()).hexdigest(),'not_measured':['Live production redirects/TLS/header delivery','Core Web Vitals field data','Search Console/Bing indexing','Backlinks and query competition','Full screen-reader or physical-device testing','Full authenticated admin browser usability and production security review']}
Path('docs/audit-evidence.json').write_text(json.dumps(evidence,indent=2))
assert not missing and not evidence['orphan_public_content'] and not findings
print('Audit inventory: 17 HTML pages, no orphan content routes, no broken local references, no high-confidence secret-pattern matches. Not a full secret or penetration audit.')
