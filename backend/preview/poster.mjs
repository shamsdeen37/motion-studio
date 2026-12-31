// Extract one representative frame in the existing isolated renderer queue.
import {createCanvas,loadImage} from '@napi-rs/canvas';
process.once('message',async ({sheet})=>{
 const image=await loadImage(sheet);
 const w=image.width/8,h=image.height/8;
 if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<16||![192,256].includes(Math.max(w,h)))
  throw Error('Invalid preview dimensions');
 const frame=createCanvas(w,h),ctx=frame.getContext('2d');
 const draw=i=>ctx.drawImage(image,(i%8)*w,Math.floor(i/8)*h,w,h,0,0,w,h);
 // Prefer a frame with visible detail over a black intro or white transition.
 let best=-1,choice=0;
 for(const i of [20,36,12,44,28,52,4,60]){
  draw(i);
  const {data}=ctx.getImageData(0,0,w,h);
  let sum=0,squares=0,n=0;
  for(let j=0;j<data.length;j+=68){
   const value=(data[j]+2*data[j+1]+data[j+2])/4;
   sum+=value;squares+=value*value;n++;
  }
  const score=squares/n-(sum/n)**2;
  if(score>best){choice=i;best=score}
 }
 draw(choice);
 process.send(frame.toBuffer('image/jpeg',88),error=>process.exit(error?1:0));
});
