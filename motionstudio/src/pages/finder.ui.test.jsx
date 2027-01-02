// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import Explore from './Explore';
import {queryItems} from '../templates/catalog';

const items = Array.from({length:38},(_,i) => ({
    id:'id'+i, name:i===37?'Birthday Reveal':'Trip '+i, category:i===37?'birthday':'travel',
    tags:['trending'],lang:'en',requiredImages:i===37?6:12,duration:15.8,added:'2026',featured:false
}));
vi.mock('../hooks/useCatalog',()=>({useMeta:()=>({meta:{taxonomy:{}}}),usePage:()=>({data:{items}})}));
vi.mock('../components/Layout',()=>({AdSlot:()=>null}));
vi.mock('../components/previewWarm',()=>({warmCard:()=>undefined}));
afterEach(()=>{cleanup();localStorage.clear()});
const show=(url='/explore')=>render(<MemoryRouter initialEntries={[url]}><Explore/></MemoryRouter>);
const button=name=>screen.getByRole('button',{name});
it('reaches the last card and focuses the new result count',()=>{
    show('/explore?sort=photos');
    fireEvent.click(button('Next'));
    expect(document.activeElement.textContent).toContain('25–38');
    expect(screen.getAllByRole('article')).toHaveLength(14);
    fireEvent.click(button('Previous'));
    expect(screen.getByRole('link',{name:'Open Birthday Reveal'}).getAttribute('href')).toBe('/editor/id37');
});
it('combines filters and live search, resets page and recovers keyboard focus',()=>{
    show('/explore?page=2');
    const input=screen.getByRole('searchbox');
    fireEvent.change(input,{target:{value:'birhtday'}});
    expect(screen.getByText('1 template')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Photos or clips'),{target:{value:'12'}});
    expect(screen.getByText('0 templates')).toBeTruthy();
    fireEvent.click(button('Clear filters'));
    expect(document.activeElement).toBe(input);
    fireEvent.change(input,{target:{value:'trending'}});
    expect(input.value).toBe('trending');
    expect(screen.getByText(/of 38 templates/)).toBeTruthy();
});
it('keeps saved templates separate and searchable',()=>{
    show('/explore?q=bday');
    fireEvent.click(button('Add Birthday Reveal to wishlist'));
    fireEvent.click(screen.getByText('Wishlist (1)'));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.click(button('Remove Birthday Reveal from wishlist'));
    expect(screen.getByText(/Tap the heart/)).toBeTruthy();
});
it('ranks titles first, checks duration and slots, respects numbers and Tamil',()=>{
    const list=[{...items[0],name:'New year',tags:['birthday']},{...items[1],name:'Birthday',hook:'பொங்கல்'}];
    expect(queryItems(list,{q:'BIRTHDAY!',sort:'relevance'}).items[0].id).toBe('id1');
    expect(queryItems(list,{q:'பொங்கல்',dur:'16',slots:'12'}).total).toBe(1);
    expect(queryItems(items,{q:'trip 999'}).total).toBe(0);
    expect(queryItems(items,{q:'bday reveal'}).total).toBe(1);
});
