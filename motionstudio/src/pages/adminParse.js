// Pure helpers for the admin page (kept separate so they can be unit-tested).

export const pretty = (o) => JSON.stringify(o, null, 2);
export const idOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
export const uid = () => Math.random().toString(36).slice(2, 9);

export function tryParse(text) {
    try { return [JSON.parse(text), null]; } catch (e) { return [null, e.message]; }
}

/** Text copied from an AI chat -> JSON value. Tolerates ```json fences and chatter before/after the JSON. */
export function parseLoose(text) {
    const t = String(text).trim().replace(/^\uFEFF/, '');
    let [v, e] = tryParse(t);
    if (!e) return v;
    const firstError = e;
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) { [v, e] = tryParse(fence[1].trim()); if (!e) return v; }
    const a = t.search(/[[{]/), z = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (a >= 0 && z > a) { [v, e] = tryParse(t.slice(a, z + 1)); if (!e) return v; }
    throw new Error(firstError);
}

/** Listing fields. A "meta" block in the JSON wins; otherwise fall back to what the template itself says. */
export function metaFrom(m = {}, body = {}) {
    const tags = m.tags ?? body.tags ?? '';
    return {
        category: idOf(m.category ?? body.category) || 'general', festival: idOf(m.festival ?? body.festival), lang: m.lang ?? body.lang ?? 'en',
        tags: Array.isArray(tags) ? tags.join(', ') : String(tags), hook: m.hook ?? '', thumb: m.thumb ?? '', featured: !!m.featured,
    };
}

/** One JSON value (a template, an array of templates, or { templates: [...] }) -> editable drafts. */
export function toDrafts(value, source) {
    const list = Array.isArray(value) ? value : Array.isArray(value?.templates) ? value.templates : [value];
    const drafts = [];
    let skipped = 0;
    for (const raw of list) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { skipped++; continue; }
        const { meta, ...body } = raw;
        drafts.push({ key: uid(), source, meta: metaFrom(meta, body), text: pretty(body), check: null });
    }
    return { drafts, skipped };
}

/** What the API expects for one template: the body plus a "meta" block. null if the text is not valid JSON. */
export function payloadOf(d) {
    const [body, err] = tryParse(d.text);
    return err || !body || typeof body !== 'object' || Array.isArray(body) ? null : { ...body, meta: d.meta };
}
export const sigOf = (d) => d.text + '\u0000' + JSON.stringify(d.meta);
