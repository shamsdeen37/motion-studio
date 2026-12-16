// Sound effects for a clip. Used by both preview and export.
export const FX = [['bass', 'Bass boost'], ['clear', 'Clear voice'], ['phone', 'Telephone'], ['muffled', 'Muffled'], ['echo', 'Echo'], ['reverb', 'Hall'],
    ['chipmunk', 'Chipmunk'], ['helium', 'Helium'], ['deep', 'Deep'], ['giant', 'Giant'], ['robot', 'Robot'], ['alien', 'Alien'], ['megaphone', 'Megaphone'], ['underwater', 'Underwater']];
/** Voices that shift pitch (clip length stays the same). */
export const PITCH = { chipmunk: 1.5, helium: 1.9, deep: 0.75, giant: 0.6 };

/** Connects input -> effect -> destination and returns the last node. */
export function applyFx(ctx, input, fx) {
    const out = ctx.createGain();
    out.connect(ctx.destination);
    const filter = (type, freq, gain = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.gain.value = gain; return f; };
    const chain = (...n) => n.reduce((a, b) => (a.connect(b), b), input).connect(out);
    if (fx === 'bass') chain(filter('lowshelf', 180, 10));
    else if (fx === 'clear') chain(filter('highpass', 90), filter('highshelf', 3500, 6));
    else if (fx === 'phone') chain(filter('highpass', 500), filter('lowpass', 2800));
    else if (fx === 'muffled') chain(filter('lowpass', 700));
    else if (fx === 'echo' || fx === 'reverb') {
        input.connect(out);
        for (const [time, feedback] of fx === 'echo' ? [[0.28, 0.4]] : [[0.031, 0.7], [0.047, 0.65], [0.071, 0.6]]) {
            const d = ctx.createDelay(1), g = ctx.createGain(), wet = ctx.createGain();
            d.delayTime.value = time; g.gain.value = feedback; wet.gain.value = fx === 'echo' ? 0.5 : 0.25;
            input.connect(d); d.connect(g); g.connect(d); d.connect(wet); wet.connect(out);
        }
    } else if (fx === 'robot' || fx === 'alien') { // ring modulation
        const ring = ctx.createGain(), osc = ctx.createOscillator();
        ring.gain.value = 0; osc.frequency.value = fx === 'robot' ? 50 : 320; osc.connect(ring.gain); osc.start();
        input.connect(ring); ring.connect(out); out.oscs = [osc];
    } else if (fx === 'megaphone') {
        const drive = ctx.createWaveShaper();
        drive.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 8) * 0.6);
        chain(filter('highpass', 600), drive, filter('lowpass', 3500));
    } else if (fx === 'underwater') {
        const low = filter('lowpass', 500), osc = ctx.createOscillator(), depth = ctx.createGain();
        osc.frequency.value = 2.5; depth.gain.value = 250; osc.connect(depth); depth.connect(low.frequency); osc.start();
        chain(low); out.oscs = [osc];
    } else input.connect(out);
    return out;
}
