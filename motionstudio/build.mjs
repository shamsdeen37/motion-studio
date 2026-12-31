import {existsSync, statSync, readdirSync, rmSync, cpSync, mkdirSync} from 'node:fs';
import {resolve,join,dirname,relative} from 'node:path';
import {build} from 'vite';
process.env.NODE_ENV='production';
const root=process.cwd(),out=resolve(root,'dist'),pub=resolve(root,'public');
if(relative(root,out)!=='dist')throw Error('Unexpected build target');
// Copy only ordinary public assets after bundling. Local template fixtures never enter the deploy directory.
await build({build:{outDir:out,emptyOutDir:true,copyPublicDir:false,sourcemap:false}});
const allow=(p)=>{const rel=relative(pub,p).split(/[\\/]/);return !rel.some(s=>s.startsWith('.')||['templates','node_modules','src','test'].includes(s.toLowerCase()))&&!/\.(?:json|map|sql|zip|env|pem|key|bak)$/i.test(p)};
function copy(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(p===join(pub,'brand','hero.webp')||!allow(p))continue;if(e.isSymbolicLink())throw Error('Linked public asset not allowed: '+e.name);if(e.isDirectory())copy(p);else if(e.isFile()){const dest=resolve(out,relative(pub,p));mkdirSync(dirname(dest),{recursive:true});cpSync(p,dest);}}}
if(existsSync(pub))copy(pub);
for(const p of readdirSync(out,{recursive:true})){const f=join(out,p);if(statSync(f).isFile()&&(/\.map$/i.test(p)||/(^|[/\\])templates([/\\]|$)/i.test(p)))throw Error('Private asset in build: '+p);}
console.log('Production output excludes local template JSON and source maps.');

import {readFileSync,writeFileSync} from 'node:fs';
import {loadEnv} from 'vite';
import {pages} from './src/publicPages.mjs';
const site=process.env.VITE_SITE_URL||loadEnv('production',root).VITE_SITE_URL||'https://editminute.com';
if(site){
 const u=new URL(site);
 if(u.protocol!=='https:'||u.origin!==site.replace(/\/$/,''))throw Error('VITE_SITE_URL must be the public HTTPS origin without a path.');
}
const shell=readFileSync(join(out,'index.html'),'utf8');
const nav=Object.entries(pages).map(([path,[title]])=>'<a href="'+path+'">'+title.split(' | ')[0]+'</a>').join(' · ');
for(const [path,[title,description]] of Object.entries(pages)){
 const url=site?new URL(path,site).href:'';
 const extra='<meta property="og:type" content="website"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+description+'">'+(url?'<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+new URL('/icon-512.png',site).href+'">':'');
 const html=shell.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>'+extra).replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+description+'">').replace('<div id="root"></div>','<div id="root"><main><h1>'+title.split(' | ')[0]+'</h1><p>'+description+'</p><nav>'+nav+'</nav></main></div>');
 writeFileSync(join(out,path==='/'?'index.html':path.slice(1)+'.html'),html)
}
writeFileSync(join(out,'robots.txt'),'User-agent: *\nAllow: /\n'+(site?'Sitemap: '+new URL('/sitemap.xml',site).href+'\n':''));
if(site)writeFileSync(join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(pages).map(p=>'<url><loc>'+new URL(p,site).href+'</loc></url>').join('')+'</urlset>');
