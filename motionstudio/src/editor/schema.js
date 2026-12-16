import { CURVES } from '../engine/animation';
// Describes what can be edited for every layer kind. Track names match engine/animation.js exactly.
const T = (k, l, d, min, max, step) => ({ k, l, d, min, max, step });

export const KINDS = {
    image: {
        list: 'imageLayers', label: 'Image', color: '#8B5CF6',
        tracks: [T('x', 'Position X', 0, -2500, 2500, 1), T('y', 'Position Y', 0, -2500, 2500, 1), T('scale', 'Scale', 1, 0, 5, 0.01), T('rotation', 'Rotation °', 0, -360, 360, 0.5),
            T('opacity', 'Opacity', 1, 0, 1, 0.01), T('blur', 'Blur px', 0, 0, 80, 0.5), T('echo', 'Echo ghost', 0, 0, 1, 0.01),
            T('bx', 'Box X', 0, 0, 1, 0.005), T('by', 'Box Y', 0, 0, 1, 0.005), T('bw', 'Box width', 1, 0, 1, 0.005), T('bh', 'Box height', 1, 0, 1, 0.005)],
    },
    text: {
        list: 'textLayers', label: 'Text', color: '#EC4899',
        tracks: [T('mx', 'Offset X', 0, -2500, 2500, 1), T('my', 'Offset Y', 0, -2500, 2500, 1), T('scale', 'Scale', 1, 0, 5, 0.01), T('rot', 'Rotation °', 0, -360, 360, 0.5), T('opacity', 'Opacity', 1, 0, 1, 0.01)],
    },
    line: {
        list: 'lineLayers', label: 'Line', color: '#22d3ee',
        tracks: [T('head', 'Draw head', 1, 0, 1, 0.01), T('tail', 'Draw tail', 0, 0, 1, 0.01), T('opacity', 'Opacity', 1, 0, 1, 0.01)],
    },
    sticker: {
        list: 'stickerLayers', label: 'Sticker', color: '#f59e0b',
        tracks: [T('mx', 'Offset X', 0, -2500, 2500, 1), T('my', 'Offset Y', 0, -2500, 2500, 1), T('scale', 'Scale', 1, 0, 5, 0.01), T('rotation', 'Rotation °', 0, -360, 360, 0.5),
            T('opacity', 'Opacity', 1, 0, 1, 0.01), T('arrow', 'Arrow slide', 1, 0, 1, 0.01), T('heart', 'Heart size', 1, 0, 2, 0.01)],
    },
    shape: {
        list: 'shapeLayers', label: 'Shape', color: '#10b981',
        tracks: [T('mx', 'Offset X', 0, -2500, 2500, 1), T('my', 'Offset Y', 0, -2500, 2500, 1), T('scale', 'Scale', 1, 0, 8, 0.01), T('sx', 'Stretch X (wipe)', 1, 0, 8, 0.01), T('sy', 'Stretch Y (wipe)', 1, 0, 8, 0.01),
            T('rot', 'Rotation °', 0, -360, 360, 0.5), T('opacity', 'Opacity', 1, 0, 1, 0.01)],
    },
    sound: { list: 'audioClips', label: 'Sound', color: '#38bdf8', tracks: [] },
    effect: { list: 'effects', label: 'Effect', color: '#ef4444', tracks: [] },
};

// global camera tracks use absolute video time (not layer-relative)
export const SCENE_TRACKS = [T('z', 'Zoom', 1, 0.2, 5, 0.01), T('x', 'Move X (+ right / − left)', 0, -2500, 2500, 1), T('y', 'Move Y (+ down / − up)', 0, -2500, 2500, 1), T('r', 'Rotate °', 0, -360, 360, 0.5)];

