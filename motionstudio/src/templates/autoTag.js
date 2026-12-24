// Guesses category, festival and tags from the words in a template.
const norm = (s) => ` ${String(s ?? '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
const FEST_ALIAS = { diwali: ['deepavali'], christmas: ['xmas', 'merry christmas'], ramzan: ['ramadan', 'ramalan'], eid_al_fitr: ['eid mubarak'], new_year: ['happy new year'], pongal: ['பொங்கலோ'], independence_day: ['august 15'], republic_day: ['january 26'], friendship_day: ['friendship day'], valentines_day: ['valentine'] };
const CAT_ALIAS = { birthday: ['bday', 'born day', 'பிறந்தநாள்', 'பிறந்த நாள்'], wedding: ['marriage', 'shaadi', 'திருமண'], friendship: ['friends', 'bestie', 'நண்பன்'], love: ['i love you', 'காதல்'], business: ['offer', 'discount', 'shop'] };

export function suggest(texts, T) {
    const hay = norm(texts.join(' . '));
    const has = (w) => { const n = norm(w); return n.length > 2 && hay.includes(n); };
    // the longest matching name wins, so "Tamil New Year" beats "New Year"
    let festival = '', best = 0;
    for (const f of T?.festivals ?? []) for (const w of [f.label?.en, f.label?.ta, ...(FEST_ALIAS[f.id] ?? [])]) if (w && w.length > best && has(w)) { festival = f.id; best = w.length; }
    let category = '', top = 0, subs = [];
    for (const c of T?.categories ?? []) {
        const hit = (c.subs ?? []).filter(has);
        const own = [c.label?.en, c.label?.ta, ...(CAT_ALIAS[c.id] ?? [])].some(w => w && has(w));
        const score = (own ? 3 : 0) + hit.length;
        if (score > top) { top = score; category = c.id; subs = hit; }
    }
    const found = T?.festivals?.find(f => f.id === festival)?.label?.en;
    const tags = [...new Set([...(T?.tags ?? []).filter(t => t !== 'new' && has(t)), ...subs, ...(found ? [found] : [])].map(t => t.toLowerCase()))].slice(0, 10);
    return { category, festival, tags };
}
