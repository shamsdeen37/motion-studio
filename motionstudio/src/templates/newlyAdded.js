// A virtual category leaves the template's original category unchanged.
export const NEW = 'newly-added';
export const NEW_CAT = 'home:newly-added';
export const NEW_URL = '/explore?cat=' + encodeURIComponent(NEW_CAT);
export function newRow(tax) {
    return Array.isArray(tax?.homeRows) && tax.homeRows.find(r => r?.source === NEW);
}
export function selected(row, items) {
    const byId = new Map(items.filter(t => !t.status || t.status === 'approved').map(t => [t.id,t]));
    return [...new Set(Array.isArray(row?.ids) ? row.ids : [])].map(id => byId.get(id)).filter(Boolean);
}
