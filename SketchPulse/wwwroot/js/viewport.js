export function createViewport(canvas, onChange) {
    const state = { panX: 0, panY: 0, zoom: 1 };

    const toWorld = (sx, sy) => ({
        x: (sx - state.panX) / state.zoom,
        y: (sy - state.panY) / state.zoom
    });

    const apply = ctx => {
        const dpr = devicePixelRatio || 1;
        ctx.setTransform(
            state.zoom * dpr,
            0,
            0,
            state.zoom * dpr,
            state.panX * dpr,
            state.panY * dpr
        );
    };

    const zoomAt = (sx, sy, factor) => {
        const next = Math.min(4, Math.max(0.25, state.zoom * factor));
        const w = toWorld(sx, sy);
        state.zoom = next;
        state.panX = sx - w.x * next;
        state.panY = sy - w.y * next;
        onChange?.(state);
    };

    const panBy = (dx, dy) => {
        state.panX += dx;
        state.panY += dy;
        onChange?.(state);
    };

    const resize = () => {
        const dpr = devicePixelRatio || 1;
        const r = canvas.getBoundingClientRect();
        canvas.width = Math.max(1, Math.round(r.width * dpr));
        canvas.height = Math.max(1, Math.round(r.height * dpr));
        onChange?.(state);
    };

    return { state, toWorld, apply, zoomAt, panBy, resize };
}