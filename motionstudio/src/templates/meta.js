// Pure helpers shared by the catalog, cards and tests (no fetching, no bundled template data).
export const ratioOf = (t) => (t.width === t.height ? '1:1' : t.width > t.height ? '16:9' : '9:16');
export const DEFAULT_COLORS = ['#8B5CF6', '#EC4899'];
export const labelOf = (entry, lang = 'en') => entry?.label?.[lang] ?? entry?.label?.en ?? entry?.id ?? '';
/** Gradient for a card: festival colours win, then category colours. `tax` is manifest.taxonomy. */
export function colorsOf(t, tax) {
    const f = t.festival && tax?.festivals.find(x => x.id === t.festival);
    const c = tax?.categories.find(x => x.id === t.category);
    return f?.colors ?? c?.colors ?? DEFAULT_COLORS;
}
