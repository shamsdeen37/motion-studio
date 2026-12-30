import {useState} from 'react';
import {Link} from 'react-router-dom';
import {isVideoFile,isAudioFile} from '../audio/extract';
import {identifyPhoto} from '../media/phonePhotos';
import {isImageFile,toUsableImage} from '../media/formats';
const types=[['MP4 · H.264','video/mp4; codecs="avc1.42E01E"'],['WebM · VP9','video/webm; codecs="vp9"'],['HEVC','video/mp4; codecs="hvc1.1.6.L93.B0"'],['MP3','audio/mpeg'],['AAC','audio/mp4; codecs="mp4a.40.2"'],['Opus','audio/ogg; codecs="opus"']];
async function probe(f){
 if(!f.size)throw Error('This file is empty.');
 f = await identifyPhoto(f);
 if(isImageFile(f)){
  const file=await toUsableImage(f),url=URL.createObjectURL(file);
  try{const im=new Image();im.src=url;await im.decode();return 'Image decoded · '+im.naturalWidth+' × '+im.naturalHeight}finally{URL.revokeObjectURL(url)}
 }
 if(!isVideoFile(f)&&!isAudioFile(f))throw Error('Unknown media type. Try PNG, JPEG, MP4 or WAV.');
 const el=document.createElement(isVideoFile(f)?'video':'audio'),url=URL.createObjectURL(f);
 try{return await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Preview timed out. Try a smaller clip.')),15000);
  el.onloadeddata=()=>{clearTimeout(timer);resolve('First sample decoded · '+(el.videoWidth?el.videoWidth+' × '+el.videoHeight+' · ':'')+(Number.isFinite(el.duration)?el.duration.toFixed(1)+' s':'duration unavailable'))};
  el.onerror=()=>{clearTimeout(timer);reject(Error('Native preview unavailable. Try H.264/AAC in MP4, or WAV for audio.'))};
  el.preload='auto';el.muted=true;el.playsInline=true;el.src=url;
 })}finally{el.removeAttribute('src');el.load();URL.revokeObjectURL(url)}
}
export default function Compatibility(){
 const [result,setResult]=useState(''),[busy,setBusy]=useState(false);
 async function check(e){const f=e.target.files[0];if(!f)return;e.target.value='';setBusy(true);setResult('Reading media…');
 try{setResult(f.name+' · '+await probe(f))}catch(err){setResult(err.message)}finally{setBusy(false)}}
 return <main className="prose"><h1>Check media support</h1><p>Test one local file before editing. This checks an image or the first playable sample. Full playback and export depend on the rest of the file and available memory.</p>
 <label>Choose a local photo, video or audio file<input className="in" disabled={busy} type="file" onChange={check}/></label><p role="status">{result}</p>
 <h2>Browser playback estimates</h2><dl className="codec-list">{types.map(([name,mime])=><div key={name}><dt>{name}</dt><dd>{{probably:'Likely',maybe:'Try a file','':'Unavailable'}[document.createElement(mime.split('/')[0]).canPlayType(mime)]}</dd></div>)}</dl>
 <p>For lower-memory devices, try 720p at 30 fps. HEIC and TIFF photos use conversion when native decoding fails. Animated images import as stills. Camera RAW and protected files may need conversion elsewhere.</p><Link to="/studio">Open video editor</Link> · <Link to="/photo">Open photo editor</Link></main>
}
