import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {isMp3, mapBatch} from '../uploadPolicy.mjs';
import {concurrency, throttle} from '../policy.js';

const frame = Buffer.alloc(417);
frame.set([0xff,0xfb,0x90,0x64]);
const audio = Buffer.concat([frame,frame]);
test('MP3 frame sizes, variable bitrate, ID3 and padding',()=>{
    const next = Buffer.alloc(523);
    next.set([0xff,0xfb,0xa2,0x64]);
    const tag = Buffer.from([73,68,51,4,0,0,0,0,0,2,0,0]);
    assert.ok(isMp3(audio));
    assert.ok(isMp3(Buffer.concat([tag,frame,next,Buffer.alloc(8)])));
});
test('reject non-audio, incomplete streams and malformed tags',()=>{
    for (const bytes of [null,Buffer.from('not music'),frame,audio.subarray(0,-1),
        Buffer.concat([audio,Buffer.from('extra')]),
        Buffer.concat([Buffer.from([73,68,51,4,0,0,0,0,0,128]),audio])]) {
        assert.equal(isMp3(bytes),false);
    }
});
test('template validation preserves order with at most three concurrent tasks',async()=>{
    let current=0, peak=0;
    const values=[3,1,2,5,4,6,8];
    const results=await mapBatch(values,async value=>{
        peak=Math.max(peak,++current);
        await new Promise(resolve=>setTimeout(resolve,value));
        current--;
        return value;
    });
    assert.deepEqual(results,values);
    assert.equal(peak,3);
});
function response(){
    return Object.assign(new EventEmitter(),{
        set(){return this},status(n){this.code=n;return this},json(){}
    });
}
test('write slots release only once on disconnect or finish',()=>{
    const gate=concurrency(1), first=response(), second=response(), busy=response();
    let started=0;
    const run=res=>gate({},res,()=>started++);
    run(first);run(busy);
    assert.equal(busy.code,503);
    first.emit('close');run(second);first.emit('finish');run(response());
    assert.equal(started,2);
    second.emit('finish');run(response());
    assert.equal(started,3);
});
test('user limits remain separate when accounts share an IP',()=>{
    const gate=throttle(1,60000,{keyFor:req=>req.user.id});
    const run=id=>{const res=response();gate({user:{id}},res,()=>res.status(200));return res.code};
    assert.deepEqual([run(1),run(1),run(2)],[200,429,200]);
});
