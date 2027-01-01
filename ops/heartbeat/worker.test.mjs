import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
test('checks only the fixed public health endpoint and surfaces unhealthy responses',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}));
 await worker.scheduled();
 assert.equal(fetch.mock.calls.length,1);
 assert.equal(fetch.mock.calls[0].arguments[0],'https://api.editminute.com/api/health');
 fetch.mock.mockImplementation(async()=>Response.json({ok:false}));
 await assert.rejects(worker.scheduled());
 fetch.mock.mockImplementation(async()=>new Response('',{status:503}));
 await assert.rejects(worker.scheduled());
});

test('recovers from one transient error and does not follow redirects',async t=>{
 const f=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}));
 f.mock.mockImplementationOnce(async()=>new Response(null,{status:503}));
 await worker.scheduled();
 assert.equal(f.mock.calls.length,2);
 assert.equal(f.mock.calls[1].arguments[1].redirect,'manual');
 f.mock.mockImplementation(async()=>new Response(null,{status:301}));
 await assert.rejects(worker.scheduled(),/HTTP 301/);
 assert.equal(f.mock.calls.length,3);
 f.mock.mockImplementation(async()=>new Response('oops'));
 await assert.rejects(worker.scheduled(),/Invalid health JSON/);
});
