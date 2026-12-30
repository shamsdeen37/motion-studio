import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
test('checks only the fixed public health endpoint and surfaces unhealthy responses',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}));
 await worker.scheduled();
 assert.equal(fetch.mock.calls.length,1);
 assert.equal(fetch.mock.calls[0].arguments[0],'https://motion-studio-2ucr.onrender.com/api/health');
 fetch.mock.mockImplementation(async()=>Response.json({ok:false}));
 await assert.rejects(worker.scheduled());
 fetch.mock.mockImplementation(async()=>new Response('',{status:503}));
 await assert.rejects(worker.scheduled());
});
