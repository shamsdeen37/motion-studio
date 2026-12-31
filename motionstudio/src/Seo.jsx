import {crumbs,normalizePath} from './catalogPages.mjs';
import {useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import {siteIdentity} from './siteIdentity.mjs';
import {instagram} from './profile.mjs';
import {pages} from './publicPages.mjs';
export default function Seo({entry}){
 const {pathname}=useLocation();
 useEffect(()=>{
 if(entry===undefined&&/^\/reels(?:\/|$)/.test(pathname))return;
 const path=entry?normalizePath(pathname):pathname.replace(/\/+$/,'')||'/';
 const page=entry?[entry.title,entry.description]:Object.hasOwn(pages,path)?pages[path]:null;
 const [title,description]=page||['EditMinute','EditMinute workspace'];
 document.title=title;
 for(const [name,value] of Object.entries({description,robots:page?'index, follow, max-image-preview:large':'noindex, nofollow','og:title':title,'og:description':description})){
 const attr=name.startsWith('og:')?'property':'name';
 let node=document.head.querySelector('meta['+attr+'="'+name+'"]');
 if(!node){node=document.createElement('meta');node.setAttribute(attr,name);document.head.append(node)}
 node.content=value;
 }
 const link=document.querySelector('link[rel=canonical]');
 if(link)link.remove();
 document.querySelector('meta[property="og:url"]')?.remove();
 const site=import.meta.env.VITE_SITE_URL||(import.meta.env.PROD?'https://editminute.com':'');
 document.getElementById('em-crumbs')?.remove();
 if(entry&&site){
  const script=document.createElement('script');
  script.id='em-crumbs';script.type='application/ld+json';
  script.textContent=JSON.stringify(crumbs(entry,site));document.head.append(script);
 }
 for(const [attr,key,val] of [['property','og:image',site?new URL(entry?.item?.image||'/icon-512.png',site).href:''],['property','og:image:alt',entry?.item?.name||'EditMinute logo'],['name','twitter:card',entry?.item?'summary_large_image':'summary']]){
  let tag=document.head.querySelector('meta['+attr+'="'+key+'"]');
  if(!tag){tag=document.createElement('meta');tag.setAttribute(attr,key);document.head.append(tag)}
  tag.content=val;
 }
 const identity=document.getElementById('editminute-website');
 if(path==='/'&&site){
  const script=identity||document.createElement('script');
  script.id='editminute-website';
  script.type='application/ld+json';
  script.textContent=JSON.stringify(siteIdentity(site,instagram));
  if(!identity)document.head.append(script);
 }else identity?.remove();
 if(page&&site){
 const url=new URL(path,site).href;
 const tag=document.createElement('link');tag.rel='canonical';tag.href=url;document.head.append(tag);
 const og=document.createElement('meta');og.setAttribute('property','og:url');og.content=url;document.head.append(og)
 }
 },[pathname,entry]);
 return null
}
