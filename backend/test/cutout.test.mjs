import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleSources} from '../preview/sources.mjs';
import {createCanvas} from '@napi-rs/canvas';
function pixel(img,x,y){let c=createCanvas(360,576),g=c.getContext('2d');g.drawImage(img,0,0);return Array.from(g.getImageData(x,y,1,1).data)}
test('matching photo and transparent cut layer even when cutouts count is missing',async()=>{
 const s=await sampleSources({id:'paired',requiredImages:3,imageLayers:[{slot:0},{slot:3},{slot:4},{slot:5}]});
 for(let k=0;k<3;k++){
 assert.equal(pixel(s[k+3],6,5)[3],0);assert.equal(pixel(s[k],6,5)[3],255);
 const a=pixel(s[k],180,230),b=pixel(s[k+3],180,230);assert.ok(b[3]>245&&a.every((v,i)=>Math.abs(v-b[i])<10));
 }
});
test('video stand-in does not replace the ordinary slot with transparent pixels',async()=>{
 let m={id:'video',requiredImages:1,imageLayers:[{vid:'test',slot:0,cutVideo:true}]};
 let s=await sampleSources(m);assert.equal(pixel(s[m.imageLayers[0].slot],6,5)[3],0);assert.equal(pixel(s[0],6,5)[3],255)
});
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {loadImage} from '@napi-rs/canvas';
test('preview worker preserves the background outside the cutout',async()=>{
 const worker=new Worker(new URL('../preview/paint.mjs',import.meta.url),{workerData:{id:'test',width:360,height:576,background:{type:'solid',color:'#00ff00'},duration:2,fps:30,requiredImages:1,grain:0,vignette:0,imageLayers:[{id:'cut',slot:1,start:0,end:2,fit:'cover'}],textLayers:[],effects:[]}});
 const [data]=await once(worker,'message');
 const img=await loadImage(Buffer.from(data));
 const green=([r,g,b])=>g>180&&r<80&&b<80;
 assert.ok(green(pixel(img,5,5)));
 assert.ok(!green(pixel(img,80,128)));
});
