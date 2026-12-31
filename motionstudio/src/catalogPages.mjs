// Only fields already in the public manifest may reach the directory.
const slug=/^[a-z0-9_-]{1,80}$/;
const text=(v,n=100)=>typeof v==='string'?Array.from(v.replace(/\s+/g,' ').trim()).slice(0,n).join(''):'';
export const directory='/reels/';
export const detail=id=>directory+'t-'+id+'/';
export const collection=id=>directory+'c-'+id+'/';
export const normalizePath=p=>p.replace(/\/index\.html$/,'/').replace(/\/+$/,'')+'/';
export function cover(t){
 try{
  const u=new URL(t.thumb);
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href;
 }catch{}
 return '/brand/sample'+([...t.id].reduce((s,c)=>s+c.charCodeAt(0),0)%6)+'.jpg';
}
export function publicCatalog(manifest,api=''){
 if(!Array.isArray(manifest?.items))throw Error('Invalid public manifest');
 const labels=new Map(),groups=new Map(),items=new Map(),posters=new Map();
 for(const c of manifest.taxonomy?.categories??[]){
  if(c?.id)labels.set(c.id,text(c.label?.en||c.label));
 }
 for(const t of manifest.items){
  if(t?.status!=='approved'||typeof t.id!=='string'||!slug.test(t.id)||!text(t.name)||items.has(t.id))continue;
  const cat=typeof t.category==='string'&&slug.test(t.category)?t.category:'general';
  const label=labels.get(cat)||cat.replace(/[-_]+/g,' ').replace(/^./,c=>c.toUpperCase());
  const ratio=Number(t.width)/Number(t.height);
  const format=ratio===1?'Square':ratio>1?'Landscape':'Portrait';
  const seconds=Math.round(Number(t.duration)*10)/10,slots=Number(t.requiredImages);
  const facts=[t.lang==='ta'?'Tamil':'',format,seconds>0&&Number.isFinite(seconds)?seconds+' sec':'',Number.isInteger(slots)&&slots>=0?slots+' media slot'+(slots===1?'':'s'):''].filter(Boolean).join(' · ');
  const item={id:t.id,path:detail(t.id),name:text(t.name),hook:text(t.hook,140),image:cover(t),facts,cat,label};
  items.set(t.id,item);
  if(item.image.startsWith('/brand/'))posters.set(t.id,posterURL(t,api));
  if(!groups.has(cat))groups.set(cat,{name:label,path:collection(cat),list:[]});
  groups.get(cat).list.push(item);
 }
 const pages=new Map();
 const categories=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
 pages.set(directory,{heading:'Reel templates by category',title:'Browse reel templates by category | EditMinute',
  description:'Compare reel layouts by length, orientation and media slots. Pick a category to find a design that fits your photos and videos.',categories,list:[]});
 for(const g of categories){
  const heading=g.name+' reel templates';
  pages.set(g.path,{heading,title:heading+' | EditMinute',description:'Explore '+g.name+' templates. Compare media slots and timing, preview a layout and open it in the online editor.',list:g.list});
  for(const item of g.list){
   const poster=posters.get(item.id);
   const description=[item.hook,item.facts,'Customize '+item.name+' in EditMinute.'].filter(Boolean).join(' · ');
   pages.set(item.path,{heading:item.name,title:item.name+' – '+g.name+' reel template | EditMinute',description,item:poster?{...item,image:poster,poster}:item,
    list:g.list.slice(0,5).filter(t=>t!==item).slice(0,4)});
  }
 }
 return pages;
}
export const tips=[
 ['Choose your media','Match your photos and videos to the media slots. Put your strongest shot first and check the framing before moving on.'],
 ['Adjust the timing','Play the sequence, trim clips that run too long and check each transition. Use music you have permission to share.'],
 ['Check the export','Preview the last frame, check the sound level and export. Keep the editor open until the video is ready to save.']
];
export function crumbs(page,site){
 const links=[['Home','/'],['Reel templates',directory]];
 if(page.item)links.push([page.item.label,collection(page.item.cat)],[page.heading,page.item.path]);
 else if(!page.categories)links.push([page.heading,collection(page.list[0].cat)]);
 return {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:links.map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:new URL(path,site).href}))};
}

export const guide=[
 ['Start with the frame','For a phone screen, choose a portrait layout. For a group photo, try landscape or square. In the editor, use Contain if a face is cropped. It keeps the whole photo visible and can leave space around it.'],
 ['Match the number of shots','Count the distinct photos and clips you want to use. For a birthday reel with four slots, try a scene of the party, a close-up of the cake, the candle moment and a group photo. Replay the preview to see which shot gets the longest pause.'],
 ['Keep a voice while changing the picture','In the video editor, select a video and choose Extract audio. The sound moves to its own track and the original clip is muted. You can now trim the picture while the voice continues. Play across the cut to check the timing.']
];

// Only individual detail pages request a poster. No gallery-wide render burst.
export function posterURL(t,api){
 if(!api||t?.status!=='approved'||!slug.test(t.id)||!Number.isSafeInteger(t.v)||t.v<=0)return '';
 try{
  const u=new URL(api);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';
  return u.href.replace(/\/+$/,'')+'/templates/'+t.id+'/poster/'+t.v+'.jpg';
 }catch{return ''}
}
