import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verification,checkVerification} from './adsense.mjs';
const id='pub-9876543210123456';
test('verification is off by default',()=>{
    assert.equal(verification(),null);
    assert.equal(verification('  '),null);
    checkVerification(null,'<head></head>',null);
    assert.throws(()=>checkVerification(null,'','stale'));
});
test('supports both public ID formats without loading advertising code',()=>{
    const config=verification(id);
    assert.deepEqual(verification(' ca-'+id+' '),config);
    assert.equal(config.meta,'<meta name="google-adsense-account" content="ca-'+id+'">');
    assert.equal(config.record,'google.com, '+id+', DIRECT, f08c47fec0942fa0\n');
    checkVerification(config,'<head>'+config.meta+'</head>',config.record);
});
test('rejects examples, incomplete IDs and markup',()=>{
    for(const v of ['pub-1234567890123456','ca-pub-0000000000000000','pub-123',id+'"><script>',id+'\nextra'])
        assert.throws(()=>verification(v));
});
test('catches duplicate, missing, misplaced and mismatched records',()=>{
    const c=verification(id);
    for(const html of ['',c.meta+c.meta,'<head></head>'+c.meta])
        assert.throws(()=>checkVerification(c,html,c.record));
    assert.throws(()=>checkVerification(c,c.meta,'wrong'));
});
