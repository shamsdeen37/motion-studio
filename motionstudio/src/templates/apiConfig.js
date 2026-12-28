/** Never guess a hosted API. Only supply a local default on a loopback development page. */
export function resolveTemplateAPI(value,{dev=false,host='',mode=''}={}){
 const input=String(value??'').trim();
 if(!input)return dev&&mode!=='test'&&['localhost','127.0.0.1','[::1]'].includes(host)?'http://127.0.0.1:8787/api':'';
 try{
  const url=new URL(input);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||(!dev&&mode!=='test'&&url.protocol!=='https:'))return '';
  const path=url.pathname.replace(/\/+$/,'');
  return url.origin+(path||'/api');
 }catch{return ''}
}
export const API=resolveTemplateAPI(import.meta.env.VITE_TEMPLATE_API,{dev:import.meta.env.DEV,mode:import.meta.env.MODE,host:typeof location!=='undefined'?location.hostname:''});
