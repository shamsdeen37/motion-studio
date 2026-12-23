/** Change the video size. Positions follow the new width/height; sizes follow the short side, so switching back and forth does not shrink anything. */
export const SIZES = [['9:16', 'Reels · Shorts', 1080, 1920], ['16:9', 'YouTube', 1920, 1080], ['1:1', 'Square', 1080, 1080], ['4:5', 'Insta post', 1080, 1350], ['3:4', 'Portrait', 1080, 1440], ['4:3', 'Classic', 1440, 1080], ['2:3', 'Pinterest', 1080, 1620], ['3:2', 'Photo', 1620, 1080], ['2:1', 'Wide', 2160, 1080], ['21:9', 'Cinema', 2520, 1080]];

const times = (v, k) => (typeof v === 'number' ? v * k : Array.isArray(v) ? v.map(p => (p && typeof p.v === 'number' ? { ...p, v: p.v * k } : p)) : v);
const scaleKeys = (o, keys, k) => { if (o) for (const key of keys) if (o[key] != null) o[key] = times(o[key], k); };

export function resizeProject(d, width, height) {
    const fx = width / d.width, fy = height / d.height, k = Math.min(width, height) / Math.min(d.width, d.height);
    for (const list of ['imageLayers', 'textLayers', 'stickerLayers', 'shapeLayers', 'lineLayers']) for (const l of d[list] ?? []) {
        const fullW = list === 'shapeLayers' && l.w >= d.width * 0.98, fullH = list === 'shapeLayers' && l.h >= d.height * 0.98;
        scaleKeys(l, ['x', 'mx'], fx); scaleKeys(l, ['y', 'my'], fy);
        scaleKeys(l, ['size', 'strokeW', 'radius'], k);
        scaleKeys(l, ['w'], fullW ? fx : k); scaleKeys(l, ['h'], fullH ? fy : k);
        if (list === 'lineLayers') scaleKeys(l, ['width'], k);
        scaleKeys(l.shadow, ['blur', 'dx', 'dy'], k); scaleKeys(l.box, ['pad', 'radius'], k); scaleKeys(l.extrude, ['depth'], k);
    }
    scaleKeys(d.scene, ['x'], fx); scaleKeys(d.scene, ['y'], fy);
    d.width = width; d.height = height;
}
