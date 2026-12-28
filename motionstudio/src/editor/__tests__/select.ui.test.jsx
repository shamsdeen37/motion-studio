// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from 'vitest';
import { waitFor, cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Editor from '../../pages/Editor';
import { templates } from '../../templates';
import { getTemplateBody } from '../../templates/catalog';

const tpl = templates.find(t => t?.imageLayers?.length > 2 && t.textLayers?.length);
beforeAll(async () => {
    window.PointerEvent ??= class extends MouseEvent {};
    globalThis.fetch = async (url) => { const t = templates.find(x => String(url).endsWith(`/${x?.id}.json`)); return { ok: !!t, status: t ? 200 : 404, json: async () => t }; };
    await getTemplateBody(tpl.id);
    const ctx = new Proxy({ canvas: {} }, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 20 }) : String(k).startsWith('create') ? () => ({ addColorStop() { } }) : () => { }, set: () => true });
    HTMLCanvasElement.prototype.getContext = () => ctx;
    globalThis.ResizeObserver = class { observe() { } disconnect() { } };
    window.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { } });
    document.fonts = { load: () => Promise.resolve() };
});
afterEach(() => { cleanup(); localStorage.clear(); });
const at = (el) => parseFloat(el.style.left);

it('ctrl-click selects several clips, dragging one moves them all, one undo restores', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    const q = (s) => c.querySelector(`[data-item="${s}"]`);
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    expect(c.querySelector('.ed-selbar b').textContent).toMatch(/selected/);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(c.querySelector('.ed-selbar')).toBeNull();
    const press = (id, o) => { fireEvent.pointerDown(q(id), { button: 0, clientX: 100, ...o }); fireEvent.pointerUp(window); };
    press('image:0'); press('image:1', { ctrlKey: true });
    expect(c.querySelector('.ed-selbar b').textContent).toBe('2 selected');
    const before = [at(q('image:0')), at(q('image:1'))];
    fireEvent.click(c.querySelector('[title^="Delete and close"]').parentElement.children[1]); // Align start
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'd', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    press('image:0'); press('image:1', { ctrlKey: true });
    fireEvent.pointerDown(q('image:0'), { button: 0, clientX: 100 });
    fireEvent(window, new MouseEvent('pointermove', { clientX: 116, altKey: true }));
    fireEvent.pointerUp(window);
    const after = [at(q('image:0')), at(q('image:1'))];
    expect(after[1] - before[1]).toBeCloseTo(after[0] - before[0]);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect([at(q('image:0')), at(q('image:1'))]).toEqual(before);
});

it('adds a photo from the library and undoes it in one step', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    const count = () => c.querySelectorAll('[data-item^="image:"]').length, n = count();
    fireEvent.click(c.querySelector('[title^="Magnetic photo track"]'));
    fireEvent.click(c.querySelector('.ed-add'));
    expect(count()).toBe(n + 1);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(count()).toBe(n);
});

it('adds a sound effect, selects it without crashing, and deletes it', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    fireEvent.click([...c.querySelectorAll('.ed-tabs button')].find(b => b.textContent === 'Audio'));
    fireEvent.click(c.querySelector('[data-sfx="pop"]'));
    expect(c.querySelector('[data-item="sound:0"]')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(c.querySelector('[data-item="sound:0"]')).toBeNull();
});

it('hides a whole track from its header', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    fireEvent.click(c.querySelector('.ed-eye'));
    expect(c.querySelector('.ed-eye.off')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(c.querySelector('.ed-eye.off')).toBeNull();
});

it('closes a panel, brings it back, and switches to the big preview', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    const off = () => c.querySelector('.ed-left').classList.contains('off');
    fireEvent.click(c.querySelector('.ed-left .ed-sheet-x'));
    expect(off()).toBe(true);
    fireEvent.click(c.querySelector('[title="Show / hide the media panel"]'));
    expect(off()).toBe(false);
    fireEvent.click(c.querySelector('[title="Bigger video"]'));
    expect(c.querySelector('.ed.big')).not.toBeNull();
});

it('places the video by its shape: vertical on the right layout', async () => {
    const { container: c } = render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(c.querySelector('[data-item]')).toBeTruthy());
    expect(c.querySelector(tpl.height > tpl.width ? '.ed.tall' : '.ed.wide')).not.toBeNull();
});
