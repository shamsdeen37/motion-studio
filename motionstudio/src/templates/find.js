// Search public listing fields only. Keep vowel signs in Tamil and other scripts.
function normalize(value) {
    return String(value ?? '').normalize('NFKC').toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

function near(a, b) {
    // One insertion, deletion, substitution or adjacent transposition.
    if (!/^[a-z]{5,40}$/.test(a) || !/^[a-z]+$/.test(b) || Math.abs(a.length - b.length) > 1) return false;
    if (a.length > b.length) [a,b] = [b,a];
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length) return a.slice(i) === b.slice(i+1);
    return a.slice(i+1) === b.slice(i+1) ||
        (a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2) === b.slice(i+2));
}

export function matcher(query, tax) {
    const phrase = normalize(query);
    if (!phrase) return null;
    const terms = [...new Set(phrase.split(' '))];
    const labels = list => new Map((list || []).map(({id,label}) =>
        [id, typeof label === 'string' ? label : Object.values(label || {}).join(' ')]));
    const categories = labels(tax?.categories), festivals = labels(tax?.festivals), languages = labels(tax?.languages);
    return t => {
        const title = normalize(t.name);
        if (title === phrase) return 4;
        if (title.includes(phrase)) return 3;
        const fields = normalize([title, t.hook, ...(t.tags || []), t.category, categories.get(t.category),
            t.festival, festivals.get(t.festival), languages.get(t.lang)].join(' '));
        const words = fields.split(' ');
        let score = 2;
        for (const term of terms) {
            if (fields.includes(term)) continue;
            if (term === 'bday' && fields.includes('birthday')) continue;
            if (!words.some(word => near(term, word))) return 0;
            score = 1;
        }
        return score;
    };
}
