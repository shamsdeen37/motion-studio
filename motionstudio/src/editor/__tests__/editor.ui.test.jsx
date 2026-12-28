// @vitest-environment jsdom
// Mounts the real Editor page and drives it like a user: drag in the preview, undo, select / delete keyframes.
// Needs the dev dependencies `jsdom` and `@testing-library/react`.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { waitFor, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Editor from '../../pages/Editor';
import { templates } from '../../templates';
import { getTemplateBody } from '../../templates/catalog';

const fakeCtx = () => new Proxy({ canvas: {} }, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 20 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { } }) : () => { }, set: () => true });
const VIEW = { left: 100, top: 50, width: 540, height: 960 }; // template is 1080x1920 -> 0.5 px per template px

beforeAll(async () => {
    window.PointerEvent ??= class extends MouseEvent {};
    // the editor now loads its template over fetch; serve it from the bundled test copies and warm the cache so it renders synchronously
    globalThis.fetch = async (url) => { const t = templates.find(x => String(url).endsWith(`/${x.id}.json`)); return { ok: !!t, status: t ? 200 : 404, json: async () => t }; };
    await Promise.all(templates.map(x => getTemplateBody(x.id)));
    HTMLCanvasElement.prototype.getContext = () => fakeCtx();
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 900, height: 1100 } }]); } disconnect() { } };
    window.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { } });
    document.fonts = { load: () => Promise.resolve() };
    Element.prototype.getBoundingClientRect = function () { return this.classList?.contains('ed-viewport') ? { ...VIEW, right: VIEW.left + VIEW.width, bottom: VIEW.top + VIEW.height, x: VIEW.left, y: VIEW.top } : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; };
    window.confirm = () => true;
});
afterEach(() => { cleanup(); localStorage.clear(); });

const tpl = templates.find(t => t.id === 'attitude_edit_001'); // text 0: x = centre, y = 1500, visible 0.2s – 6.47s
const open = () => render(<MemoryRouter initialEntries={[`/editor/${tpl.id}?edit=1`]}><Routes><Route path="editor/:id" element={<Editor />} /></Routes></MemoryRouter>);
const toClient = (x, y) => ({ clientX: VIEW.left + x / 2, clientY: VIEW.top + y / 2, button: 0 });
const scrub = (c, t) => fireEvent.change(c.container.querySelector('.ed-transport input[type=range]'), { target: { value: String(t) } });
const field = (label) => screen.getByText(label, { selector: 'label' }).parentElement.querySelector('input[type=number]');
const keys = (c) => c.container.querySelectorAll('.ed-key').length;

