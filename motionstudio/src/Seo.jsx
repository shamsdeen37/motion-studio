import {useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import {siteIdentity} from './siteIdentity.mjs';
import {pages} from './publicPages.mjs';
export default function Seo(){
 const {pathname}=useLocation();
 useEffect(()=>{
 const path=pathname.replace(/\/+$/,'')||'/';
 const page=Object.hasOwn(pages,path)?pages[path]:null;
 const [title,description]=page||['EditMinute','EditMinute workspace'];
 document.title=title;
 for(const [name,value] of Object.entries({description,robots:page?'index, follow':'noindex, nofollow','og:title':title,'og:description':description})){
 const attr=name.startsWith('og:')?'property':'name';
 let node=document.head.querySelector('meta['+attr+'="'+name+'"]');
 if(!node){node=document.createElement('meta');node.setAttribute(attr,name);document.head.append(node)}
 node.content=value;
 }
 const link=document.querySelector('link[rel=canonical]');
 if(link)link.remove();
 document.querySelector('meta[property="og:url"]')?.remove();
 const site=import.meta.env.VITE_SITE_URL||(import.meta.env.PROD?'https://editminute.com':'');
 const identity=document.getElementById('editminute-website');
 if(path==='/'&&site){
  const script=identity||document.createElement('script');
  script.id='editminute-website';
  script.type='application/ld+json';
  script.textContent=JSON.stringify(siteIdentity(site));
  if(!identity)document.head.append(script);
 }else identity?.remove();
 if(page&&site){
 const url=new URL(path,site).href;
 const tag=document.createElement('link');tag.rel='canonical';tag.href=url;document.head.append(tag);
 const og=document.createElement('meta');og.setAttribute('property','og:url');og.content=url;document.head.append(og)
 }
 },[pathname]);
 return null
}
