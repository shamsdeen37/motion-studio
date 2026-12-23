/** Small JPEG of the preview as it looks now, or null when there is no preview or it is one flat colour. */
export function snapshot(max = 360) {
    try {
        const src = document.querySelector('.ed-viewport canvas');
        if (!src?.width) return null;
        const k = max / Math.max(src.width, src.height), c = document.createElement('canvas');
        c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
        const g = c.getContext('2d');
        g.drawImage(src, 0, 0, c.width, c.height);
        const { data } = g.getImageData(0, 0, c.width, c.height);
        for (let i = 4; i < data.length; i += 4 * 37) if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 12) return c.toDataURL('image/jpeg', 0.72);
        return null;
    } catch { return null; }
}