describe('Editor UI', () => {
    it('drags text in the preview, and one Ctrl+Z undoes the whole drag', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy()); scrub(c, 2);
        const vp = c.container.querySelector('.ed-viewport');
        fireEvent.pointerDown(vp, toClient(540, 1500));            // grab the text
        expect(field('Position Y').value).toBe('1500');             // selected -> inspector shows it
        for (const [dx, dy] of [[40, -40], [80, -90], [100, -100]]) fireEvent.pointerMove(window, toClient(540 + dx * 2, 1500 + dy * 2));
        fireEvent.pointerUp(window);
        expect(+field('Position X').value).toBe(740); expect(+field('Position Y').value).toBe(1300);
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });     // ONE undo for the whole drag
        expect(+field('Position Y').value).toBe(1500);
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
        expect(+field('Position Y').value).toBe(1300);
    });
    it('clicking empty space deselects; the handles appear for a selected element', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy()); scrub(c, 2);
        const vp = c.container.querySelector('.ed-viewport');
        fireEvent.pointerDown(vp, toClient(540, 1500)); fireEvent.pointerUp(window);
        expect(c.container.querySelectorAll('.ed-h-dot').length).toBe(5); // 4 corners + rotate
        // The image fills the frame. Use the empty stage margin outside the image.
        fireEvent.pointerDown(c.container.querySelector('.ed-canvaswrap'), toClient(60,60)); fireEvent.pointerUp(window,toClient(60,60));
        expect(c.container.querySelectorAll('.ed-h-dot').length).toBe(0);
    });
    it('keyframes: add with K, select by clicking, delete with Del (the layer stays), undo brings it back', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy()); scrub(c, 2);
        const vp = c.container.querySelector('.ed-viewport');
        fireEvent.pointerDown(vp, toClient(540, 1500)); fireEvent.pointerUp(window); // select the text
        const clips = () => c.container.querySelectorAll('.ed-clip').length;
        const before = clips();
        fireEvent.keyDown(window, { key: 'k' });                    // key at 2.0s on the current track
        scrub(c, 3.5); fireEvent.keyDown(window, { key: 'k' });     // and at 3.5s
        expect(keys(c)).toBe(2);
        const k = c.container.querySelectorAll('.ed-key')[0];
        fireEvent.pointerDown(k, { clientX: 300, button: 0 }); fireEvent.pointerUp(window);
        expect(c.container.querySelectorAll('.ed-key.sel').length).toBe(1);
        fireEvent.keyDown(window, { key: 'Delete' });
        expect(keys(c)).toBe(1); expect(clips()).toBe(before);       // only the key went away
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
        expect(keys(c)).toBe(2);
    });
    it('right-click on a keyframe deletes it; Delete with no key selected deletes the layer', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy()); scrub(c, 2);
        const vp = c.container.querySelector('.ed-viewport');
        fireEvent.pointerDown(vp, toClient(540, 1500)); fireEvent.pointerUp(window);
        fireEvent.keyDown(window, { key: 'k' }); scrub(c, 3.5); fireEvent.keyDown(window, { key: 'k' });
        fireEvent.contextMenu(c.container.querySelectorAll('.ed-key')[1]);
        expect(keys(c)).toBe(1);
        const n = c.container.querySelectorAll('.ed-clip').length;
        fireEvent.keyDown(window, { key: 'Delete' });                // nothing selected key-wise -> deletes the clip
        expect(c.container.querySelectorAll('.ed-clip').length).toBe(n - 1);
    });
    it('panels can be hidden and shown', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy());
        expect(c.container.querySelector('.ed-left.off')).toBeNull();
        fireEvent.click(c.container.querySelector('button[title="Show / hide the media panel"]'));
        expect(c.container.querySelector('.ed-left.off')).not.toBeNull();
        fireEvent.click(c.container.querySelector('button[title="Show / hide the inspector"]'));
        expect(c.container.querySelector('.ed-right.off')).not.toBeNull();
    });
    it('split cuts the selected clip at the playhead (S) and Ctrl+Z puts it back', async () => {
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy()); scrub(c, 2);
        const vp = c.container.querySelector('.ed-viewport');
        fireEvent.pointerDown(vp, toClient(540, 1500)); fireEvent.pointerUp(window);
        const n = c.container.querySelectorAll('.ed-clip').length;
        fireEvent.keyDown(window, { key: 's' });
        expect(c.container.querySelectorAll('.ed-clip').length).toBe(n + 1);
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
        expect(c.container.querySelectorAll('.ed-clip').length).toBe(n);
    });
    it('music: the clip + beat rows show, selecting it opens the Audio tab, Delete removes it, and nothing crashes', async () => {
        localStorage.setItem(`motionstudio:project:${tpl.id}`, JSON.stringify({ ...tpl, beats: [1, 2], audio: { name: 'song.mp3', start: 0, trimStart: 0, trimEnd: 8, fileDuration: 8, volume: 1, fadeIn: 0, fadeOut: 0 } }));
        const c = open(); await waitFor(() => expect(c.container.querySelector('.ed')).toBeTruthy());
        expect(c.container.querySelector('.ed-audio')).not.toBeNull(); expect(c.container.querySelectorAll('.ed-beatm').length).toBe(2);
        fireEvent.pointerDown(c.container.querySelector('.ed-audio'), { clientX: 400, button: 0 }); fireEvent.pointerUp(window);
        expect(screen.getByText('Beats', { selector: 'h4', exact: false })).toBeTruthy();   // Audio tab is open
        fireEvent.keyDown(window, { key: 'Delete' });
        expect(c.container.querySelector('.ed-audio')).toBeNull();
    });
});
