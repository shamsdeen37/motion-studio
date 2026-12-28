import {it,expect} from 'vitest';
import {ordered,inside,getPhoto} from './layout';
import {colour} from './selective';
import {pages} from '../publicPages.mjs';
it('allows the original between layers and appends new photos',()=>{
 const s={order:['b','primary','a'],layers:[{id:'a'},{id:'b'},{id:'c'}]};
 expect(ordered(s).map(p=>p.id)).toEqual(['b','primary','a','c']);
 getPhoto(s,'primary').angle=42;
 expect(ordered(s)[1].angle).toBe(42);
 expect(s.layers.map(p=>p.id)).toEqual(['a','b','c'])
});
it('hit tests rotated portraits in canvas coordinates',()=>{
 const l={x:.5,y:.5,size:20,angle:90},img={width:50,height:100};
 expect(inside(l,.66,.5,100,100,img)).toBe(true);
 expect(inside(l,.5,.66,100,100,img)).toBe(false)
});
it('keeps local colour edits inactive when a subject mask is missing',()=>{
 const data=new Uint8ClampedArray([110,60,55,180]);
 const ctx={canvas:{width:1,height:1},getImageData:()=>({data}),putImageData:()=>{}};
 colour(ctx,{colours:{Person:{strength:100,solid:true,tint:'#00ff00'}}});
 expect([...data]).toEqual([110,60,55,180]);
 colour(ctx,{colours:{Photo:{saturation:-100}}});
 expect(data[0]).toEqual(data[1]);expect(data[3]).toBe(180);
});
it('only advertises public routes with unique titles',()=>{
 expect(new Set(Object.values(pages).map(p=>p[0])).size).toBe(Object.keys(pages).length);
 expect(Object.keys(pages)).not.toContain('/admin');
 expect(Object.keys(pages)).not.toContain('/creator');
 expect(pages['/photo'][0]).toContain('collage')
});
