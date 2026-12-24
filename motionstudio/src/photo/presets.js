// Looks and gradients are generated from short tables: 20 styles x 6 variants, 24 colour pairs x 5 blends.
// Order: brightness, contrast, saturation, warmth, tint, fade, vignette
const KEYS = ['brightness', 'contrast', 'saturation', 'warmth', 'tint', 'fade', 'vignette'];
const STYLES = {
    Natural: [2, 8, 8], Vivid: [0, 18, 40], Cinema: [-4, 22, -8, 8, -6, 0, 30], Golden: [6, 8, 12, 28], Arctic: [4, 10, -5, -30],
    Film: [3, -8, -15, 10, 0, 25, 18], Retro: [5, -12, -25, 22, 8, 30, 22], Moody: [-14, 24, -20, -6, 0, 8, 40], Airy: [18, -14, -5, 4, 3, 12],
    Portrait: [8, 4, 4, 10, 6], Food: [6, 16, 28, 14], Nature: [2, 14, 30, 0, -14], Urban: [-4, 26, -30, -12, -4, 0, 20], Sunset: [0, 12, 24, 34, 18, 0, 20],
    Neon: [-6, 28, 45, -14, 22, 0, 25], Wedding: [14, -6, -8, 12, 4, 10], Festival: [6, 16, 36, 18, 8], Mono: [0, 12, -100], Noir: [-10, 40, -100, 0, 0, 0, 45], Sepia: [6, 4, -100, 45, 0, 14, 20],
};
const VARIANTS = { Original: {}, Soft: { contrast: -12, fade: 14 }, Punch: { contrast: 18, saturation: 12 }, Warm: { warmth: 18 }, Cool: { warmth: -18 }, Matte: { fade: 32, contrast: -4 } };

export const LOOK_STYLES = Object.keys(STYLES);
export const LOOK_VARIANTS = Object.keys(VARIANTS);
/** id is "Style/Variant" */
export function lookValues(id) {
    const [style, variant] = String(id).split('/');
    const base = STYLES[style];
    if (!base) return {};
    return Object.fromEntries(KEYS.map((k, i) => [k, (base[i] ?? 0) + (VARIANTS[variant]?.[k] ?? 0)]));
}

const PAIRS = `Sunrise ff9a56 ff4f81|Ocean 2193b0 6dd5ed|Teal and orange 007c91 ff8a3d|Violet dusk 654ea3 eaafc8|Peach ffd3a5 fd6585|Forest 134e5e 71b280
Berry 8e2de2 ff0080|Gold f7971e ffd200|Ice 83a4d4 b6fbff|Lava 870000 ff512f|Mint 0ba360 3cba92|Rose ee9ca7 ffdde1
Midnight 0f2027 2c5364|Candy fc5c7d 6a82fb|Aurora 00c9ff 92fe9d|Coffee 3e2723 d7ccc8|Cyber f000ff 00f0ff|Marigold ff9933 c2185b
Peacock 004e92 00b09b|Kumkum b31217 ffb347|Lavender 8e9eab d6aee8|Storm 373b44 4286f4|Lime 56ab2f f8ff00|Plum 41295a f09819`
    .split(/[|\n]/).map(p => { const w = p.trim().split(' '); const b = w.pop(), a = w.pop(); return [w.join(' '), `#${a}`, `#${b}`]; });
export const BLENDS = ['soft-light', 'overlay', 'screen', 'multiply', 'color'];
export const GRADIENTS = PAIRS;
