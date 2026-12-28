// Colour looks (filters). Every look is a handful of CSS-filter numbers measured from "no change", so ONE strength slider
// (0-100) can blend any of them with the original. The result is a plain CSS filter string stored in layer.filter, which the
// renderer already draws and the exporter already bakes in, and the server accepts: no engine or schema change needed.
//
// A look can also carry `w`: up to two colour washes [[colour, blend, alpha], ...] laid over the photo (this is how teal casts,
// night blues and neon tints work without hue-rotate, which would turn skin teal). Washes scale with the same strength slider.
//
// Order of operations is fixed: grayscale -> sepia -> hue-rotate -> saturate -> contrast -> brightness.
// Doing grayscale first is what lets "sepia + hue-rotate" make a clean one-colour tint (cyanotype, rose, mint...).
// Tint maths: sepia() lands on hue ~35deg, so a tint of hue H needs hue-rotate(H - 35).

const NEUTRAL = { g: 0, s: 0, hue: 0, sat: 1, con: 1, bri: 1 };
const r3 = (n) => Math.round(n * 1000) / 1000;

/** CSS filter string for a look at strength k (0..1). '' means "no change". */
export function lookCss(look, k = 1) {
    if (!look) return '';
    const p = { ...NEUTRAL, ...look.p }, t = Math.max(0, Math.min(1, k)), out = [];
    const lerp = (v, id) => r3(id + (v - id) * t);
    const g = lerp(p.g, 0), s = lerp(p.s, 0), hue = r3(p.hue * t), sat = lerp(p.sat, 1), con = lerp(p.con, 1), bri = lerp(p.bri, 1);
    if (g) out.push(`grayscale(${g})`);
    if (s) out.push(`sepia(${s})`);
    if (hue) out.push(`hue-rotate(${hue}deg)`);
    if (sat !== 1) out.push(`saturate(${sat})`);
    if (con !== 1) out.push(`contrast(${con})`);
    if (bri !== 1) out.push(`brightness(${bri})`);
    return out.join(' ');
}

/** Colour washes of a look at strength k (0..1): [{ c, m, a }], or null when the look has none. */
export function lookWash(look, k = 1) {
    const t = Math.max(0, Math.min(1, k)), out = (look?.w ?? []).map(([c, m, a]) => ({ c, m, a: r3(a * t) })).filter(x => x.a > 0);
    return out.length ? out : null;
}

const L = (cat, id, name, p, w) => (w ? { cat, id, name, p, w } : { cat, id, name, p });

export const LOOK_CATEGORIES = [
    ['grad', 'Gradient'], ['basic', 'Basic'], ['portrait', 'Portrait'], ['life', 'Life'], ['scenery', 'Scenery'], ['food', 'Food'],
    ['pro', 'Pro'], ['movie', 'Movie'], ['retro', 'Retro'], ['night', 'Night'], ['bw', 'B&W'], ['tint', 'Colour'],
];

