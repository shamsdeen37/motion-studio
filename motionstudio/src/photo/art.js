const inks=[
 ['Lagoon','#031127','#017a97','#97ffe0'],
 ['Solar','#300725','#f44117','#fff79a'],
 ['Orchid','#180635','#9233e5','#ffbba6'],
 ['Acid','#061f21','#537d12','#edff77'],
 ['Cherry','#1e0312','#db1052','#ffe6da'],
 ['Glacier','#020818','#224ed5','#dcffff']
];
export const families=['Eclipse','Echo','Prism','Print','Orbit','Film','Duotone','Mosaic'];
export const designs=families.flatMap((family,i)=>inks.map(([name,...colors],j)=>({id:i+'-'+j,name:name+' '+family,family,colors})));
export function compose(c,w,h,s){
 const style=designs.find(a=>a.id===s.art);
 if(!style||s.mix===0)return;
 const {family:f,colors:[dark,mid,light]}=style;
 const a=document.createElement('canvas');a.width=w;a.height=h;
 const g=a.getContext('2d');g.drawImage(c.canvas,0,0);
 const pixels=g.getImageData(0,0,w,h),b=pixels.data;
 const palette=[dark,mid,light].map(hex=>hex.match(/\w\w/g).map(x=>parseInt(x,16)));
 const lut=Array.from({length:256},(_,n)=>{
 const t=Math.max(0,Math.min(2,(n-10)/113)),i=t<1?0:1;
 return palette[i].map((v,k)=>v+(palette[i+1][k]-v)*(t-i))});
 for(let i=0;i<b.length;i+=4){
 const rgb=lut[(b[i]*54+b[i+1]*183+b[i+2]*19)>>8];
 for(let k=0;k<3;k++)b[i+k]=rgb[k];
 }
 g.putImageData(pixels,0,0);
 const m=Math.min(w,h),x=w*(s.focusX??50)/100,y=h*(s.focusY??44)/100;
 function original(alpha=1,dx=0,dy=0,z=1){
 g.save();g.globalAlpha=alpha;g.drawImage(c.canvas,x*(1-z)+dx,y*(1-z)+dy,w*z,h*z);g.restore()}
 function glow(cx,cy,r,color){
 const v=g.createRadialGradient(cx,cy,0,cx,cy,r);v.addColorStop(0,color+'cc');v.addColorStop(1,color+'00');
 g.save();g.globalCompositeOperation='screen';g.fillStyle=v;g.fillRect(0,0,w,h);g.restore()}
 function ring(r){g.beginPath();g.arc(x,y,r,0,2*Math.PI)}
 g.lineWidth=m*.004;g.strokeStyle=light;
 if(f==='Eclipse'){
 glow(x,y,m*.61,mid);g.save();ring(m*.34);g.clip();original(1,0,0,1.09);g.restore();ring(m*.34);g.stroke();
 }else if(f==='Echo'){
 g.globalCompositeOperation='screen';original(.45,-w*.19,0,1.12);original(.37,w*.19,0,1.12);g.globalCompositeOperation='source-over';glow(w,h,m*.8,mid);
 }else if(f==='Prism'){
 for(let j=-4;j<=4;j++){g.save();g.beginPath();g.rect(x+(j-.5)*w/7,0,w/7,h);g.clip();original(j%2?.4:.95,-j*w*.034,0,1+Math.abs(j)*.09);g.restore()}
 glow(0,0,m*.8,mid);
 }else if(f==='Print'){
 g.fillStyle=dark+'66';const step=Math.max(3,m/76);
 for(let i=0;i<w;i+=step)for(let j=0;j<h;j+=step){g.beginPath();g.arc(i,j,step*.39,0,7);g.fill()}
 g.lineWidth=m*.023;g.strokeRect(m*.05,m*.05,w-m*.1,h-m*.1);
 }else if(f==='Orbit'){
 original(.58);glow(0,h,m,mid);glow(w,0,m,light);
 for(let i=0;i<4;i++){g.beginPath();g.ellipse(x,y,m*(.48+i*.03),m*.17,-.65,0,7);g.stroke()}
 }else if(f==='Film'){
 original(.8);glow(0,y,m*.62,mid);glow(w,h,m*.82,mid);
 g.fillStyle=dark;for(const edge of [0,w-m*.05]){g.fillRect(edge,0,m*.05,h);g.fillStyle=light;for(let j=m*.03;j<h;j+=m*.085)g.fillRect(edge+m*.012,j,m*.026,m*.04);g.fillStyle=dark}
 }else if(f==='Mosaic'){
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){g.save();g.beginPath();g.rect(i*w/3+1,j*h/3+1,w/3-2,h/3-2);g.clip();original((i+j)%2?.3:1,0,0,1.24);g.restore()}
 }else glow(x,y,m*.69,mid);
 c.save();c.globalAlpha=(s.mix??100)/100;c.globalCompositeOperation='source-atop';c.drawImage(a,0,0);c.restore()
}
