// 30 palettes x 10 styles = 300 colour templates. A palette tints shadows and highlights separately.
const PALETTES = Object.fromEntries(`Teal orange,00707f,ff9a45;Golden hour,7a3b12,ffd77a;Peach,8a4a62,ffc4a0;Rose,6d2448,ffb8cc;Sunset,4b1d6b,ff8a3d;Ocean,06365c,7fe3e0;Arctic,1d3f78,d8f4ff;Forest,123d2c,d5e88a;Emerald,00463f,a8ffcf;Lavender,3d3470,f0c6ff
Cyber,2a007a,00f0ff;Neon pink,12106b,ff4fd8;Berry,4a0d5c,ff6f91;Lava,3d0505,ff7a2f;Coffee,33201a,e8cfae;Sepia,3a2812,f2dcb0;Midnight,050d2e,8fa8d8;Aurora,0d2a66,9dffb0;Marigold,5c1a3e,ffb000;Peacock,002a6b,2fe0b0
Kumkum,5a0b12,ffc86b;Plum,2e1747,ffab5e;Storm,1b222e,a9c4ea;Mint,0e4a52,c9ffe5;Candy,3b4bd8,ff9ec4;Autumn,3f2a14,ff9f43;Denim,14284b,e8d3b0;Cherry,210a2b,ff5470;Olive,2b2f16,e9d9a0;Mono,222222,dddddd`
    .split(/[;\n]/).map(x => { const [n, a, b] = x.split(','); return [n, [a, b].map(h => h.match(/../g).map(v => parseInt(v, 16)))]; }));
// tint, contrast, saturation, fade
const STYLES = { Natural: [35, 6, 8, 0], Soft: [30, -10, 0, 18], Cinema: [65, 20, -10, 0], Vivid: [50, 14, 32, 0], Matte: [45, -6, -10, 35], Film: [50, 8, -22, 22], Moody: [70, 26, -28, 0], Bright: [35, -4, 12, 8], Bold: [95, 18, 0, 0], Duotone: [100, 12, -100, 0] };
export const GRADE_STYLES = Object.keys(STYLES);
export const gradeIds = (style) => Object.keys(PALETTES).map(p => `${p}|${style}`);

export function applyGrade(d, grade) {
    const [p, st] = String(grade?.id).split('|'), pair = PALETTES[p], style = STYLES[st];
    if (!pair || !style) return;
    const [tint, con, sat, fade] = style, amt = (grade.strength ?? 100) / 100, [lo, hi] = pair;
    const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b, duo = st === 'Duotone';
    const map = Array.from({ length: 256 }, (_, v) => { const t = v / 255, c = lo.map((x, j) => x + (hi[j] - x) * t); return duo ? c : c.map(x => x - lum(...c)); });
    for (let i = 0; i < d.length; i += 4) {
        const l = lum(d[i], d[i + 1], d[i + 2]), m = map[Math.round(l)];
        for (let j = 0; j < 3; j++) {
            let v = duo ? m[j] : l + (d[i + j] - l) * (1 + sat / 100) + m[j] * (tint / 100) * 0.7;
            v = (v - 128) * (1 + con / 100) + 128;
            v = v * (1 - fade / 300) + fade * 0.6;
            d[i + j] = d[i + j] + (v - d[i + j]) * amt; // the pixel array clamps to 0..255
        }
    }
}

/** Picks a starting template from the photo's brightness and colours (a rule of thumb, not AI). */
export function bestGrade(d) {
    let r = 0, g = 0, b = 0, skin = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; if (d[i] > 95 && d[i] > d[i + 1] && d[i + 1] > d[i + 2] && d[i] - d[i + 2] > 25) skin++; }
    if ((r + g + b) / (3 * n) < 85) return 'Golden hour|Bright';
    if (skin / n > 0.2) return 'Peach|Natural';
    if (g > r && g > b) return 'Forest|Vivid';
    if (b > r * 1.08) return 'Ocean|Vivid';
    return 'Teal orange|Cinema';
}