export const LOOKS = [
    L('pro','v2-mint','Mint glass',{con:1.12,sat:.95,bri:1.035},[['#3ba9a1','soft-light',.19]]),
    L('pro','v2-sunset','Sunset copper',{con:1.15,sat:1.13,bri:1.02},[['#ff9255','soft-light',.22]]),
    L('pro','v2-paper','Soft paper',{con:.92,sat:.74,bri:1.1},[['#f1e8d8','screen',.08]]),
    L('movie','v2-metro','Metro blue',{con:1.21,sat:.68,bri:.94},[['#2873a4','soft-light',.23]]),
    L('movie','v2-monochrome','Studio noir',{g:1,con:1.32,bri:1.02}),
    L('movie','v2-honey','Honey light',{con:1.04,s:.15,bri:1.08},[['#ffca80','soft-light',.2]]),
    L('pro','ms-coast','Coral coast',{con:1.13,sat:1.12,bri:1.035},[['#1a909b','soft-light',.24],['#ff9970','screen',.10]]),
    L('pro','ms-dusk','Velvet dusk',{con:1.19,sat:.82,bri:.96},[['#382963','screen',.2],['#efb8df','soft-light',.23]]),
    L('pro','ms-pearl','Pearl white',{con:.95,sat:.77,bri:1.09},[['#cde9f8','screen',.11]]),
    L('pro','ms-copper','Copper film',{con:1.2,s:.23,sat:1.08},[['#b95734','soft-light',.26]]),
    L('movie','ms-rain','Rain glass',{con:1.13,bri:.92,sat:.63},[['#3072ad','soft-light',.35]]),
    L('movie','ms-gold','Golden hour',{bri:1.07,s:.18,con:1.09},[['#ffac46','soft-light',.28]]),
    L('movie','ms-lime','Lime noir',{g:.72,con:1.32},[['#a3c388','multiply',.28]]),
    L('movie','ms-rose','Rose negative',{s:.11,con:1.06,sat:.98},[['#fb639d','soft-light',.25]]),
    // ---- Basic
    L('basic', 'clear', 'Clear', { con: 1.1, sat: 1.1, bri: 1.03 }),
    L('basic', 'natural', 'Natural', { con: 1.04, sat: 1.08, bri: 1.02 }),
    L('basic', 'vivid', 'Vivid', { con: 1.1, sat: 1.4 }),
    L('basic', 'bright', 'Bright', { con: 1.05, sat: 1.05, bri: 1.15 }),
    L('basic', 'soft', 'Soft', { con: 0.92, sat: 1.05, bri: 1.06 }),
    L('basic', 'crisp', 'Crisp', { con: 1.2, sat: 1.1 }),
    L('basic', 'pop', 'Pop', { con: 1.15, sat: 1.6 }),
    L('basic', 'deep', 'Deep', { con: 1.25, sat: 1.15, bri: 0.95 }),
    L('basic', 'matte', 'Matte', { con: 0.88, sat: 0.9, bri: 1.08 }),
    L('basic', 'hdr', 'HDR', { con: 1.3, sat: 1.35, bri: 1.02 }),
    L('basic', 'lift', 'Lift', { con: 0.95, bri: 1.2 }),
    L('basic', 'punch', 'Punch', { con: 1.35, sat: 1.25, bri: 0.97 }),
    L('basic', 'muted', 'Muted', { con: 1.05, sat: 0.7 }),
    L('basic', 'dim', 'Dim', { con: 1.1, bri: 0.85 }),
    // ---- Portrait
    L('portrait', 'fair', 'Fair', { s: 0.05, con: 0.95, sat: 0.95, bri: 1.12 }),
    L('portrait', 'rosy', 'Rosy', { s: 0.12, hue: -8, sat: 1.25, bri: 1.06 }),
    L('portrait', 'peach', 'Peach', { s: 0.18, hue: -4, sat: 1.2, con: 0.96, bri: 1.08 }),
    L('portrait', 'glow', 'Glow', { con: 0.9, sat: 1.1, bri: 1.12 }),
    L('portrait', 'porcelain', 'Porcelain', { con: 0.92, sat: 0.8, bri: 1.15 }),
    L('portrait', 'cream', 'Cream', { s: 0.2, con: 0.92, sat: 0.95, bri: 1.1 }),
    L('portrait', 'sweet', 'Sweet', { hue: -10, sat: 1.3, con: 0.92, bri: 1.1 }),
    L('portrait', 'milk', 'Milk', { con: 0.88, sat: 0.85, bri: 1.18 }),
    L('portrait', 'blush', 'Blush', { s: 0.1, hue: -14, sat: 1.35, bri: 1.05 }),
    L('portrait', 'tan', 'Tan', { s: 0.25, sat: 1.2, con: 1.08, bri: 0.98 }),
    L('portrait', 'warmskin', 'Warm skin', { s: 0.2, sat: 1.15, con: 1.05 }),
    L('portrait', 'coolskin', 'Cool skin', { hue: 6, sat: 0.95, bri: 1.1 }),
    L('portrait', 'studio', 'Studio', { con: 1.12, sat: 1.05, bri: 1.06 }),
    L('portrait', 'dreamskin', 'Dream', { con: 0.88, sat: 1.15, bri: 1.14, hue: -6 }),
    // ---- Life
    L('life', 'daily', 'Daily', { con: 1.05, sat: 1.1, bri: 1.03 }),
    L('life', 'city', 'City', { con: 1.2, sat: 0.9, bri: 0.98 }),
    L('life', 'cafe', 'Cafe', { s: 0.25, con: 1.05, sat: 1.1, bri: 1.02 }),
    L('life', 'street', 'Street', { con: 1.15, sat: 0.85 }),
    L('life', 'sunny', 'Sunny', { s: 0.12, con: 1.08, sat: 1.3, bri: 1.1 }),
    L('life', 'breeze', 'Breeze', { sat: 1.05, bri: 1.08 }, [['#4aa8c8', 'soft-light', 0.28]]),
    L('life', 'morning', 'Morning', { s: 0.15, hue: -5, sat: 1.15, bri: 1.1, con: 0.96 }),
    L('life', 'afternoon', 'Afternoon', { s: 0.2, sat: 1.25, con: 1.1 }),
    L('life', 'fresh', 'Fresh', { hue: 6, sat: 1.3, bri: 1.08, con: 1.04 }),
    L('life', 'gentle', 'Gentle', { con: 0.9, sat: 0.95, bri: 1.08 }),
    L('life', 'lively', 'Lively', { con: 1.12, sat: 1.45, bri: 1.04 }),
    L('life', 'journal', 'Journal', { s: 0.18, con: 0.95, sat: 0.85, bri: 1.06 }),
    L('life', 'weekend', 'Weekend', { s: 0.1, hue: -4, sat: 1.25, bri: 1.08 }),
    L('life', 'travel', 'Travel', { con: 1.15, sat: 1.3, hue: 3 }),
    // ---- Scenery
    L('scenery', 'sky', 'Sky', { hue: -10, sat: 1.35, con: 1.1 }),
    L('scenery', 'ocean', 'Ocean', { hue: 8, sat: 1.3, con: 1.1, bri: 1.02 }),
    L('scenery', 'forest', 'Forest', { hue: 14, sat: 1.25, con: 1.12, bri: 0.97 }),
    L('scenery', 'meadow', 'Meadow', { hue: 10, sat: 1.4, bri: 1.06 }),
    L('scenery', 'alpine', 'Alpine', { sat: 1.1, con: 1.15, bri: 1.05 }, [['#6fa8d6', 'soft-light', 0.3]]),
    L('scenery', 'golden', 'Golden hour', { s: 0.3, hue: -8, sat: 1.4, con: 1.05, bri: 1.05 }),
    L('scenery', 'sunset', 'Sunset', { s: 0.35, hue: -15, sat: 1.6, con: 1.1 }),
    L('scenery', 'autumn', 'Autumn', { s: 0.4, hue: -5, sat: 1.5, con: 1.08 }),
    L('scenery', 'spring', 'Spring', { hue: 10, sat: 1.3, bri: 1.08, con: 0.98 }),
    L('scenery', 'snow', 'Snow', { con: 0.95, sat: 0.9, bri: 1.15 }, [['#a8c8ff', 'soft-light', 0.3]]),
    L('scenery', 'desert', 'Desert', { s: 0.4, sat: 1.3, con: 1.1, bri: 1.02 }),
    L('scenery', 'mist', 'Mist', { con: 0.85, sat: 0.8, bri: 1.1 }),
    L('scenery', 'tropical', 'Tropical', { hue: 6, sat: 1.7, con: 1.1, bri: 1.04 }),
    L('scenery', 'dusk', 'Dusk', { s: 0.25, hue: 20, sat: 1.35, con: 1.15, bri: 0.92 }),
    // ---- Food
    L('food', 'delicious', 'Delicious', { s: 0.08, sat: 1.4, con: 1.12 }),
    L('food', 'yummy', 'Yummy', { s: 0.15, sat: 1.3, con: 1.08, bri: 1.08 }),
    L('food', 'freshfood', 'Fresh', { hue: 4, sat: 1.3, con: 1.05, bri: 1.06 }),
    L('food', 'sweetfood', 'Sweet', { hue: -6, sat: 1.25, bri: 1.1, con: 1.0 }),
    L('food', 'bbq', 'BBQ', { s: 0.3, sat: 1.4, con: 1.2 }),
    L('food', 'dessert', 'Dessert', { hue: -6, sat: 1.25, bri: 1.1, con: 0.98 }),
    L('food', 'cafefood', 'Cafe', { s: 0.3, con: 1.05, bri: 0.98, sat: 1.1 }),
    L('food', 'spicy', 'Spicy', { hue: -10, sat: 1.6, con: 1.15 }),
    L('food', 'salad', 'Salad', { hue: 12, sat: 1.35, con: 1.05, bri: 1.05 }),
    L('food', 'brunch', 'Brunch', { s: 0.1, sat: 1.2, con: 0.98, bri: 1.1 }),
    L('food', 'rustic', 'Rustic', { s: 0.35, sat: 1.1, con: 1.1, bri: 0.96 }),
    L('food', 'gourmet', 'Gourmet', { s: 0.12, sat: 1.15, con: 1.25, bri: 0.92 }),
    // ---- Pro: graded looks. Shadows are tinted with 'screen', highlights with 'multiply', blacks are lifted with 'lighten' (matte / fade),
    //      mids with 'soft-light'. Same wash engine as the other looks, so they work in preview, export and Safari, and the strength slider scales them.
    L('pro', 'tealwarm', 'Teal shadows', { sat: 1.15, con: 1.18 }, [['#06485a', 'screen', 0.4], ['#ffd2a0', 'multiply', 0.35]]),
    L('pro', 'filmicfade', 'Filmic fade', { sat: 0.92, con: 1.05 }, [['#2a2a2a', 'lighten', 0.55], ['#1b2a4a', 'screen', 0.25]]),
    L('pro', 'goldmatte', 'Golden matte', { sat: 1.1, con: 1.05 }, [['#302418', 'lighten', 0.6], ['#ffb347', 'soft-light', 0.35]]),
    L('pro', 'moodygreen', 'Moody green', { sat: 0.85, con: 1.2, bri: 0.97 }, [['#0e3b2e', 'screen', 0.35], ['#d8e8c0', 'multiply', 0.3]]),
    L('pro', 'pastel', 'Pastel dream', { sat: 1.1, con: 0.85, bri: 1.1 }, [['#e0c8ff', 'screen', 0.25], ['#ffd6e8', 'multiply', 0.25]]),
    L('pro', 'bolly', 'Bollywood warm', { sat: 1.35, con: 1.15 }, [['#ff7a2a', 'soft-light', 0.3], ['#2a0a3a', 'screen', 0.2]]),
    L('pro', 'masspunch', 'Mass punch', { sat: 1.4, con: 1.35, bri: 0.96 }, [['#ff5a1a', 'overlay', 0.18], ['#0a2a4a', 'screen', 0.15]]),
    L('pro', 'coldsteel', 'Cold steel', { sat: 0.6, con: 1.3 }, [['#1a3a5a', 'screen', 0.3], ['#c8dcff', 'multiply', 0.3]]),
    L('pro', 'sunsetsplit', 'Sunset split', { sat: 1.3, con: 1.1 }, [['#3a1060', 'screen', 0.35], ['#ffb070', 'multiply', 0.4]]),
    L('pro', 'liftedblack', 'Lifted blacks', { con: 0.9 }, [['#303030', 'lighten', 0.7]]),
    L('pro', 'neonsplit', 'Neon split', { sat: 1.5, con: 1.2 }, [['#2a0a5a', 'screen', 0.4], ['#a0f0ff', 'multiply', 0.3]]),
    L('pro', 'warmfilm', 'Warm film', { s: 0.2, sat: 1.1, con: 1.08 }, [['#2a1a10', 'lighten', 0.5], ['#ffc890', 'multiply', 0.25]]),
    L('pro', 'cleanpop', 'Clean pop', { sat: 1.25, con: 1.18, bri: 1.04 }, [['#ffffff', 'soft-light', 0.15]]),
    L('pro', 'skinglow', 'Skin glow', { sat: 1.08, con: 0.95, bri: 1.1 }, [['#ffb89a', 'soft-light', 0.3], ['#ffe8dc', 'screen', 0.12]]),
    // ---- Movie
    L('movie', 'cinematic', 'Cinematic', { sat: 0.85, con: 1.2, bri: 0.95 }, [['#1a6f80', 'soft-light', 0.3], ['#ff9a3c', 'overlay', 0.12]]),
    L('movie', 'blockbuster', 'Blockbuster', { sat: 1.3, con: 1.2 }, [['#0f6a7a', 'soft-light', 0.35], ['#ff8a2a', 'overlay', 0.18]]),
    L('movie', 'tealcast', 'Teal cast', { sat: 1.2, con: 1.15 }, [['#12808c', 'soft-light', 0.45]]),
    L('movie', 'thriller', 'Thriller', { sat: 0.7, con: 1.3, bri: 0.9 }, [['#2a5a7a', 'soft-light', 0.4]]),
    L('movie', 'scifi', 'Sci-fi', { sat: 1.3, con: 1.25, bri: 0.95 }, [['#12b0c8', 'soft-light', 0.4]]),
    L('movie', 'drama', 'Drama', { sat: 0.8, con: 1.3, bri: 0.92 }),
    L('movie', 'western', 'Western', { s: 0.5, sat: 1.2, con: 1.15, bri: 0.98 }),
    L('movie', 'epic', 'Epic', { s: 0.3, hue: -6, sat: 1.35, con: 1.25, bri: 0.95 }),
    L('movie', 'horror', 'Horror', { g: 0.4, con: 1.4, bri: 0.85 }, [['#2f6b3a', 'soft-light', 0.4]]),
    L('movie', 'romance', 'Romance', { s: 0.15, hue: -12, sat: 1.2, con: 0.95, bri: 1.08 }),
    L('movie', 'indie', 'Indie', { s: 0.12, sat: 0.9, con: 0.95, bri: 1.06 }),
    L('movie', 'fantasy', 'Fantasy', { hue: 12, sat: 1.4, con: 1.05, bri: 1.05 }),
    L('movie', 'anamorphic', 'Anamorphic', { sat: 1.1, con: 1.2, bri: 0.97 }, [['#2a7ac8', 'soft-light', 0.25]]),
    L('movie', 'bleach', 'Bleach bypass', { sat: 0.5, con: 1.5, bri: 0.98 }),
    // ---- Retro
    L('retro', 'vintage', 'Vintage', { s: 0.35, sat: 0.85, con: 0.95, bri: 1.05 }),
    L('retro', 'film', 'Film', { s: 0.15, hue: -6, sat: 0.9, con: 1.1 }),
    L('retro', 'filmwarm', 'Film warm', { s: 0.25, hue: -4, sat: 1.1, con: 1.08, bri: 1.03 }),
    L('retro', 'filmcool', 'Film cool', { sat: 0.9, con: 1.08, bri: 1.02 }, [['#3a7a8a', 'soft-light', 0.25]]),
    L('retro', 'polaroid', 'Polaroid', { s: 0.2, hue: -8, sat: 1.1, con: 0.9, bri: 1.1 }),
    L('retro', 'seventies', '70s', { s: 0.5, hue: -12, sat: 1.3, con: 1.05 }),
    L('retro', 'eighties', '80s', { sat: 1.4, con: 1.15, bri: 1.03 }, [['#a030ff', 'soft-light', 0.3], ['#00e0ff', 'overlay', 0.12]]),
    L('retro', 'vhs', 'VHS', { s: 0.1, hue: 4, sat: 1.3, con: 1.1, bri: 1.05 }),
    L('retro', 'sepia', 'Sepia', { s: 0.85 }),
    L('retro', 'antique', 'Antique', { s: 0.6, con: 0.9, bri: 0.95 }),
    L('retro', 'faded', 'Faded', { sat: 0.75, con: 0.85, bri: 1.1 }),
    L('retro', 'nostalgia', 'Nostalgia', { s: 0.3, hue: -6, sat: 1.1, con: 0.95 }),
    L('retro', 'oldphoto', 'Old photo', { g: 0.3, s: 0.6, con: 0.9 }),
    L('retro', 'crossproc', 'Cross process', { s: 0.1, hue: 20, sat: 1.5, con: 1.2 }),
    L('retro', 'lomo', 'Lomo', { sat: 1.5, con: 1.4, bri: 0.95 }),
    L('retro', 'dusty', 'Dusty', { s: 0.3, sat: 0.7, con: 0.9, bri: 1.05 }),
    // ---- Night
    L('night', 'neonnight', 'Neon night', { hue: 20, sat: 2, con: 1.2 }, [['#7a20ff', 'soft-light', 0.25]]),
    L('night', 'citynight', 'City night', { sat: 1.3, con: 1.25, bri: 0.95 }, [['#1a4a8a', 'soft-light', 0.4]]),
    L('night', 'cyber', 'Cyber', { sat: 1.8, con: 1.25, bri: 0.95 }, [['#ff2a9a', 'soft-light', 0.3], ['#00e0ff', 'overlay', 0.15]]),
    L('night', 'moonlight', 'Moonlight', { sat: 0.9, bri: 0.85 }, [['#4a6ad0', 'soft-light', 0.45]]),
    L('night', 'midnight', 'Midnight', { sat: 1.2, con: 1.2, bri: 0.8 }, [['#1a2a8a', 'soft-light', 0.5]]),
    L('night', 'club', 'Club', { sat: 1.8, con: 1.3, bri: 0.9 }, [['#c020ff', 'soft-light', 0.4], ['#00c8ff', 'overlay', 0.15]]),
    L('night', 'streetlight', 'Streetlight', { s: 0.35, sat: 1.5, con: 1.2, bri: 0.9 }),
    L('night', 'dark', 'Dark', { con: 1.3, bri: 0.8 }),
    L('night', 'bluehour', 'Blue hour', { sat: 1.3, bri: 0.9, con: 1.1 }, [['#2a5acc', 'soft-light', 0.45]]),
    L('night', 'afterglow', 'Afterglow', { s: 0.3, hue: -20, sat: 1.7, con: 1.2, bri: 0.88 }),
    L('night', 'starry', 'Starry', { sat: 1.4, con: 1.35, bri: 0.82 }, [['#2a3aa0', 'soft-light', 0.45]]),
    L('night', 'lowkey', 'Low key', { sat: 0.8, con: 1.5, bri: 0.75 }),
    // ---- Black & white
    L('bw', 'bw', 'Black & white', { g: 1, con: 1.15 }),
    L('bw', 'noir', 'Noir', { g: 1, con: 1.5, bri: 0.9 }),
    L('bw', 'silver', 'Silver', { g: 1, con: 1.05, bri: 1.08 }),
    L('bw', 'softbw', 'Soft', { g: 1, con: 0.9, bri: 1.1 }),
    L('bw', 'highcon', 'High contrast', { g: 1, con: 1.8 }),
    L('bw', 'mattebw', 'Matte', { g: 1, con: 0.85, bri: 1.1 }),
    L('bw', 'filmbw', 'Film', { g: 1, con: 1.2, bri: 1.02 }),
    L('bw', 'darkbw', 'Dark', { g: 1, con: 1.4, bri: 0.8 }),
    L('bw', 'lightbw', 'Light', { g: 1, con: 0.95, bri: 1.25 }),
    L('bw', 'coldbw', 'Cold', { g: 1, s: 0.2, hue: 170, con: 1.1 }),
    L('bw', 'warmbw', 'Warm', { g: 1, s: 0.35, con: 1.08 }),
    L('bw', 'ink', 'Ink', { g: 1, con: 2.2, bri: 0.9 }),
    L('bw', 'fadebw', 'Fade', { g: 1, con: 0.8, bri: 1.2 }),
    // ---- Colour (one-colour tints; partial strength gives a colour wash)
    L('tint', 'cyanotype', 'Cyanotype', { g: 1, s: 1, hue: 155, sat: 1.9, con: 1.1 }),
    L('tint', 'rose', 'Rose', { g: 1, s: 1, hue: 285, sat: 1.6, con: 1.05, bri: 1.05 }),
    L('tint', 'violet', 'Violet', { g: 1, s: 1, hue: 245, sat: 1.7, con: 1.1 }),
    L('tint', 'mint', 'Mint', { g: 1, s: 1, hue: 70, sat: 1.5, bri: 1.08 }),
    L('tint', 'amber', 'Amber', { g: 1, s: 1, hue: 0, sat: 1.8, con: 1.05 }),
    L('tint', 'crimson', 'Crimson', { g: 1, s: 1, hue: -35, sat: 2.2, con: 1.15, bri: 0.95 }),
    L('tint', 'oceantint', 'Ocean tint', { g: 1, s: 1, hue: 185, sat: 1.8, con: 1.05 }),
    L('tint', 'lime', 'Lime', { g: 1, s: 1, hue: 40, sat: 2, bri: 1.05 }),
    L('tint', 'candy', 'Candy', { sat: 1.3, bri: 1.08 }, [['#ff7ac8', 'soft-light', 0.35]]),
    L('tint', 'washblue', 'Blue wash', { sat: 1.1 }, [['#3a7ae0', 'soft-light', 0.5]]),
    L('tint', 'washpink', 'Pink wash', { sat: 1.1, bri: 1.05 }, [['#ff6ab0', 'soft-light', 0.5]]),
    L('tint', 'washgold', 'Gold wash', { sat: 1.1, bri: 1.03 }, [['#ffb030', 'soft-light', 0.5]]),
    L('tint', 'tealorange', 'Teal & orange', { sat: 1.25, con: 1.2 }, [['#0d7c8a', 'soft-light', 0.4], ['#ff8a2a', 'overlay', 0.2]]),
    L('tint', 'magentahaze', 'Magenta haze', { sat: 1.2, con: 1.05, bri: 1.04 }, [['#ff2fa8', 'soft-light', 0.4]]),
    L('tint', 'greenmatrix', 'Green screen', { sat: 1.1, con: 1.25, bri: 0.9 }, [['#0fd04a', 'soft-light', 0.45]]),
    L('tint', 'sunsetwash', 'Sunset wash', { sat: 1.3, con: 1.1 }, [['#ff5a2a', 'soft-light', 0.4], ['#ffb000', 'overlay', 0.15]]),
    L('tint', 'huewarm', 'Hue warm', { hue: -18, sat: 1.15 }),
    L('tint', 'huecool', 'Hue cool', { hue: 18, sat: 1.15 }),
    L('tint', 'inverse', 'Hue flip', { hue: 180, sat: 1.1 }),
];

