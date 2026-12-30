import {it,expect} from 'vitest';
import {onlineItem} from './online';
import {audioResult} from '../audio/discover';
it('allows only the licensed sticker collection and plain icon names',()=>{
 expect(onlineItem('fluent-emoji-flat:cat').src).toContain('cat.svg');
 for(const id of ['other:cat','fluent-emoji-flat:../file','fluent-emoji-flat:a?b'])expect(onlineItem(id)).toBeUndefined();
});
const track={id:'1',title:'Loop',url:'https://cdn.freesound.org/previews/1/1-hq.mp3',foreign_landing_url:'https://freesound.org/people/creator/sounds/1',mature:false,duration:10000,license:'cc0',license_url:'https://creativecommons.org/publicdomain/zero/1.0/'};
it('marks preview sources and converts durations from ms',()=>{
 expect(audioResult(track)).toMatchObject({preview:true,seconds:10});
});
it('excludes untrusted origins, long files, mature and non-CC0 results',()=>{
 for(const change of [{url:'https://example.com/test.mp3'},{foreign_landing_url:'javascript:void(0)'},{license:'by'},{mature:true},{duration:800000}])expect(audioResult({...track,...change})).toBeUndefined();
});
