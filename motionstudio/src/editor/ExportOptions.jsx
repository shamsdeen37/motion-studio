const sizes=[480,720,1080,1440,2160];
export default function ExportOptions({project:p,value={},onChange,onCover}){
 const edge=Math.min(p.width,p.height),res=value.res??edge,fps=value.fps??p.fps;
 const dimension=n=>Math.round(n*res/edge/2)*2;
 const change=(key,v)=>onChange({...value,[key]:v});
 return <div className="ms-output">
  <label>Resolution<select value={value.res??0} onChange={e=>change('res',Number(e.target.value)||undefined)}>
    <option value={0}>Original · {edge}p</option>
    {sizes.map(n=><option key={n} value={n}>{n}p{n===2160?' · 4K':n===1080?' · Full HD':''}</option>)}
  </select></label>
  <label>Frame rate<select value={fps} onChange={e=>change('fps',Number(e.target.value))}>
    {[...new Set([24,25,30,50,60,p.fps])].sort((a,b)=>a-b).map(f=><option key={f} value={f}>{f} fps</option>)}
  </select></label>
  <label>Quality<select value={value.quality??'high'} onChange={e=>change('quality',e.target.value)}>
    <option value="medium">Smaller file</option><option value="high">High</option><option value="max">Very high</option>
  </select></label>
  <small aria-live="polite">{dimension(p.width)} × {dimension(p.height)} · {fps} fps{res>edge?' · Upscaled from original':''}{res>=1440||fps>30?' · Higher memory use':''}</small>
  <button className="btn ghost sm" onClick={()=>onChange({res:720,fps:30,quality:'high'})}>Low memory · 720p at 30 fps</button>
  {onCover&&<button className="btn ghost sm" onClick={onCover}>Save this frame as cover image</button>}
 </div>
}
