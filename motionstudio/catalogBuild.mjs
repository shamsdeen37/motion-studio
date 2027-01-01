import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {publicCatalog,crumbs,collection,directory,tips,guide} from './src/catalogPages.mjs';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(href,title)=>'<a href="'+esc(href)+'">'+esc(title)+'</a>';
export async function published(api,request=fetch){
 if(!api)return {items:[]};
 const url=new URL(api.replace(/\/+$/,'')+'/templates/manifest');
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Expected an HTTPS public API base');
 for(let i=0;i<2;i++){
  try{
   const r=await request(url,{redirect:'error',signal:AbortSignal.timeout(65000)});
   if(!r.ok)throw Error('Manifest HTTP '+r.status);
   const m=await r.json();
   if(!Array.isArray(m.items)||m.items.some(t=>!t?.status))throw Error('Missing public template status');
   return m;
  }catch(e){if(i)throw Error('Cannot refresh published catalog. Check VITE_TEMPLATE_API and retry the build.',{cause:e})}
 }
}
export function writeCatalog({manifest,site,out,shell,api='',images=new Map()}){
 const catalog=publicCatalog(manifest,api);
 for(const [path,page] of catalog){
  const {item,title,heading,description,list,categories}=page;
  const url=new URL(path,site).href;
  let image=new URL(item?.image||'/icon-512.png',site).href;
  const edge=process.env.VITE_POSTER_EDGE?.trim().replace(/\/$/,'');
  const match=/^https:\/\/api\.editminute\.com\/api\/templates\/([a-z0-9_-]{1,80})\/poster\/([1-9]\d{0,15})\.jpg$/.exec(image);
  if(item?.poster&&match&&/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(edge||'')){
   image=edge+'/poster/'+match[1]+'/'+match[2]+'.jpg';
  }
  if(item?.poster)images.set(path,image);
  const schema=JSON.stringify(crumbs(page,site)).replaceAll('<','\\u003c');
  const head='<meta name="robots" content="index, follow, max-image-preview:large"><title>'+esc(title)+'</title><link rel="canonical" href="'+esc(url)+'">'+
   Object.entries({'og:url':url,'og:type':'website','og:site_name':'EditMinute','og:title':title,'og:description':description,'og:image':image,'og:image:alt':item?.name||'EditMinute'}).map(([k,v])=>'<meta property="'+k+'" content="'+esc(v)+'">').join('')+
   '<meta name="twitter:card" content="'+(item?'summary_large_image':'summary')+'"><script type="application/ld+json" id="em-crumbs">'+schema+'</script>';
  const intro='<nav>'+link('/','EditMinute')+' · '+link('/explore','Explore')+' · '+link(directory,'Reel templates')+(item?' · '+link(collection(item.cat),item.label):'')+'</nav><h1>'+esc(heading)+'</h1><p>'+esc(description)+'</p>';
  const body=intro+(categories||[]).map(c=>'<p>'+link(c.path,c.name+' ('+c.list.length+')')+'</p>').join('')+
   (item?'<img width="260" src="'+esc(item.image)+'" alt="'+esc(item.name)+' reel template preview"><p>'+link('/editor/'+item.id,'Use this template')+'</p>'+tips.map(([h,t])=>'<h2>'+h+'</h2><p>'+t+'</p>').join(''):'')+
   (categories?'<h2>How to choose a reel template</h2>'+guide.map(([h,t])=>'<h3>'+esc(h)+'</h3><p>'+esc(t)+'</p>').join(''):'')+
   list.map(t=>'<p>'+link(t.path,t.name)+' · '+esc(t.facts)+'</p>').join('')+link('/how-to-make-a-reel','How to make a reel');
  const html=shell.replace(/<title>.*?<\/title>/,()=>head).replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc(description)+'">').replace('<div id="root"></div>',()=>'<div id="root"><main data-em-fallback class="wrap sec">'+body+'</main></div>');
  const dir=join(out,path.slice(1));mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'index.html'),html);
 }
 return [...catalog.keys()];
}
