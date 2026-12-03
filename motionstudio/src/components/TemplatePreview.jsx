import { useEffect, useRef } from 'react';
import { getTemplateBody } from '../templates/catalog';
import { renderFrame } from '../engine/renderer';
import { demoSources } from '../demo/demoImages';

const PW = 300; // default canvas width in px (cards are ~210-260 px wide; sharp on retina, cheap to draw)

/** Small looping preview of a template with demo photos. Mounted only while a card is hovered; stops and frees everything on unmount. */
export default function TemplatePreview({ id, onReady, width = PW, maxLoop = 12 }) {
    const cv = useRef(null);
    useEffect(() => {
        let on = true, raf = 0;
        getTemplateBody(id).then(async (tpl) => {
            if (!on) return;
            const fonts = [...(tpl.fonts ?? []), ...new Set((tpl.textLayers ?? []).map(l => l.font && `400 100px ${l.font}`).filter(Boolean))];
            await Promise.all(fonts.map(f => document.fonts.load(f))).catch(() => { });
            if (!on) return;
            const c = cv.current, W = tpl.width, H = tpl.height;
            c.width = width; c.height = Math.round(width * (H / W));
            const ctx = c.getContext('2d'), src = demoSources(tpl.requiredImages, tpl.cutouts ?? 0);
            const loop = Math.min(tpl.duration, maxLoop); // card previews are a short teaser
            let t0 = 0; onReady?.();
            const tick = (now) => {
                t0 ||= now;
                const t = Math.min(((now - t0) / 1000) % loop, tpl.duration - 1 / tpl.fps);
                ctx.save(); ctx.scale(c.width / W, c.height / H);
                renderFrame(ctx, tpl, src, t);
                ctx.restore();
                raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
        }).catch(() => { /* preview is optional: keep showing the thumbnail */ });
        return () => { on = false; cancelAnimationFrame(raf); };
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
    return <canvas ref={cv} className="thumb-live" width={width} height={width}/>;
}