const F = (p, l, t, extra = {}) => ({ p, l, t, ...extra });
export const FONTS = ['', '"Pirata One"', '"Lily Script One"', 'Impact', '"Arial Black"', 'Georgia', '"Courier New"', '"Brush Script MT"', '"Bebas Neue"', '"Anton"', '"Oswald"', '"Bangers"', '"Permanent Marker"', '"Pacifico"', '"Lobster"', '"Dancing Script"', '"Playfair Display"', '"Montserrat"', '"Poppins"', '"Righteous"', '"Fredoka"', '"Russo One"', '"Caveat"', '"Noto Sans Tamil"', '"Baloo Thambi 2"', '"Mukta Malar"', '"Catamaran"'];

export const FIELDS = {
    text: [F('text', 'Text', 'str'), F('font', 'Font', 'font'), F('size', 'Size', 'num', { min: 10, max: 700, step: 1 }), F('weight', 'Weight', 'num', { min: 100, max: 900, step: 100 }),
        F('fill', 'Fill colour', 'fill'), F('stroke', 'Outline colour', 'color'), F('strokeW', 'Outline width', 'num', { min: 0, max: 60, step: 0.5 }),
        F('x', 'Position X', 'num', { min: -500, max: 3000, step: 1 }), F('y', 'Position Y', 'num', { min: -500, max: 3000, step: 1 }),
        F('rotation', 'Base rotation °', 'num', { min: -180, max: 180, step: 0.5 }), F('skew', 'Skew', 'num', { min: -1, max: 1, step: 0.01 }),
        F('reveal', 'Reveal', 'select', { options: ['', 'chars', 'fade'] }), F('shake', 'Shake', 'bool'), F('behind', 'Behind people', 'bool'),
        F('extrude.color', '3D colour', 'color'), F('extrude.depth', '3D depth', 'num', { min: 0, max: 60, step: 1 }),
        F('box.color', 'Box colour', 'color'), F('box.pad', 'Box padding', 'num', { min: 0, max: 80, step: 1 }), F('box.radius', 'Box roundness', 'num', { min: 0, max: 80, step: 1 }), F('box.alpha', 'Box opacity', 'num', { min: 0, max: 1, step: 0.05 }),
        F('shadow.color', 'Shadow colour', 'color'), F('shadow.blur', 'Shadow blur', 'num', { min: 0, max: 60, step: 1 }), F('shadow.dx', 'Shadow X', 'num', { min: -60, max: 60, step: 1 }), F('shadow.dy', 'Shadow Y', 'num', { min: -60, max: 60, step: 1 })],
    image: [F('slot', 'Photo slot', 'slot'), F('fit', 'Fit', 'select', { options: ['cover', 'contain', 'height'] }), F('anchor', 'Anchor', 'select', { options: ['', 'bottom'] }),
        F('glow', 'Glow size', 'num', { min: 0, max: 100, step: 1 }), F('glowColor', 'Glow colour', 'color'), F('filter', 'CSS filter', 'str'), F('scene', 'Follows camera', 'bool'), F('noclip', 'No box clip', 'bool')],
    line: [F('color', 'Colour', 'color'), F('width', 'Width', 'num', { min: 1, max: 40, step: 0.5 }),
        ...[0, 1, 2].flatMap(i => [F(`path.${i}.0`, `Point ${i + 1} X`, 'num', { min: -0.5, max: 1.5, step: 0.01 }), F(`path.${i}.1`, `Point ${i + 1} Y`, 'num', { min: -0.5, max: 1.5, step: 0.01 })])],
    shape: [F('shape', 'Shape', 'select', { options: ['rect', 'circle', 'triangle', 'diamond', 'star'] }), F('x', 'Anchor X', 'num', { min: -500, max: 3000, step: 1 }), F('y', 'Anchor Y', 'num', { min: -500, max: 3000, step: 1 }),
        F('w', 'Width', 'num', { min: 2, max: 4000, step: 1 }), F('h', 'Height', 'num', { min: 2, max: 4000, step: 1 }), F('radius', 'Corner radius', 'num', { min: 0, max: 1000, step: 1 }),
        F('anchor', 'Grows from', 'select', { options: ['center', 'left', 'right', 'top', 'bottom'] }), F('fill', 'Fill', 'fill'), F('fillDir', 'Gradient direction', 'select', { options: ['down', 'right'] }),
        F('stroke', 'Outline colour', 'color'), F('strokeW', 'Outline width', 'num', { min: 0, max: 80, step: 0.5 }), F('rotation', 'Base rotation °', 'num', { min: -180, max: 180, step: 0.5 }), F('behind', 'Behind photos', 'bool'),
        F('shadow.color', 'Shadow colour', 'color'), F('shadow.blur', 'Shadow blur', 'num', { min: 0, max: 80, step: 1 }), F('shadow.dx', 'Shadow X', 'num', { min: -80, max: 80, step: 1 }), F('shadow.dy', 'Shadow Y', 'num', { min: -80, max: 80, step: 1 })],
    sticker: [F('x', 'Position X', 'num', { min: -500, max: 3000, step: 1 }), F('y', 'Position Y', 'num', { min: -500, max: 3000, step: 1 }), F('size', 'Size', 'num', { min: 20, max: 800, step: 1 }), F('angle', 'Base angle °', 'num', { min: -180, max: 180, step: 0.5 })],
};

