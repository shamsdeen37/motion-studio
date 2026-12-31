import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createHeroScene(host,{onLost}){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 const canvas=renderer.domElement;
 canvas.className='ms3-canvas';host.append(canvas);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,navigator.deviceMemory<=4?1:1.45));
 const camera=new T.PerspectiveCamera(36,1,.1,80),scene=new T.Scene(),stage=new T.Group();
 camera.position.z=10;scene.add(stage);
 const geo=new RoundedBoxGeometry(2.86,4.04,.105,3,.052);
 const screen=new T.PlaneGeometry(2.76,3.91);
 const frame=new T.MeshStandardMaterial({color:0x363438,metalness:.48,roughness:.35});
 const top=new T.DirectionalLight(0xfff0da,3);top.position.set(2,4,5);
 scene.add(top,new T.HemisphereLight(0xe6e7ff,0xeb81ff,1.7));
 const textures=[],materials=[],cards=[];
 let alive=true,paused=false,visible=true,last=0,raf=0,time=0,x=0,y=0,tx=0,ty=0,loaded=0;
 const draw=()=>{if(alive&&visible&&!document.hidden&&!raf)raf=requestAnimationFrame(tick)};
 for(const i of [0,1,2,3,4,5]){
  const card=new T.Group();stage.add(card);cards.push(card);
  const tex=new T.TextureLoader().load(import.meta.env.BASE_URL+'brand/sample'+i+'.jpg',()=>{if(!alive)return;if(++loaded===6)host.classList.add('painted');draw()},undefined,()=>{if(alive)onLost()});
  tex.colorSpace=T.SRGBColorSpace;tex.repeat.x=.88;tex.offset.x=.06;textures.push(tex);
  const mat=new T.MeshBasicMaterial({map:tex});materials.push(mat);
  const face=new T.Mesh(screen,mat);face.position.z=.057;
  card.add(new T.Mesh(geo,frame),face);
 }
 function tick(now){
  raf=0;if(!alive||!visible||document.hidden)return;
  if(last&&now-last<32){draw();return}
  if(!paused&&last)time+=Math.min(75,now-last)/1000;
  last=now;x+=(tx-x)*.12;y+=(ty-y)*.12;
  stage.rotation.set(-.09+y*.28+.045*Math.sin(time*1.45),x*.39,-.115+x*.11);
  stage.position.y=.09*Math.sin(time*1.62)-y*.5;
  const n=time/3.6,u=Math.min(1,(n%1)*2.8),pos=Math.floor(n)+u*u*(3-2*u);
  cards.forEach((card,i)=>{
   const k=((i-pos+603)%6)-3,a=Math.abs(k);
   card.visible=a<2.48;
   card.position.set(k*2.38,Math.sin(k*1.9+time*.84)*.18-.18*a,1.15-a*1.95);
   card.rotation.set(.06*Math.sin(k+time),-.59*k,-.115*k+.04*Math.sin(time*.86+i));
   materials[i].color.setScalar(Math.max(.3,1-.26*a));
  });
  renderer.render(scene,camera);
  if(!paused||Math.abs(tx-x)+Math.abs(ty-y)>.002)draw();
 }
 function resize(){
  const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.z=Math.max(9.2,13.4/camera.aspect);camera.updateProjectionMatrix();draw();
 }
 const ro=new ResizeObserver(resize);ro.observe(host);
 const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;draw()});io.observe(host);
 function wake(){last=0;draw()}
 document.addEventListener('visibilitychange',wake);canvas.addEventListener('webglcontextlost',onLost);
 resize();
 return {hover(a,b){tx=a;ty=b;draw()},reset(){tx=ty=0;draw()},setPaused(v){paused=v;last=0;draw()},dispose(){alive=false;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('webglcontextlost',onLost);for(const o of [geo,screen,frame,...materials,...textures])o.dispose();renderer.dispose();canvas.remove()}};
}
