// Transform the subject alpha exactly like the base photo, including crop and flip.
export function colour(ctx,s,mask,matrix,bw,bh){
 const {width:w,height:h}=ctx.canvas;
 if(!s.colours)return;
 const needsMask=s.colours.Person||s.colours.Background;
 let alpha;
 if(mask&&needsMask){
 const el=document.createElement('canvas');el.width=w;el.height=h;
 const g=el.getContext('2d');g.setTransform(matrix);g.drawImage(mask,-bw/2,-bh/2,bw,bh);
 alpha=g.getImageData(0,0,w,h).data;
 }
 const image=ctx.getImageData(0,0,w,h),p=image.data;
 for(const key of ['Photo','Person','Background']){
 const v=s.colours[key];if(!v||(!alpha&&key!=='Photo'))continue;
 const hue=(v.hue||0)*Math.PI/180,sat=1+(v.saturation||0)/100;
 const cos=Math.cos(hue)*sat,sin=Math.sin(hue)*sat,contrast=1+(v.contrast||0)/100;
 const gain=2**((v.light||0)/100),warm=(v.warmth||0)*.6;
 const tint=(v.tint||'#ff8844').match(/\w\w/g).map(x=>parseInt(x,16)),mix=(v.strength||0)/100;
 for(let i=0;i<p.length;i+=4){
 const a=key==='Photo'?1:key==='Person'?alpha[i+3]/255:1-alpha[i+3]/255;
 if(!a)continue;
 const r=p[i],g=p[i+1],b=p[i+2],Y=.299*r+.587*g+.114*b;
 const u=(b-Y)/1.772,z=(r-Y)/1.402;
 const dr=1.402*(z*cos-u*sin),db=1.772*(u*cos+z*sin);
 const light=(Y-128)*contrast+128;
 for(let j=0;j<3;j++){
 const deviation=j===0?dr:j===2?db:-(.299*dr+.114*db)/.587;
 const base=(light+deviation*contrast)*gain+warm*(1-j);
 const target=v.solid?tint[j]:tint[j]*Y/145;
 p[i+j]+=a*(Math.max(0,Math.min(255,base*(1-mix)+target*mix))-p[i+j])
 }
 }
 }
 ctx.putImageData(image,0,0)
}
export function measure(bmp){
 const el=document.createElement('canvas');el.width=el.height=128;
 const g=el.getContext('2d');g.drawImage(bmp,0,0,128,128);
 const p=g.getImageData(0,0,128,128).data;
 const hist=new Array(256).fill(0);let n=0,bal=0;
 for(let i=0;i<p.length;i+=4)if(p[i+3]>100){
 hist[Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2])]++;bal+=p[i+2]-p[i];n++;
 }
 if(!n)return {};
 function q(f){let t=0;return hist.findIndex(x=>(t+=x)>=f*n)}
 const limit=(x,m)=>Math.round(Math.max(-m,Math.min(m,x)));
 return {light:limit((122-q(.5))*.42,28),contrast:limit((212-q(.98)+q(.02))*.24,24),warmth:limit(bal/n*.33,16),saturation:9}
}
