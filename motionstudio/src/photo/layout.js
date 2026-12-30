import {drawLayers} from './edit';
export const layouts={'Free layout':null,'Auto grid':null,'Hero left':null,'Hero top':null,'Side by side':[2,1],Stacked:[1,2],'Grid 4':[2,2],'Grid 6':[2,3],'Grid 9':[3,3]};
export function ordered(s){
 const photos=[s.primary||{id:'primary',key:'primary',x:.42,y:.43,size:72,angle:0,opacity:100,blend:'source-over'},...(s.layers||[])];
 const order=s.order||[];
 const rank=p=>order.includes(p.id)?order.indexOf(p.id):order.length;
 return photos.sort((a,b)=>rank(a)-rank(b))
}
export function getPhoto(s,id){
 if(id==='primary')return s.primary??={...ordered(s).find(l=>l.id===id)};
 return s.layers.find(l=>l.id===id)
}
export function arrange(c,w,h,s,images){
 const main=document.createElement('canvas');main.width=w;main.height=h;main.getContext('2d').drawImage(c.canvas,0,0);
 const media={...images,primary:main},photos=ordered(s);
 c.save();
 try {
 c.fillStyle=s.paper||'#ffffff';c.fillRect(0,0,w,h);
 if(s.collage==='Free layout'){drawLayers(c,w,h,photos,media);return}
 const n=photos.length,hero=s.collage.startsWith('Hero')&&n>1;
 const gap=Math.min(w,h)*(s.gap??1.5)/100;
 function tile(l,x,y,b,d){
 const p=media[l.key];if(!p)return;
 const pad=Math.min(gap,b*.35,d*.35);
 x+=pad/2;y+=pad/2;b-=pad;d-=pad;
 const k=Math.max(b/p.width,d/p.height)*(l.zoom??100)/100;
 c.save();c.beginPath();if(c.roundRect)c.roundRect(x,y,b,d,Math.min(b,d)*(s.roundness||0)/100);else c.rect(x,y,b,d);c.clip();
 c.drawImage(p,x+(b-p.width*k)*(l.panX??50)/100,y+(d-p.height*k)*(l.panY??50)/100,p.width*k,p.height*k);c.restore()
 }
 const W=w-gap,H=h-gap;
 let x=gap/2,y=x,b=W,d=H;
 if(hero){
 const left=s.collage==='Hero left';
 tile(photos.shift(),x,y,left?W*.58:W,left?H:H*.58);
 if(left){x+=W*.58;b=W*.42}else{y+=H*.58;d=H*.42}
 }
 const count=photos.length, fixed=layouts[s.collage];
 const cols=fixed?.[0]??Math.max(1,Math.min(count,Math.round(Math.sqrt(count*b/d))));
 const rows=fixed?.[1]??Math.ceil(count/cols);
 photos.slice(0,cols*rows).forEach((l,i)=>{
 const row=Math.floor(i/cols),num=fixed?cols:Math.min(cols,count-row*cols);
 tile(l,x+(i%cols)*b/num,y+row*d/rows,b/num,d/rows)
 });
 } finally { c.restore(); main.width = main.height = 0; }
}
export function inside(l,x,y,w,h,img){
 if(!img)return false;
 const dx=(x-l.x)*w,dy=(y-l.y)*h,a=l.angle*Math.PI/180,r=l.size*w/200;
 return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<=r&&Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<=r*img.height/img.width
}