export const ORIGINAL = { id: 'none', name: 'Original', p: {} };
export const lookById = (id) => LOOKS.find(l => l.id === id) ?? null;
export const looksIn = (cat) => LOOKS.filter(l => l.cat === cat);

/** Strength 0-100 (stored as `look.k` on the layer), default 100. */
export const DEFAULT_STRENGTH = 100;

/**
 * Put a look on the given photo layers (or on every photo when none are selected, same rule as applyGrade).
 * Stores the CSS string in layer.filter (what the renderer draws) plus layer.look = { id, k } so the sheet can show
 * which look is on and where the strength slider sits. Passing null / ORIGINAL removes both.
 */
export function applyLook(d, items, look, k = DEFAULT_STRENGTH) {
    const sel = items.filter(it => it.kind === 'image').map(it => it.i), idx = sel.length ? sel : (d.imageLayers ?? []).map((_, i) => i);
    const css = look && look.id !== 'none' ? lookCss(look, k / 100) : '';
    for (const i of idx) {
        const l = d.imageLayers[i]; if (!l) continue;
        const wash = look && look.id !== 'none' ? lookWash(look, k / 100) : null;
        if (css || wash) { if (css) l.filter = css; else delete l.filter; l.look = { id: look.id, k }; } else { delete l.filter; delete l.look; }
        if (wash) l.wash = wash; else delete l.wash;
    }
    return idx.length;
}

