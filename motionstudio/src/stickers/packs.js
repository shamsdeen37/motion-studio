const SETS = [
    ['Love', '❤️ 🧡 💛 💚 💙 💜 🖤 💕 💖 💘 💝 😍 🥰 😘 💋 💍 🌹 💐'],
    ['Faces', '😀 😂 🤣 😊 😎 🤩 🥳 😜 🤔 😮 😢 😭 😡 🤯 😴 🙈'],
    ['Party', '🎉 🎊 🎂 🎁 🎈 🍰 🥂 🎆 🎇 ✨ 🎵 🎶 🎤 🎧 🪔 🎄'],
    ['Cool', '🔥 ⭐ 🌟 💫 ⚡ 💥 💯 👑 🏆 💪 👍 👏 🙌 🙏 ✌️ 👉'],
    ['Nature', '🌸 🌺 🌻 🌷 🍀 🌈 ☀️ 🌙 ❄️ 🌊 🦋 🐶 🐱 🕊️ 🌴 🍁'],
];

import files from './fluent.json';

const social = ['Subscribe Now','Follow Me','Like','Share','Tap the bell','Save this','Comment','Link in bio','Watch till end','Follow for more','Double tap','Part 2?'];
const memes = ['BRUH','LOL','NO WAY','WAIT WHAT?','POV','OOF','MOOD','WHY ME?','BUSTED','Plot twist','Seriously?','SHEESH','OMG','Epic fail','Nailed it','WILD'];
const palette = ['#ff4664','#b998ff','#cfff50','#5cdffa','#ffb13a','#fa91de'];
// Only internal labels enter this SVG. The editor embeds the rendered PNG.
function badge(label,i,meme){
 const color=palette[i%palette.length], ink='#151222';
 const outline=meme?'M40 26 H564 L540 94 570 156 365 156 310 199 301 156 30 156 55 90Z':'M105 23H495a72 72 0 0 1 0 144H105a72 72 0 0 1 0-144Z';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="315" viewBox="0 0 600 210">'+
 '<path d="'+outline+'" transform="translate(4 8)" fill="'+ink+'" stroke="'+ink+'" stroke-width="12" stroke-linejoin="round"/>'+
 '<path d="'+outline+'" fill="'+color+'" stroke="white" stroke-width="9" stroke-linejoin="round"/>'+
 (meme?'':'<circle cx="110" cy="95" r="46" fill="'+ink+'"/><path fill="white" d="M99 73L133 95 99 117Z"/>')+
 '<text x="'+(meme?300:347)+'" y="113" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="'+Math.min(82,Math.floor((meme?660:532)/label.length))+'" fill="'+ink+'">'+label+'</text></svg>';
 return {id:'badge:'+label,name:label,group:meme?'Memes':'Social',src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)};
}
const featured=['face with tears of joy','rolling on the floor laughing','skull','clown face','exploding head','loudly crying face','melting face','zany face','face screaming in fear','smiling face with heart-eyes','fire','red heart','dog face','cat face','monkey face','frog','panda','ghost','alien','robot'];
const match=x=>featured.indexOf(x.name.toLowerCase());
const online=files.map(path=>{
 const [label,tone]=path.split('/');
 const name=label+(['Default','3D'].includes(tone)?'':' '+tone);
 const group=/dog|cat|monkey|pig|rabbit|tiger|wolf|koala|hamster|mouse|panda|frog|fox|bear|lion/i.test(label)?"Characters":/face|smil|laugh|cry|skull|heart|angry|kiss|eyes|clown|scream/i.test(label)?'Reactions':
 /ghost|robot|alien|panda|frog|cat|dog|monkey|bear|fox|dragon|unicorn|mouse|bunny|pig|rabbit|tiger|penguin|duck|chick|lion|wolf|koala|octopus|owl|hamster|zombie|fairy|mage|vampire/i.test(label)?'Characters':'3D';
 return {id:path,name,group,online:true,src:'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets/'+path.split('/').map(encodeURIComponent).join('/')};
}).sort((a,b)=>(match(a)<0?999:match(a))-(match(b)<0?999:match(b)));
export const packs=[...social.map((x,i)=>badge(x,i,false)),...memes.map((x,i)=>badge(x,i,true)),...online,...SETS.flatMap(([group,str])=>str.split(' ').map(emoji=>({id:emoji,name:group+' '+emoji,emoji,group:'Emoji'})))];
export const popular=[...packs.slice(0,4),...online.slice(0,4),...packs.slice(12,16),...online.slice(4,20),...packs.slice(4,12)];
export function motion(mode,duration){
 if(mode==="Still")return {};
 const frames=(values)=>Array.from({length:Math.ceil(duration*5)+1},(_,i)=>({t:Math.min(i/5,duration),v:values[i%values.length]}));
 if(mode==='Wiggle')return {rotation:frames([0,-10,9,-5,0,0])};
 if(mode==='Bounce')return {my:frames([0,-32,-44,-32,0,0])};
 return {scale:frames([1,1.14,.97,1,1,1])};
}
export async function raster(item,signal){
 let url=item.src;
 if(item.online){
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Unavailable');
  const blob=await r.blob();
  if(blob.type.split(';')[0] !== (item.icon?'image/svg+xml':'image/png')||blob.size>600000)throw Error('Unexpected asset');
  url=URL.createObjectURL(blob);
 }
 try{
  const im=new Image();im.src=url;await im.decode();
  const cv=document.createElement('canvas');cv.width=im.naturalWidth;cv.height=im.naturalHeight;
  cv.getContext('2d').drawImage(im,0,0);
  const src=cv.toDataURL('image/png'),image=new Image();image.src=src;await image.decode();
  return {src,image,aspect:cv.height/cv.width};
 }finally{if(item.online)URL.revokeObjectURL(url)}
}
