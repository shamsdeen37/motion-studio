import {existsSync, statSync, readdirSync, rmSync, cpSync, mkdirSync} from 'node:fs';
import {resolve,join,dirname,relative} from 'node:path';
import {build} from 'vite';
process.env.NODE_ENV='production';
const root=process.cwd(),out=resolve(root,'dist'),pub=resolve(root,'public');
if(relative(root,out)!=='dist')throw Error('Unexpected build target');
// Copy only ordinary public assets after bundling. Local template fixtures never enter the deploy directory.
await build({build:{outDir:out,emptyOutDir:true,copyPublicDir:false,sourcemap:false}});
import {isPublicAsset} from './publicAssets.mjs';
const allow=p=>relative(pub,p)==='brand'||isPublicAsset(relative(pub,p));
function copy(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(p===join(pub,'brand','hero.webp')||!allow(p))continue;if(e.isSymbolicLink())throw Error('Linked public asset not allowed: '+e.name);if(e.isDirectory())copy(p);else if(e.isFile()){const dest=resolve(out,relative(pub,p));mkdirSync(dirname(dest),{recursive:true});cpSync(p,dest);}}}
if(existsSync(pub))copy(pub);
for(const p of readdirSync(out,{recursive:true})){const f=join(out,p);if(statSync(f).isFile()&&(/\.map$/i.test(p)||/(^|[/\\])templates([/\\]|$)/i.test(p)))throw Error('Private asset in build: '+p);}
console.log('Production output excludes local template JSON and source maps.');

import {readFileSync,writeFileSync} from 'node:fs';
import {loadEnv} from 'vite';
import {profileURL} from './src/profile.mjs';
import {siteIdentity} from './src/siteIdentity.mjs';
import {pages} from './src/publicPages.mjs';
const site=process.env.VITE_SITE_URL||loadEnv('production',root).VITE_SITE_URL||'https://editminute.com';
if(site){
 const u=new URL(site);
 if(u.protocol!=='https:'||u.origin!==site.replace(/\/$/,''))throw Error('VITE_SITE_URL must be the public HTTPS origin without a path.');
}
import {guidePath,steps,related} from './src/reelGuide.mjs';
const escapeHTML=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const guideHTML=steps.map(([heading,body],i)=>'<h2>'+(i+1)+'. '+escapeHTML(heading)+'</h2><p>'+escapeHTML(body)+'</p>').join('')+
 related.map(([href,label])=>'<p><a href="'+escapeHTML(href)+'">'+escapeHTML(label)+'</a></p>').join('');
import {verification,checkVerification} from './adsense.mjs';
const ads=verification(process.env.ADSENSE_PUBLISHER_ID);
if(ads)writeFileSync(join(out,'ads.txt'),ads.record);
const shell=readFileSync(join(out,'index.html'),'utf8');
import {published,writeCatalog} from './catalogBuild.mjs';
const api=process.env.VITE_TEMPLATE_API||loadEnv('production',root).VITE_TEMPLATE_API;
const local=!api||/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(api);
if(local&&process.env.RENDER==='true')throw Error('Set the public VITE_TEMPLATE_API before deploying');
const manifest=await published(local?'':api);
const images=new Map();
const paths=writeCatalog({manifest,site,out,shell,api,images});
const instagram=profileURL(process.env.VITE_INSTAGRAM_HANDLE??loadEnv('production',root).VITE_INSTAGRAM_HANDLE);
const social=instagram?'<a rel="me noreferrer" href="'+instagram+'">Instagram</a> · ':'';
console.log('Directory pages generated:',paths.length);
const nav=social+'<a href="/reels/">Reel template directory</a> · '+Object.entries(pages).map(([path,[title]])=>'<a href="'+path+'">'+title.split(' | ')[0]+'</a>').join(' · ');
for(const [path,[title,description]] of Object.entries(pages)){
 const url=site?new URL(path,site).href:'';
 const identity=path==='/'?'<script type="application/ld+json" id="editminute-website">'+JSON.stringify(siteIdentity(site,instagram))+'</script>':'';
 const extra=(path==='/'&&ads?ads.meta:'')+identity+'<meta name="twitter:card" content="summary"><meta property="og:image:alt" content="EditMinute logo"><meta property="og:site_name" content="EditMinute">'+'<meta property="og:type" content="website"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+description+'">'+(url?'<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+new URL('/icon-512.png',site).href+'">':'');
 const html=shell.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>'+extra).replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+description+'">').replace('<div id="root"></div>','<div id="root"><main data-em-fallback><h1>'+title.split(' | ')[0]+'</h1><p>'+description+'</p>'+(path===guidePath?guideHTML:'')+'<nav>'+nav+'</nav></main></div>');
 writeFileSync(join(out,path==='/'?'index.html':path.slice(1)+'.html'),html)
}
writeFileSync(join(out,'robots.txt'),'User-agent: *\nAllow: /\n'+(site?'Sitemap: '+new URL('/sitemap.xml',site).href+'\n':''));
if(site)writeFileSync(join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+[...Object.keys(pages),...paths].map(p=>'<url><loc>'+new URL(p,site).href+'</loc>'+(images.has(p)?'<image:image><image:loc>'+escapeHTML(images.get(p))+'</image:loc></image:image>':'')+'</url>').join('')+'</urlset>');
checkVerification(ads,readFileSync(join(out,'index.html'),'utf8'),existsSync(join(out,'ads.txt'))?readFileSync(join(out,'ads.txt'),'utf8'):null);
console.log(ads?'AdSense verification tag and ads.txt generated.':'AdSense verification disabled.');