/** The look currently on a layer, or null when the filter string was changed by hand (so a stale `look` never lies). */
export function currentLook(layer) {
    const look = layer?.look && lookById(layer.look.id);
    const k = (layer?.look?.k ?? DEFAULT_STRENGTH) / 100;
    if (!look || lookCss(look, k) !== (layer.filter ?? '') || JSON.stringify(lookWash(look, k)) !== JSON.stringify(layer.wash ?? null)) return null;
    return { look, k: layer.look.k ?? DEFAULT_STRENGTH };
}

// Extra looks: every mood combined with every tone
const MOODS = [['soft', 'Soft', 'portrait', { con: 0.95, bri: 1.06 }], ['rich', 'Rich', 'life', { sat: 1.3, con: 1.08 }], ['deep', 'Deep', 'movie', { con: 1.22, bri: 0.92 }],
    ['airy', 'Airy', 'scenery', { bri: 1.12, con: 0.94, sat: 1.05 }], ['matte', 'Matte', 'retro', { con: 0.86, sat: 0.85, bri: 1.04 }], ['punch', 'Punch', 'pro', { sat: 1.45, con: 1.18 }]];
const TONES = [['amber', 'Amber', '#ff9f1c'], ['teal', 'Teal', '#0fb5ae'], ['rose', 'Rose', '#ff5d8f'], ['mint', 'Mint', '#7ae582'],
    ['azure', 'Azure', '#2f80ed'], ['violet', 'Violet', '#8b5cf6'], ['honey', 'Honey', '#ffd166'], ['slate', 'Slate', '#64748b']];
