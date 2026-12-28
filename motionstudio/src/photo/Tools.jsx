import Previews from './Previews';
import {useState,useEffect,useRef} from 'react';
import {layouts,ordered,getPhoto} from './layout';
import {measure} from './selective';
import {IMAGE_ACCEPT} from '../media/formats';
import './tools.css';
function Preview({image}){
 const ref=useRef();
 useEffect(()=>{if(!image)return;const c=ref.current.getContext('2d'),k=Math.max(88/image.width,88/image.height);
 c.drawImage(image,(88-image.width*k)/2,(88-image.height*k)/2,image.width*k,image.height*k)},[image]);
 return <canvas ref={ref} width="88" height="88"/>
}
export function Collage({s,commit,bmp,assets,sel,setSel,slide,add,busy}){
 const photos=ordered(s),index=Math.max(0,photos.findIndex(l=>l.id===sel)),p=photos[index];
 const free=s.collage==='Free layout',fixed=layouts[s.collage],count=fixed&&fixed[0]*fixed[1];
 function move(to){commit(d=>{const a=photos.map(l=>l.id);a.splice(index,1);a.splice(to,0,p.id);d.order=a});setSel(p.id)}
 const change=(name,key,defaultValue,min,max,step)=>slide(name,p[key]??defaultValue,(d,v)=>{getPhoto(d,p.id)[key]=v},min,max,step);
 return <div className="pt">
 <div className="ptRow"><label className="pe-add">+ Add photos<input hidden type="file" multiple disabled={busy} accept={IMAGE_ACCEPT} onChange={e=>{add([...e.target.files],true);e.target.value=''}}/></label>
</div>
 <Previews label="Layout" strip active={s.collage||'Layers only'} options={['Layers only',...Object.keys(layouts)].map(n=>[n,{collage:n==='Layers only'?null:n}])} choose={patch=>commit(d=>Object.assign(d,patch))}/>
 {s.collage&&<>
 <div className="ptRow">{photos.map((l,i)=><button className={'pic '+(p.id===l.id?'on':'')} aria-label={'Photo '+(i+1)} key={l.id} onClick={()=>setSel(l.id)}><Preview image={l.id==='primary'?bmp:assets.images[l.key]}/><b>{i+1}</b></button>)}</div>
 {count&&photos.length>count&&<small>Only the first {count} photos fit. Use Auto grid to show all.</small>}
 <div className="ptRow"><button disabled={!index} onClick={()=>move(index-1)}>{free?'Backward':'Earlier'}</button><button disabled={index===photos.length-1} onClick={()=>move(index+1)}>{free?'Forward':'Later'}</button>
 {p.id!=='primary'&&<button onClick={()=>{commit(d=>{d.layers=d.layers.filter(l=>l.id!==p.id)});setSel(null)}}>Remove</button>}</div>
 <label>Canvas<input type="color" value={s.paper||'#ffffff'} onChange={e=>commit(d=>{d.paper=e.target.value})}/></label>
 {free?<><small>Drag photos on the canvas. Pick hidden photos above.</small>
 {change('Size','size',50,5,220)}{change('Rotate','angle',0,-180,180)}{change('Opacity','opacity',100,0,100)}
 {change('Horizontal','x',.5,0,1,.01)}{change('Vertical','y',.5,0,1,.01)}
 </>:<>
 {slide('Spacing',s.gap??1.5,(d,v)=>{d.gap=v},0,8)}
 {slide('Corners',s.roundness??0,(d,v)=>{d.roundness=v},0,50)}
 {change('Zoom','zoom',100,100,300)}{change('Pan X','panX',50,0,100)}{change('Pan Y','panY',50,0,100)}
 </>}</>}
 </div>
}
export function Selective({s,bmp,mask,detect,busy,trial}){
 const [target,set]=useState(s.collage?'All':'Photo');
 const v=s.colours?.[target]||{};
 function update(changes,replace=false){
 const colours={...s.colours,[target]:replace?changes:{...v,...changes}};
 trial({colours})
 }
 return <div className="pt">
 <div className="ptRow">{['Photo','Person','Background',...(s.collage||s.layers?.length?['All']:[])].map(k=><button key={k} className={target===k?'on':''} onClick={()=>set(k)}>{k}</button>)}</div>
 {(s.collage||s.layers?.length>0)&&<small>{target==='All'?'Adjusts all photos and the canvas.':'Adjusts the original photo only.'}</small>}
 {['Person','Background'].includes(target)&&!mask?<><small>Separate the main subject on the original photo. The first use downloads the cutout model.</small><button disabled={busy} onClick={detect}>Detect subject</button></>:<>
 {target==='Background'&&s.bgRemoved&&<small>Use Cut out → Restore to see the original background.</small>}
 <Previews label="Colour presets" strip options={[
 ...(target==='Photo'?[['Smart balance',measure(bmp)]]:[]),['Mono',{saturation:-100}],['Sunlit',{contrast:14,warmth:15,saturation:22}],['Cool',{contrast:18,warmth:-22,saturation:-12}],['Reset',null]
 ].map(([n,v])=>[n,{colours:{...s.colours,[target]:v}}])} choose={patch=>trial(patch)}/>
 <label>Tint<input type="color" value={v.tint||'#ff8844'} onChange={e=>update({tint:e.target.value,strength:v.strength||45})}/></label>
 {target==='Background'&&<button className={v.solid?'on':''} onClick={()=>update({solid:!v.solid,strength:v.solid?0:100})}>Solid background</button>}
 {['strength','hue','saturation','light','contrast','warmth'].map(key=><label key={key}>{key==='strength'?'Tint mix':key} {v[key]||0}<input aria-label={target+' '+key} type="range" min={key==='strength'?0:key==='hue'?-180:-100} max={key==='hue'?180:100} value={v[key]||0} onChange={e=>update({[key]:+e.target.value})}/></label>)}
 </>}
 </div>
}
