// Video clips are photo-track layers with { vid, vidDur, offset, volume }, so trims, transitions and filters work on them.
/** Position inside the video file at timeline time t (holds the first / last frame outside the file). */
export const sourceTime = (l, t) => Math.min(Math.max(0, (l.vidDur ?? 0) - 0.05), Math.max(0, (l.offset ?? 0) + t - l.start));

/** New video layer at time `at`. The video is made longer when the clip needs the room. Returns its index. */
export function addVideoLayer(d, { src, duration, name }, at, id) {
    const start = +Math.max(0, at).toFixed(3), end = +(start + duration).toFixed(3);
    d.imageLayers.push({ id, vid: src, vidDur: +duration.toFixed(3), name, slot: 0, offset: 0, volume: 1, fit: 'cover', start, end });
    d.duration = Math.max(d.duration, end);
    return d.imageLayers.length - 1;
}
