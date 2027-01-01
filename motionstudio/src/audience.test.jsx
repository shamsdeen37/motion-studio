// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {countSite,source} from './hooks/audience';
import {Privacy} from './pages/Legal';
import {Audience} from './pages/Audience';
import {call} from './pages/adminApi';
vi.mock('./pages/adminApi',()=>({API:'https://api.example/api',hasToken:()=>!!sessionStorage.getItem('staff'),call:vi.fn()}));
afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.unstubAllGlobals();vi.restoreAllMocks()});
it('separate opt-in, one load per document, no referral URL, withdrawal',()=>{
 const send=vi.fn().mockResolvedValue({});vi.stubGlobal('fetch',send);
 localStorage.setItem('ms_analytics','yes');
 countSite('load');expect(send).not.toHaveBeenCalled();
 render(<MemoryRouter><Privacy/></MemoryRouter>);
 const checkbox=screen.getByLabelText('Allow optional website and export counting');
 fireEvent.click(checkbox);
 countSite('load');countSite('load');countSite('photo');
 expect(send).toHaveBeenCalledTimes(2);
 expect(send.mock.calls[0][1].referrerPolicy).toBe('no-referrer');
 expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({visitor:localStorage.em_site_id,kind:'home',source:'unknown'});
 fireEvent.click(checkbox);countSite('video');
 expect(localStorage.getItem('em_site_id')).toBeNull();
 expect(send).toHaveBeenCalledTimes(2);
});
it('respects staff and privacy signals',()=>{
 const send=vi.fn();vi.stubGlobal('fetch',send);
 localStorage.setItem('em_stats','yes');sessionStorage.setItem('staff','1');countSite('video');
 sessionStorage.clear();vi.stubGlobal('navigator',{globalPrivacyControl:true});countSite('photo');
 vi.stubGlobal('navigator',{doNotTrack:'1'});countSite('video');
 expect(send).not.toHaveBeenCalled();
});
it('groups referrers and handles transport failures',async()=>{
 expect(source('https://l.instagram.com/a')).toBe('instagram');
 expect(source('https://www.google.co.in/')).toBe('google');
 expect(source('https://notgoogle.com/')).toBe('other');
 localStorage.setItem('em_stats','yes');
 vi.stubGlobal('fetch',vi.fn().mockRejectedValue(Error('offline')));
 expect(()=>countSite('video')).not.toThrow();
 call.mockRejectedValueOnce(Error('offline'));
 render(<Audience range={7}/>);
 expect(await screen.findByText(/Site counts unavailable/)).toBeTruthy();
});