for (const [m, mood, cat, p] of MOODS) for (const [t, tone, c] of TONES) LOOKS.push(L(cat, `x-${m}-${t}`, `${mood} ${tone}`, p, [[c, 'soft-light', 0.45]]));

// 30 two-colour grades x 10 styles = 300 more looks.
const DUOS = `teal-orange 00707f ff9a45,golden 7a3b12 ffd77a,peach 8a4a62 ffc4a0,rose 6d2448 ffb8cc,sunset 4b1d6b ff8a3d,ocean 06365c 7fe3e0,arctic 1d3f78 d8f4ff,forest 123d2c d5e88a,emerald 00463f a8ffcf,lavender 3d3470 f0c6ff,cyber 2a007a 00f0ff,neon-pink 12106b ff4fd8,berry 4a0d5c ff6f91,lava 3d0505 ff7a2f,coffee 33201a e8cfae,sepia 3a2812 f2dcb0,midnight 050d2e 8fa8d8,aurora 0d2a66 9dffb0,marigold 5c1a3e ffb000,peacock 002a6b 2fe0b0,kumkum 5a0b12 ffc86b,plum 2e1747 ffab5e,storm 1b222e a9c4ea,mint 0e4a52 c9ffe5,candy 3b4bd8 ff9ec4,autumn 3f2a14 ff9f43,denim 14284b e8d3b0,cherry 210a2b ff5470,olive 2b2f16 e9d9a0,mono 222222 dddddd`.split(',').map(x => x.split(' '));
const FINISH = [['Natural', {}, .35], ['Soft', { con: .9, bri: 1.06 }, .3], ['Cinema', { con: 1.2, sat: .9 }, .6], ['Vivid', { sat: 1.4, con: 1.1 }, .45], ['Matte', { con: .85, bri: 1.08 }, .4], ['Film', { s: .2, sat: .85 }, .5], ['Moody', { bri: .85, con: 1.2, sat: .8 }, .65], ['Bright', { bri: 1.15 }, .25], ['Bold', { con: 1.15 }, .85], ['Duo', { g: 1, con: 1.1 }, .9]];
for (const [n, lo, hi] of DUOS) for (const [style, p, a] of FINISH) {
    const name = `${n.replace('-', ' ')} ${style}`;
    LOOKS.push(L('grad', `g-${n}-${style.toLowerCase()}`, name[0].toUpperCase() + name.slice(1), p, [[`#${lo}`, 'soft-light', a], [`#${hi}`, 'soft-light', r3(a * .8)]]));
}
