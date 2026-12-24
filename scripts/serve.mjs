import http from 'node:http';
import {readFile,stat,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const defaultRoot=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.ttf':'font/ttf','.woff':'font/woff','.woff2':'font/woff2'};
export async function createStaticServer(root=defaultRoot){
  root=await realpath(root);
  const rules=[];let rule;
  for(const line of (await readFile(path.join(root,'_headers'),'utf8')).split('\n')){
    if(line.startsWith('/')){rule={pattern:line.trim(),headers:{}};rules.push(rule);}
    else if(rule&&/^\s+[^:]+:/.test(line)){const split=line.indexOf(':');rule.headers[line.slice(0,split).trim()]=line.slice(split+1).trim();}
  }
  return http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    for(const r of rules){if(r.pattern==='/*'||(r.pattern.endsWith('*')&&url.pathname.startsWith(r.pattern.slice(0,-1))))for(const [name,value]of Object.entries(r.headers))res.setHeader(name,value);}
    if(!url.pathname.startsWith('/assets/'))res.setHeader('Cache-Control','no-store');
    const send=(status,text,type='text/plain; charset=utf-8')=>{res.statusCode=status;res.setHeader('Content-Type',type);res.end(req.method==='HEAD'?undefined:text);};
    if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');send(405,'Method not allowed');return;}
    try{
      let clean;
      try{clean=decodeURIComponent(url.pathname);}catch{send(400,'Invalid URL');return;}
      if(clean.startsWith('//')||clean.includes('\\')||clean.includes('\0')||clean.split('/').some(part=>part.startsWith('.')||part==='..')||clean==='/_headers'){send(403,'Forbidden');return;}
      if(clean.endsWith('/index.html')){res.writeHead(308,{Location:clean.slice(0,-10)+url.search});res.end();return;}
      let candidate=path.resolve(root,'.'+clean);
      if(!candidate.startsWith(root+path.sep)&&candidate!==root){send(403,'Forbidden');return;}
      let info;
      try{info=await stat(candidate);}catch{}
      if(info?.isDirectory()){
        if(!clean.endsWith('/')){res.writeHead(308,{Location:clean+'/'+url.search});res.end();return;}
        candidate=path.join(candidate,'index.html');
      }
      try{
        const actual=await realpath(candidate);
        if(!actual.startsWith(root+path.sep)){send(403,'Forbidden');return;}
        const ext=path.extname(actual);if(!mime[ext]){send(403,'Forbidden');return;}
        const data=await readFile(actual);send(200,data,mime[ext]);
      }catch{send(404,await readFile(path.join(root,'404.html')),mime['.html']);}
    }catch{send(500,'Unable to serve this request.');}
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=await createStaticServer();
  const port=Number(process.env.PORT||8000);
  server.listen(port,'127.0.0.1',()=>console.log(`Vertex Global preview: http://localhost:${port}`));
}
