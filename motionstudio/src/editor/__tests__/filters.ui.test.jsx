// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FilterSheet from '../FilterSheet';
import { applyLook, lookById, LOOKS } from '../filters';

afterEach(cleanup);
const doc = () => ({ imageLayers: [{ slot: 0 }], effects: [], duration: 5 });
const run = (fn, d = doc()) => { fn(d); return d; };

describe('FilterSheet', () => {
    it('shows category tabs and a thumbnail per look, and a click applies that look', () => {
        const commit = vi.fn();
        render(<FilterSheet items={[{ kind: 'image', i: 0 }]} layer={{ slot: 0 }} photo={null} time={0} commit={commit} onDone={() => { }} />);
        expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Gradient', 'Basic', 'Portrait', 'Life', 'Scenery', 'Food', 'Pro', 'Movie', 'Retro', 'Night', 'B&W', 'Colour']);
        fireEvent.click(screen.getByRole('tab', { name: 'Basic' }));
        expect(screen.getAllByRole('button', { name: /^(Original|Clear|Vivid)$/ })).toHaveLength(3);
        fireEvent.click(screen.getByRole('tab', { name: 'Movie' }));
        fireEvent.click(screen.getByRole('button', { name: 'Teal cast' }));
        const d = run(commit.mock.calls[0][0]);
        expect(d.imageLayers[0]).toMatchObject({ look: { id: 'tealcast', k: 100 }, filter: 'saturate(1.2) contrast(1.15)' });
        expect(d.imageLayers[0].wash).toHaveLength(1);
    });
    it('marks the active look and shows a strength slider that merges into one undo step', () => {
        const commit = vi.fn(), layer = run(d => applyLook(d, [], lookById('vivid'), 100)).imageLayers[0];
        render(<FilterSheet items={[{ kind: 'image', i: 0 }]} layer={layer} photo={null} time={0} commit={commit} onDone={() => { }} />);
        expect(screen.getByRole('button', { name: 'Vivid' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.change(screen.getByRole('slider'), { target: { value: '40' } });
        expect(commit.mock.calls[0][1]).toBe('look-k');
        expect(run(commit.mock.calls[0][0]).imageLayers[0].look).toEqual({ id: 'vivid', k: 40 });
    });
    it('no slider without a look; Original removes the look', () => {
        const commit = vi.fn();
        render(<FilterSheet items={[]} layer={undefined} photo={null} time={0} commit={commit} onDone={() => { }} />);
        expect(screen.queryByRole('slider')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Original' }));
        const d = doc(); d.imageLayers[0].filter = 'sepia(1)'; d.imageLayers[0].look = { id: 'sepia', k: 100 }; commit.mock.calls[0][0](d);
        expect(d.imageLayers[0].filter).toBeUndefined();
    });
    it('effects tab lists every editor effect once and previews without committing', () => {
        const commit = vi.fn(),previewFx=vi.fn();
        render(<FilterSheet previewFx={previewFx} items={[]} layer={undefined} photo={null} time={1.5} commit={commit} onDone={() => { }} />);
        fireEvent.click(screen.getByRole('button', { name: 'Effects' }));
        const names = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean);
        for (const n of ['White flash', 'Camera shake', 'Glitch burst', 'Big text wall', 'Blur', 'Pixelate', 'Scanlines', 'Cinema bars', 'Colour tint', 'Zoom punch', 'Spotlight', 'Slices']) expect(names).toContain(n);
        fireEvent.click(screen.getByRole('button', { name: 'Pixelate' }));
        expect(previewFx).toHaveBeenCalledWith(expect.objectContaining({fx:expect.objectContaining({type:'pixelate'})}),'playhead');
        fireEvent.click(screen.getByRole('button',{name:'Scanlines'}));
        expect(previewFx).toHaveBeenCalledTimes(2);
        expect(commit).not.toHaveBeenCalled();
    });
    it('every look renders a thumbnail button', () => {
        render(<FilterSheet items={[]} layer={undefined} photo={null} time={0} commit={() => { }} onDone={() => { }} />);
        let total = 0;
        for (const t of screen.getAllByRole('tab')) { fireEvent.click(t); total += screen.getAllByRole('button').filter(b => b.className.includes('lk')).length - 1; }
        expect(total).toBe(LOOKS.length);
    });
});
