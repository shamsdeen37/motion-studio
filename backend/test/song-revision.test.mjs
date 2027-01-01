import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pool,saveTemplates} from '../store.js';
test('stale soundtrack assignment rolls back before writing',async t=>{
 const queries=[];
 const client={release(){},async query(sql){queries.push(sql);return {rowCount:0}}};
 t.mock.method(pool,'connect',async()=>client);
 await assert.rejects(saveTemplates([{row:{id:'one'}}],'draft',1,true,123),{status:409});
 assert.ok(queries[1].endsWith('for update'));
 assert.equal(queries.at(-1),'rollback');
 assert.ok(!queries.some(x=>x.includes('insert into templates')));
});
