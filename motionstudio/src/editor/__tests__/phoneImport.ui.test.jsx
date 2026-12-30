// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {render,fireEvent,cleanup,screen,waitFor} from '@testing-library/react';
import {useStagedAudio} from '../AudioPick';
import {photoLimit} from '../../media/formats';
vi.mock('../../media/device',()=>({isPhone:true,isIOS:true}));
function Picker({add,files=true}){
    const [,card] = useStagedAudio(add,files);
    return card;
}
afterEach(cleanup);
it('reduces per-image dimensions for large mobile collages',()=>{
    expect(photoLimit(1)).toBe(2560);
    for (const n of [6,16,110]) expect(n * photoLimit(n)**2).toBeLessThanOrEqual(18000000);
});
it('opens an unfiltered picker, rejects an image and preserves a failed audio import for retry',async()=>{
    const add=vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Picker add={add}/>);
    const input=screen.getByLabelText('Music from Files');
    expect(input.hasAttribute('accept')).toBe(false);
    const select=name=>fireEvent.change(input,{target:{files:[new File(['data'],name)]}});
    select('photo.jpg');
    expect(screen.getByRole('alert').textContent).toMatch(/downloaded/);
    select('recording.M4A');
    fireEvent.click(screen.getByText('Add'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not add/);
    fireEvent.click(screen.getByText('Add'));
    await waitFor(()=>expect(screen.queryByText('recording.M4A')).toBeNull());
    expect(add).toHaveBeenCalledTimes(2);
});
it('keeps device uploads out of the generated voice tool',()=>{
    render(<Picker files={false} add={vi.fn()}/>);
    expect(screen.queryByLabelText('Music from Files')).toBeNull();
});
