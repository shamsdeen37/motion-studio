// Only the Microsoft collection covered by the included MIT notice.
const prefix='fluent-emoji-flat:';
export function onlineItem(id){
 if(typeof id!=='string'||!/^fluent-emoji-flat:[a-z0-9-]{1,120}$/.test(id))return;
 const slug=id.slice(prefix.length);
 return {id,name:slug.replaceAll('-',' '),online:true,icon:true,
  src:'https://api.iconify.design/fluent-emoji-flat/'+slug+'.svg?width=256&height=256'};
}
export async function searchOnline(term,signal){
 const url=new URL('https://api.iconify.design/search');
 url.search=new URLSearchParams({query:term.trim(),prefix:'fluent-emoji-flat',limit:'64'});
 const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error();
 const {icons}=await r.json();
 return icons.slice(0,64).map(onlineItem).filter(Boolean);
}
