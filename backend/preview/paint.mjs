import {createCanvas} from '@napi-rs/canvas';
import {parentPort,workerData} from 'node:worker_threads';
import {sampleSources} from './sources.mjs';
import {renderFrame,resizeProject} from './engine.mjs';
globalThis.OffscreenCanvas=function(w,h){return createCanvas(w,h)};
const tpl=parentPort ? workerData : await new Promise(resolve=>process.once('message',resolve));
if(!(tpl.duration>0&&tpl.width>0&&tpl.height>0))throw Error('Invalid dimensions');
const ratio=tpl.width/tpl.height;
const edge=tpl.compactPreview===true?192:256;
const w=Math.max(16,Math.round(Math.min(edge,edge*ratio))),h=Math.max(16,Math.round(Math.min(edge,edge/ratio)));
tpl.fps ||=30;tpl.grain=0;
for(const key of ['textLayers','imageLayers','effects','stickerLayers','beats'])tpl[key]??=[];
tpl.stickerLayers=tpl.stickerLayers.filter(x=>x.kind!=='image');
const sources=await sampleSources(tpl);
resizeProject(tpl,w,h);
for(const l of tpl.textLayers)if(l.extrude)l.extrude.depth=Math.min(12,l.extrude.depth||0);
const sheet=createCanvas(w*8,h*8),dst=sheet.getContext('2d'),frame=createCanvas(w,h),ctx=frame.getContext('2d');
const duration=Math.min(6.4,tpl.duration);
const first=Math.min(...tpl.imageLayers.map(l=>l.start||0),...tpl.textLayers.map(l=>l.start||0),tpl.duration);
const start=Math.min(Math.max(0,tpl.duration-duration),first);
for(let i=0;i<64;i++){
 const time=start+duration*i/64;
 ctx.save();renderFrame(ctx,tpl,sources,time);ctx.restore();
 dst.drawImage(frame,(i%8)*w,Math.floor(i/8)*h);
}
const jpeg=sheet.toBuffer('image/jpeg',76);
if(parentPort)parentPort.postMessage(jpeg);
else process.send(jpeg,error=>process.exit(error?1:0));
