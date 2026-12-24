from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse,unquote
import json,xml.etree.ElementTree as ET,re,sys
root=Path('dist'); errors=[]; titles=[]; descriptions=[]; page_count=0
catalog=json.loads((root/'assets/catalog.json').read_text())
public=json.loads(Path('docs/build-manifest.json').read_text())['public']
class Parser(HTMLParser):
 def __init__(self):
  super().__init__();self.tags=[];self.in_title=False;self.title='';self.in_json=False;self.schema='';self.schemas=[]
 def handle_starttag(self,t,a):
  d=dict(a);self.tags.append((t,d))
  if t=='title':self.in_title=True
  if t=='script' and d.get('type')=='application/ld+json':self.in_json=True;self.schema=''
 def handle_endtag(self,t):
  if t=='title':self.in_title=False
  if t=='script' and self.in_json:self.in_json=False;self.schemas.append(self.schema)
 def handle_data(self,d):
  if self.in_title:self.title+=d
  if self.in_json:self.schema+=d
for file in root.rglob('*.html'):
 if file.name=='qa.html':continue
 page_count+=1;html=file.read_text();p=Parser();p.feed(html);prefix=str(file)+': '
 def require(condition,message):
  if not condition:errors.append(prefix+message)
 require(sum(t=='h1' for t,a in p.tags)==1,'exactly one H1 required')
 require(len(p.title)>12,'meaningful title required');titles.append(p.title)
 metas={a.get('name'):a.get('content') for t,a in p.tags if t=='meta'}
 require(bool(metas.get('description')),'missing description');descriptions.append(metas.get('description'))
 canonical=[a.get('href') for t,a in p.tags if t=='link' and a.get('rel')=='canonical'];require(len(canonical)==1,'one canonical required')
 require(bool(p.schemas),'schema missing')
 for schema in p.schemas:
  try: data=json.loads(schema);require(data.get('@context')=='https://schema.org','invalid schema context')
  except Exception as e:errors.append(prefix+'invalid JSON-LD '+str(e))
 require(('noindex' in metas.get('robots','')) if not public or file.name=='404.html' or file.parent.name in ['thank-you','account'] else ('index, follow' in metas.get('robots','')), 'robots meta does not match release mode')
 require(not re.search(r'Lorem ipsum|Vite \+ React|href="#[a-z]*(home|products)"',html,re.I),'placeholder title or hash navigation')
 require(any(t=='main' for t,a in p.tags),'main landmark missing')
 for t,a in p.tags:
  if t=='img':
   require('alt' in a,'image missing alt');require('width' in a and 'height' in a,'image dimensions missing')
  if t=='a':
   href=a.get('href','');require(bool(href),'link has no href')
   require(not href.startswith('javascript:'),'javascript link')
   if a.get('target')=='_blank':require('noopener' in a.get('rel',''),'external link missing noopener')
  if t in ['a','link','img','script']:
   path=a.get('href') if t in ['a','link'] else a.get('src')
   if path and path.startswith('/') and not path.startswith('//'):
    clean=unquote(urlparse(path).path);dest=root/clean.lstrip('/');dest=dest/'index.html' if clean.endswith('/') else dest
    require(dest.exists() or clean=='/admin/','broken local reference '+path)
 require(all('on'+event+'=' not in html for event in ['click','load','error']),'inline event handler incompatible with CSP')
require_global=lambda cond,msg:errors.append(msg) if not cond else None
require_global(len(titles)==len(set(titles)),'duplicate page titles');require_global(len(descriptions)==len(set(descriptions)),'duplicate descriptions')
site=ET.parse(root/'sitemap.xml');urls=[n.text for n in site.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
require_global(len(urls)==len(catalog)+6,'sitemap must contain every category and six general content routes');require_global(not any('404' in u or '#' in u for u in urls),'404 or fragment in sitemap')
for name in [p['id'] for p in catalog]:
 require_global((root/'products'/name/'index.html').exists(),'missing product page '+name)
 require_global((root/'assets'/f'{name}.webp').stat().st_size<300000,'product image exceeds 300 KB: '+name)
require_global((root/'assets/og-image.jpg').exists(),'missing OG image')
require_global((root/'assets/fonts/manrope-variable.woff').exists(),'missing local font')
require_global((root/'404.html').exists(),'missing real 404 document')
require_global(('Allow: /' if public else 'Disallow: /') in (root/'robots.txt').read_text(),'robots does not match release mode')
require_global('Textiles' in (root/'llms.txt').read_text(),'llms summary missing category')
print(f'Checked {page_count} HTML pages, {len(urls)} sitemap URLs, local links, schema JSON, metadata, images and noindex safeguards.')
if errors:
 print('\n'.join(errors));sys.exit(1)
print('All structural checks passed.')
