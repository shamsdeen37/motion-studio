// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {render,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import Seo from './Seo';
import {pages} from './publicPages.mjs';
import {guidePath} from './reelGuide.mjs';
import ReelGuide from './pages/ReelGuide';
const site='https://editminute.com';
const mount=path=>render(<MemoryRouter initialEntries={[path]}><Seo/></MemoryRouter>);
afterEach(()=>{cleanup();vi.unstubAllEnvs()});
it('keeps homepage identity unique and removes it in the editor',()=>{
 vi.stubEnv('VITE_SITE_URL',site);
 mount('/');cleanup();mount('/');
 expect(document.querySelectorAll('#editminute-website')).toHaveLength(1);
 expect(JSON.parse(document.getElementById('editminute-website').textContent)).toMatchObject({name:'EditMinute',url:site+'/',alternateName:['Edit Minute','editminute.com']});
 cleanup();mount('/editor/demo');
 expect(document.querySelector('link[rel=canonical]')).toBeNull();
 expect(document.getElementById('editminute-website')).toBeNull();
 expect(document.querySelector('meta[name=robots]').content).toContain('noindex');
});
it('uses unique titles and canonical URLs on public pages',()=>{
 vi.stubEnv('VITE_SITE_URL',site);
 expect(new Set(Object.values(pages).map(p=>p[0])).size).toBe(Object.keys(pages).length);
 for(const path of Object.keys(pages)){
  mount(path+'?utm_source=share');
  expect(document.querySelector('link[rel=canonical]').href).toBe(site+path);
  expect(document.title).toBe(pages[path][0]);cleanup();
 }
});
it('links the guide to templates and the editor',()=>{
 expect(pages[guidePath]).toBeTruthy();
 const view=render(<MemoryRouter><ReelGuide/></MemoryRouter>);
 expect(view.container.querySelectorAll('h2')).toHaveLength(4);
 expect([...view.container.querySelectorAll('a')].map(a=>a.getAttribute('href'))).toEqual(['/explore','/explore?lang=ta','/studio','/compatibility']);
});
