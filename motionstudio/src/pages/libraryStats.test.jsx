// @vitest-environment jsdom
import {it,expect} from 'vitest';
import {signals,trendingIds} from './LibraryStats';
import {KEY,rememberAdmin,readAdmin,clearSession} from './adminApi';
const items=['a','b','c'].map((id,i)=>({id,name:id,status:i===2?'draft':'approved',added:'2026-12-01',featured:i===1}));
it('uses published homepage order, including manual limits',()=>{
 expect([...trendingIds(items,{homeRows:[{source:'trending',count:1}]})]).toEqual(['b']);
 expect([...trendingIds(items,{homeRows:[{source:'trending',ids:['c','a'],order:'manual'}]})]).toEqual(['a']);
 expect([...trendingIds(items,{homeRows:[{source:'cat:love'}]})]).toEqual([]);
});
it('keeps growth, soundtrack, reference and tags independent',()=>{
 expect(signals({id:'a',reel:'javascript:test',hasSound:true,week:5,prior:2,tags:['Trending']},new Set())).toEqual({sound:true,reel:false,trend:false,tagged:true,rising:true});
});
it('drops cached library state on a session switch or sign out',()=>{
 sessionStorage.setItem(KEY,'first');rememberAdmin({tab:'library'});expect(readAdmin().tab).toBe('library');
 sessionStorage.setItem(KEY,'second');expect(readAdmin()).toBeNull();
 rememberAdmin({tab:'library'});clearSession();expect(readAdmin()).toBeNull();
});
