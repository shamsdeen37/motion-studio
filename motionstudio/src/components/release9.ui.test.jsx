// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import Wishlist from './Wishlist';
import ExportOptions from '../editor/ExportOptions';
afterEach(()=>{cleanup();localStorage.clear()});
it('keeps saved templates after remount and syncs both buttons',()=>{
 const ui=<><Wishlist id="one" name="One"/><Wishlist compact id="one" name="One"/></>;
 render(ui);fireEvent.click(screen.getAllByRole('button')[0]);
 expect(screen.getAllByLabelText('Remove One from wishlist')).toHaveLength(2);
 cleanup();render(ui);fireEvent.click(screen.getAllByRole('button')[1]);
 expect(screen.getAllByLabelText('Add One to wishlist')).toHaveLength(2);
});
it('shows exact portrait dimensions and keeps quality on resolution change',()=>{
 const change=vi.fn();
 render(<ExportOptions project={{width:1080,height:1920,fps:30}} value={{res:720,quality:'max'}} onChange={change}/>);
 screen.getByText(/720 × 1280/);
 fireEvent.change(screen.getByLabelText('Resolution'),{target:{value:'2160'}});
 expect(change).toHaveBeenCalledWith({res:2160,quality:'max'});
});
