// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fileRefs, newProject, getProject, putProject } from '../projects';
import { StudioEditor } from '../../pages/Editor';

vi.mock('../projects', async (orig) => ({ ...(await orig()), loadSaved: async id => { const rec = await getProject(id); return { rec, project: rec?.project }; }, getProject: vi.fn(), putProject: vi.fn(async () => { }) }));
beforeAll(() => {
    window.PointerEvent ??= class extends MouseEvent {};
    const ctx = new Proxy({ canvas: {} }, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 20 }) : String(k).startsWith('create') ? () => ({ addColorStop() { } }) : () => { }, set: () => true });
    HTMLCanvasElement.prototype.getContext = () => ctx;
    globalThis.ResizeObserver = class { observe() { } disconnect() { } };
    window.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { } });
    document.fonts = { load: () => Promise.resolve() };
});

it('opens a blank project, adds text and saves the JSON', async () => {
    const rec = newProject(1920, 1080);
    getProject.mockResolvedValue(rec);
    const { container: c } = render(<MemoryRouter initialEntries={[`/studio/${rec.id}`]}><Routes><Route path="studio/:pid" element={<StudioEditor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('.ed.wide')).not.toBeNull());
    fireEvent.click([...c.querySelectorAll('.ed-tabs button')].find(b => b.textContent === 'Text'));
    fireEvent.click(c.querySelector('.ed-left .ed-fx'));
    await waitFor(() => expect(putProject.mock.calls.at(-1)?.[0].project.textLayers).toHaveLength(1), { timeout: 3000 });
});
it('records where each file is stored', () => {
    const f = fileRefs('p', { audio: {}, imageLayers: [{ vid: 'v', name: 'a.mp4' }] }, [null, { file: { name: 'x.png', type: 'image/png' } }]);
    expect(f).toMatchObject({ music: 'p', images: [{ slot: 1, key: 'p:img:1', name: 'x.png' }], videos: [{ key: 'p:v', name: 'a.mp4' }] });
});