export const FX_TYPES = ['flash', 'shake', 'rgb-split', 'glitch', 'whip', 'collapse', 'fade', 'textwall', 'vslice', 'spotlight', 'zoom', 'blur', 'pixelate', 'scanlines', 'letterbox', 'tint',
    'spin', 'swing', 'bounce', 'heartbeat', 'drift', 'flip', 'mirror', 'wave', 'zoomblur', 'motionblur', 'vhs', 'chroma', 'filter', 'glow', 'leak', 'strobe', 'flicker', 'hslice', 'iris', 'curtain', 'sparkle', 'confetti', 'filmgrain', 'vignette']; // effects pack: see engine/effects.js
export const BLENDS = ['', 'screen', 'lighter', 'overlay', 'multiply', 'soft-light', 'hard-light', 'color-dodge', 'difference', 'color', 'hue', 'saturation', 'luminosity', 'exclusion', 'lighten', 'darken'];
const FXB = [F('start', 'Start (s)', 'num', { min: 0, max: 600, step: 0.05 }), F('duration', 'Duration (s)', 'num', { min: 0.02, max: 30, step: 0.05 })];
// Intensity goes up to 10 (high levels); `curve` shapes how the strength rises and falls over the effect's life.
const FXC = [...FXB, F('intensity', 'Intensity / level', 'num', { min: 0, max: 10, step: 0.05 }), F('curve', 'Strength curve', 'select', { options: CURVES })];
export const FX_FIELDS = {
    flash: [...FXC, F('color', 'Colour', 'color'), F('blend', 'Blend mode', 'select', { options: BLENDS })],
    shake: [...FXC, F('amount', 'Max shake px', 'num', { min: 0, max: 200, step: 1 }), F('rotate', 'Tilt °', 'num', { min: 0, max: 20, step: 0.1 })],
    'rgb-split': [...FXC, F('amount', 'Split px', 'num', { min: 0, max: 120, step: 1 }), F('angle', 'Split angle °', 'num', { min: -180, max: 180, step: 1 })],
    glitch: [...FXC, F('slices', 'Slices', 'num', { min: 1, max: 40, step: 1 }), F('shift', 'Max shift px', 'num', { min: 0, max: 400, step: 1 }), F('maxHeight', 'Slice height px', 'num', { min: 10, max: 400, step: 5 })],
    collapse: [...FXB, F('direction', 'Direction', 'select', { options: ['v', 'h'] })],
    fade: [...FXB, F('color', 'Colour', 'color'), F('mode', 'Mode', 'select', { options: ['out', 'in'] })],
    whip: [...FXC, F('angle', 'Angle °', 'num', { min: -30, max: 30, step: 0.5 }), F('dy', 'Drop px', 'num', { min: -300, max: 300, step: 1 })],
    vslice: [...FXC, F('count', 'Slices', 'num', { min: 2, max: 40, step: 1 }), F('amount', 'Travel (× height)', 'num', { min: 0, max: 1, step: 0.01 }), F('color', 'Gap colour', 'color')],
    spotlight: [...FXB, F('intensity', 'Darkness', 'num', { min: 0, max: 1, step: 0.05 }), F('x', 'Center X (0–1)', 'num', { min: 0, max: 1, step: 0.01 }), F('y', 'Center Y (0–1)', 'num', { min: 0, max: 1, step: 0.01 }), F('radius', 'Radius', 'num', { min: 0.05, max: 1.5, step: 0.01 }), F('softness', 'Edge softness', 'num', { min: 0.7, max: 4, step: 0.05 }), F('color', 'Colour', 'color')],
    zoom: [...FXC, F('amount', 'Zoom (+in / −out)', 'num', { min: -0.9, max: 3, step: 0.01 })],
    blur: [...FXC, F('amount', 'Blur px', 'num', { min: 0, max: 80, step: 0.5 })],
    pixelate: [...FXC, F('size', 'Block size px', 'num', { min: 2, max: 200, step: 1 })],
    scanlines: [...FXC, F('gap', 'Line gap px', 'num', { min: 2, max: 20, step: 1 }), F('alpha', 'Line strength', 'num', { min: 0, max: 1, step: 0.05 }), F('color', 'Colour', 'color')],
    letterbox: [...FXC, F('bar', 'Bar height (× frame)', 'num', { min: 0.02, max: 0.45, step: 0.01 }), F('color', 'Colour', 'color')],
    tint: [...FXC, F('color', 'Colour', 'color'), F('blend', 'Blend mode', 'select', { options: BLENDS })],
    // ---- effects pack. Sizes here are fractions of the frame (0.03 = 3% of the width).
    spin: [...FXB, F('turns', 'Turns', 'num', { min: 0.25, max: 6, step: 0.25 }), F('direction', 'Direction', 'select', { options: ['cw', 'ccw'] })],
    swing: [...FXC, F('angle', 'Tilt °', 'num', { min: 0, max: 30, step: 0.5 }), F('cycles', 'Swings', 'num', { min: 0.5, max: 10, step: 0.5 })],
    bounce: [...FXC, F('amount', 'Height (× frame)', 'num', { min: 0, max: 0.3, step: 0.005 }), F('cycles', 'Bounces', 'num', { min: 1, max: 10, step: 1 })],
    heartbeat: [...FXB, F('intensity', 'Strength', 'num', { min: 0, max: 3, step: 0.05 }), F('amount', 'Pump (× zoom)', 'num', { min: 0, max: 0.6, step: 0.01 })],
    drift: [...FXB, F('intensity', 'Strength', 'num', { min: 0, max: 3, step: 0.05 }), F('amount', 'Zoom', 'num', { min: -0.5, max: 1, step: 0.01 }), F('pan', 'Pan (× width)', 'num', { min: -0.3, max: 0.3, step: 0.01 })],
    flip: [...FXB, F('direction', 'Direction', 'select', { options: ['h', 'v'] })],
    mirror: [...FXC, F('mode', 'Mode', 'select', { options: ['h', 'x', 'v', 'quad'] })],
    wave: [...FXC, F('amount', 'Size (× width)', 'num', { min: 0, max: 0.2, step: 0.005 }), F('length', 'Wave length (× height)', 'num', { min: 0.03, max: 1, step: 0.01 }), F('speed', 'Speed', 'num', { min: 0, max: 10, step: 0.25 })],
    zoomblur: [...FXC, F('amount', 'Length', 'num', { min: 0, max: 0.6, step: 0.01 }), F('x', 'Centre X (0–1)', 'num', { min: 0, max: 1, step: 0.01 }), F('y', 'Centre Y (0–1)', 'num', { min: 0, max: 1, step: 0.01 })],
    motionblur: [...FXC, F('amount', 'Length (× width)', 'num', { min: 0, max: 0.3, step: 0.005 }), F('angle', 'Angle °', 'num', { min: -180, max: 180, step: 1 })],
    vhs: [...FXC],
    chroma: [...FXC, F('amount', 'Split (× width)', 'num', { min: 0, max: 0.08, step: 0.001 }), F('angle', 'Angle °', 'num', { min: -180, max: 180, step: 1 })],
    filter: [...FXC, F('mode', 'Look', 'select', { options: ['grayscale', 'sepia', 'invert', 'hue', 'vivid', 'dark', 'duotone'] }), F('color', 'Colour (dark look)', 'color')],
    glow: [...FXC, F('amount', 'Softness (× width)', 'num', { min: 0, max: 0.15, step: 0.005 }), F('alpha', 'Glow strength', 'num', { min: 0, max: 1, step: 0.05 }), F('blend', 'Blend mode', 'select', { options: BLENDS })],
    leak: [...FXC, F('alpha', 'Strength', 'num', { min: 0, max: 1, step: 0.05 }), F('radius', 'Size (× height)', 'num', { min: 0.2, max: 1.5, step: 0.05 })],
    strobe: [...FXC, F('rate', 'Frames per flash', 'num', { min: 1, max: 15, step: 1 }), F('alpha', 'Strength', 'num', { min: 0, max: 1, step: 0.05 }), F('color', 'Colour', 'color')],
    flicker: [...FXC, F('alpha', 'Strength', 'num', { min: 0, max: 1, step: 0.05 }), F('color', 'Colour', 'color')],
    hslice: [...FXC, F('count', 'Rows', 'num', { min: 2, max: 40, step: 1 }), F('amount', 'Travel (× width)', 'num', { min: 0, max: 1, step: 0.01 })],
    iris: [...FXB, F('mode', 'Mode', 'select', { options: ['out', 'in'] }), F('x', 'Centre X (0–1)', 'num', { min: 0, max: 1, step: 0.01 }), F('y', 'Centre Y (0–1)', 'num', { min: 0, max: 1, step: 0.01 }), F('color', 'Colour', 'color')],
    curtain: [...FXC, F('cover', 'Closes to (0–1)', 'num', { min: 0.1, max: 1, step: 0.05 }), F('color', 'Colour', 'color')],
    sparkle: [...FXC, F('count', 'Stars', 'num', { min: 1, max: 120, step: 1 }), F('size', 'Size (× width)', 'num', { min: 0.005, max: 0.12, step: 0.005 }), F('speed', 'Speed', 'num', { min: 0.25, max: 8, step: 0.25 }), F('color', 'Colour', 'color'), F('seed', 'Pattern', 'num', { min: 0, max: 1000, step: 1 })],
    confetti: [...FXB, F('count', 'Pieces', 'num', { min: 1, max: 200, step: 1 })],
    filmgrain: [...FXC],
    vignette: [...FXC, F('alpha', 'Darkness', 'num', { min: 0, max: 1, step: 0.05 }), F('inner', 'Clear centre', 'num', { min: 0, max: 1, step: 0.05 }), F('color', 'Colour', 'color')],
    textwall: [...FXB, F('text', 'Text', 'str'), F('font', 'Font', 'font'), F('size', 'Size', 'num', { min: 80, max: 1200, step: 10 }), F('color', 'Colour', 'color'), F('angle', 'Angle °', 'num', { min: -45, max: 45, step: 1 }), F('blur', 'Blur', 'num', { min: 0, max: 30, step: 1 }), F('travel', 'Travel', 'num', { min: 0, max: 3, step: 0.05 }), F('alpha', 'Opacity', 'num', { min: 0, max: 1, step: 0.05 })],
};

export const GRADES = [['None', ''], ['Warm', 'contrast(1.05) saturate(1.1) sepia(0.15)'], ['Cool', 'contrast(1.05) saturate(1.05) hue-rotate(-12deg)'], ['Vivid', 'contrast(1.1) saturate(1.4)'], ['Black & white', 'grayscale(1) contrast(1.15)'], ['Faded', 'contrast(0.9) saturate(0.8) brightness(1.08)']];
export const DEFAULT_NESTED = { extrude: { color: '#000000', depth: 0, dx: -1, dy: 1 }, shadow: { color: '#000000', blur: 0, dx: 0, dy: 0 }, box: { color: '#000000', pad: 20, radius: 16, alpha: 1 } };
