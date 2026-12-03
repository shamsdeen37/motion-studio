import { describe, expect, it } from 'vitest';
import { queryItems } from '../catalog';
import { colorsOf } from '../meta';

const tax = { languages: [], categories: [{ id: 'festival', colors: ['#1', '#2'] }], festivals: [{ id: 'pongal', label: { en: 'Pongal', ta: 'பொங்கல்' }, colors: ['#a', '#b'] }] };
const mk = (i, o = {}) => ({ id: 't' + i, name: 'Template ' + i, category: 'birthday', festival: null, lang: 'en', tags: [], duration: 30, requiredImages: 3, featured: false, added: '2026-01-' + String(10 + (i % 20)), ...o });
const items = [...Array.from({ length: 100 }, (_, i) => mk(i)), mk(200, { category: 'festival', festival: 'pongal', lang: 'ta', name: 'பொங்கல் வாழ்த்து', tags: ['wishes'], featured: true })];

describe('catalog queryItems', () => {
    it('paginates and never returns more than one page', () => {
        const r = queryItems(items, { size: 24 }, tax);
        expect(r.items).toHaveLength(24); expect(r.total).toBe(101); expect(r.pages).toBe(5);
        expect(queryItems(items, { page: 5, size: 24 }, tax).items).toHaveLength(5);
        expect(queryItems(items, { page: 99, size: 24 }, tax).page).toBe(5); // clamped
    });
    it('filters by festival, language and category', () => {
        expect(queryItems(items, { fest: 'pongal' }, tax).total).toBe(1);
        expect(queryItems(items, { lang: 'ta' }, tax).total).toBe(1);
        expect(queryItems(items, { cat: 'birthday' }, tax).total).toBe(100);
        expect(queryItems(items, { lang: 'ta', cat: 'birthday' }, tax).total).toBe(0);
    });
    it('searches name, tags and festival labels in English and Tamil', () => {
        expect(queryItems(items, { q: 'பொங்கல்' }, tax).total).toBe(1);
        expect(queryItems(items, { q: 'pongal' }, tax).total).toBe(1);
        expect(queryItems(items, { q: 'wishes' }, tax).total).toBe(1);
    });
    it('trending puts featured first; new sorts by date', () => {
        expect(queryItems(items, { sort: 'trending' }, tax).items[0].id).toBe('t200');
        const n = queryItems(items, { sort: 'new', size: 100 }, tax).items;
        expect(n[0].added >= n[50].added).toBe(true);
    });
    it('card colours: festival wins over category', () => {
        expect(colorsOf(items[100], tax)).toEqual(['#a', '#b']);
        expect(colorsOf({ category: 'festival' }, tax)).toEqual(['#1', '#2']);
    });
});
