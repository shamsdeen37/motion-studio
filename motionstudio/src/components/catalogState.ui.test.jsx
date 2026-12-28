// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,fireEvent,screen,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import CatalogState from './CatalogState';
import {CATALOG_REFRESH} from '../templates/catalog';
it('explains connectivity failure and refreshes instead of reloading the whole page',()=>{const f=vi.fn();window.addEventListener(CATALOG_REFRESH,f);render(<MemoryRouter><CatalogState error={{status:403}}/></MemoryRouter>);expect(screen.getByText(/CORS configuration/)).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Refresh'}));expect(f).toHaveBeenCalledOnce();window.removeEventListener(CATALOG_REFRESH,f);cleanup()});
it('distinguishes empty database from service failure',()=>{render(<MemoryRouter><CatalogState empty/></MemoryRouter>);expect(screen.getByText('No published templates yet')).toBeTruthy();expect(screen.getByRole('link',{name:'Create video'}).getAttribute('href')).toBe('/studio');cleanup()});
