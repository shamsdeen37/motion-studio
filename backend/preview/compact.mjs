// Same isolated process budget as paint.mjs. Never load a project or its media here.
import {createCanvas,loadImage} from '@napi-rs/canvas';
process.once('message',async ({full,width,height})=>{
 const source=await loadImage(full);
 const sw=source.width/8,sh=source.height/8;
 if(!Number.isInteger(sw)||!Number.isInteger(sh)||Math.max(sw,sh)!==256||Math.min(sw,sh)<16)
  throw Error('Invalid full preview');
 const ratio=width>0&&height>0?width/height:sw/sh;
 const w=Math.max(16,Math.round(Math.min(192,192*ratio)));
 const h=Math.max(16,Math.round(Math.min(192,192/ratio)));
 const sheet=createCanvas(w*8,h*8),ctx=sheet.getContext('2d');
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)
  ctx.drawImage(source,x*sw,y*sh,sw,sh,x*w,y*h,w,h);
 process.send(sheet.toBuffer('image/jpeg',76),error=>process.exit(error?1:0));
});
