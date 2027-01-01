import { fetchBoard, saveThumb } from "./api.js";
import { createViewport } from "./viewport.js";
import { createUndoManager } from "./undoManager.js";
import { createHub } from "./hub.js";

const params = new URLSearchParams(location.search);
const boardId = params.get("id") || "";
const userId = sessionStorage.userId || (sessionStorage.userId = crypto.randomUUID());
const nickname = (sessionStorage.nick || "Guest").trim();

const canvas = document.getElementById("boardCanvas");
const ctx = canvas.getContext("2d");
const titleEl = document.getElementById("boardTitle");
const zoomLabel = document.getElementById("zoomLabel");
const pageStrip = document.getElementById("pageStrip");
const presenceBar = document.getElementById("presenceBar");
const historyList = document.getElementById("historyList");

let board = { title: "Board", pages: [{ id: "p1", index: 0, elements: [] }], history: [] };
let pageId = "p1";
let tool = "pen";
let color = "#111827";
let activeEl = null;
let dragMode = null;
let lastWorld = null;
let panning = false;
let lastScreen = null;
let liveStrokes = new Map();
let thumbTimer = null;

const activePage = () => board.pages.find(p => p.id === pageId) || board.pages[0];
const findEl = id => activePage()?.elements.find(e => e.id === id) || null;
const undoMgr = createUndoManager(userId, findEl);

const vp = createViewport(canvas, s => {
    zoomLabel.textContent = `${Math.round(s.zoom * 100)}%`;
    render();
});

const hub = createHub({
    onJoined: data => {
        board = { ...board, ...data };
        titleEl.textContent = board.title || "Untitled";
        pageId = board.pages[0]?.id || "p1";
        renderPages();
        renderHistory(board.history || []);
        vp.resize();
    },
    onPresence: users => {
        presenceBar.innerHTML = users.map(u => `<span class="badge text-bg-dark">${esc(u.nickname)}</span>`).join("");
    },
    onStrokeChunk: c => {
        if (c.pageId !== pageId || c.actorId === userId) return;
        liveStrokes.set(c.strokeId, c);
        render();
    },
    onElementUpserted: el => {
        const p = board.pages.find(x => x.id === el.pageId);
        if (!p) return;
        liveStrokes.delete(el.id);
        const i = p.elements.findIndex(x => x.id === el.id);
        if (i >= 0) p.elements[i] = el; else p.elements.push(el);
        if (el.pageId === pageId) render();
        scheduleThumb();
    },
    onElementDeleted: ({ pageId: pid, elementId }) => {
        const p = board.pages.find(x => x.id === pid);
        if (!p) return;
        p.elements = p.elements.filter(e => e.id !== elementId);
        if (pid === pageId) render();
        scheduleThumb();
    },
    onHistory: item => {
        board.history = [item, ...(board.history || [])].slice(0, 200);
        renderHistory(board.history);
    },
    onPageAdded: page => {
        board.pages.push(page);
        pageId = page.id;
        renderPages();
        render();
    }
});

const esc = s => String(s ?? "").replace(/[&<>"']/g, m =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

function renderPages() {
    pageStrip.innerHTML = board.pages.map((p, i) =>
        `<button class="page-chip ${p.id === pageId ? "active" : ""}" data-pid="${p.id}">Page ${i + 1}</button>`
    ).join("");
}

function renderHistory(items) {
    historyList.innerHTML = items.map(h =>
        `<li class="list-group-item"><strong>${esc(h.actor)}</strong>: ${esc(h.title)}</li>`
    ).join("");
}

function drawElement(c, el) {
    c.save();
    c.strokeStyle = el.color || "#111827";
    c.fillStyle = el.color || "#111827";
    c.lineWidth = el.width || 2;
    c.lineCap = c.lineJoin = "round";
    if (el.type === "pen" && el.points?.length) {
        c.beginPath();
        el.points.forEach((pt, i) => i ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y));
        c.stroke();
    } else if (el.type === "line") {
        c.beginPath();
        c.moveTo(el.x, el.y);
        c.lineTo(el.x2 ?? el.x + (el.w ?? 0), el.y2 ?? el.y + (el.h ?? 0));
        c.stroke();
    } else if (el.type === "rect") {
        c.strokeRect(el.x, el.y, el.w, el.h);
    } else if (el.type === "circle") {
        c.beginPath();
        c.ellipse(el.x + el.w / 2, el.y + el.h / 2, Math.abs(el.w / 2), Math.abs(el.h / 2), 0, 0, Math.PI * 2);
        c.stroke();
    } else if (el.type === "text") {
        c.font = `${el.size || 18}px sans-serif`;
        c.fillText(el.text || "", el.x, el.y);
    }
    c.restore();
}

function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    vp.apply(ctx);
    const p = activePage();
    if (!p) return;
    for (const el of p.elements) drawElement(ctx, el);
    for (const s of liveStrokes.values()) drawElement(ctx, s);
    if (activeEl) drawElement(ctx, activeEl);
}

function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function hitTest(w) {
    const els = activePage()?.elements || [];
    for (let i = els.length - 1; i >= 0; i--) {
        const e = els[i];
        if (e.type === "line") {
            const x2 = e.x2 ?? e.x + (e.w ?? 0);
            const y2 = e.y2 ?? e.y + (e.h ?? 0);
            if (distToSegment(w.x, w.y, e.x, e.y, x2, y2) <= 8) return e;
            continue;
        }
        const x0 = Math.min(e.x ?? 0, (e.x ?? 0) + (e.w ?? 0));
        const x1 = Math.max(e.x ?? 0, (e.x ?? 0) + (e.w ?? 0));
        const y0 = Math.min(e.y ?? 0, (e.y ?? 0) + (e.h ?? 0));
        const y1 = Math.max(e.y ?? 0, (e.y ?? 0) + (e.h ?? 0));
        if (w.x >= x0 - 8 && w.x <= x1 + 8 && w.y >= y0 - 8 && w.y <= y1 + 8) return e;
    }
    return null;
}

function scheduleThumb() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(() => {
        const snap = document.createElement("canvas");
        snap.width = 320; snap.height = 180;
        const sctx = snap.getContext("2d");
        sctx.fillStyle = "#ffffff";
        sctx.fillRect(0, 0, snap.width, snap.height);
        for (const el of activePage()?.elements || []) drawElement(sctx, el);
        saveThumb(boardId, snap.toDataURL("image/jpeg", 0.7));
    }, 1200);
}

canvas.onpointerdown = e => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (e.button === 1 || e.shiftKey) { panning = true; lastScreen = { x: sx, y: sy }; return; }
    const w = vp.toWorld(sx, sy);
    lastWorld = w;

    if (tool === "erase") {
        const hit = hitTest(w);
        if (hit) {
            undoMgr.record({ type: "delete", title: `Delete ${hit.type}`, elementId: hit.id, expectedVersion: hit.version, before: structuredClone(hit) });
            hub.sendDelete(boardId, pageId, hit.id, userId);
        }
        return;
    }
    if (tool === "select") {
        const hit = hitTest(w);
        if (hit) { activeEl = structuredClone(hit); dragMode = "move"; }
        return;
    }
    if (tool === "text") {
        const text = prompt("Text:");
        if (!text) return;
        const el = { id: crypto.randomUUID(), pageId, type: "text", x: w.x, y: w.y, text, size: 20, color, version: 1, lastActor: userId };
        commitNew(el, "Create Text");
        return;
    }
    dragMode = "draw";
    activeEl = {
        id: crypto.randomUUID(),
        pageId,
        type: tool,
        x: w.x,
        y: w.y,
        x2: tool === "line" ? w.x : undefined,
        y2: tool === "line" ? w.y : undefined,
        w: 0,
        h: 0,
        width: 2.5,
        color,
        version: 1,
        lastActor: userId,
        points: tool === "pen" ? [w] : undefined
    };
};

canvas.onpointermove = e => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (panning) { vp.panBy(sx - lastScreen.x, sy - lastScreen.y); lastScreen = { x: sx, y: sy }; return; }
    if (!activeEl || !dragMode) return;
    const w = vp.toWorld(sx, sy);
    if (dragMode === "move") {
        const dx = w.x - lastWorld.x;
        const dy = w.y - lastWorld.y;
        activeEl.x += dx;
        activeEl.y += dy;
        if (activeEl.type === "line") {
            activeEl.x2 = (activeEl.x2 ?? activeEl.x + (activeEl.w ?? 0)) + dx;
            activeEl.y2 = (activeEl.y2 ?? activeEl.y + (activeEl.h ?? 0)) + dy;
        }
    } else if (activeEl.type === "pen") {
        activeEl.points.push(w);
        hub.sendChunk({ boardId, pageId, strokeId: activeEl.id, actorId: userId, type: "pen", color, width: activeEl.width, points: activeEl.points.slice(-16) });
    } else if (activeEl.type === "line") {
        let x2 = w.x;
        let y2 = w.y;
        if (e.shiftKey) {
            const dx = x2 - activeEl.x;
            const dy = y2 - activeEl.y;
            const angle = Math.atan2(dy, dx);
            const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
            const len = Math.hypot(dx, dy);
            x2 = activeEl.x + Math.cos(snapped) * len;
            y2 = activeEl.y + Math.sin(snapped) * len;
        }
        activeEl.x2 = x2;
        activeEl.y2 = y2;
        activeEl.w = x2 - activeEl.x;
        activeEl.h = y2 - activeEl.y;
    } else {
        activeEl.w = w.x - activeEl.x;
        activeEl.h = w.y - activeEl.y;
    }
    lastWorld = w;
    render();
};

window.addEventListener("pointerup", () => {
    panning = false;
    if (!activeEl || !dragMode) return;
    const finished = activeEl;
    activeEl = null;
    if (dragMode === "draw") commitNew(finished, `Create ${finished.type}`);
    if (dragMode === "move") {
        const prev = findEl(finished.id);
        finished.version = (prev?.version || 1) + 1;
        finished.lastActor = userId;
        undoMgr.record({ type: "update", title: `Move ${finished.type}`, elementId: finished.id, expectedVersion: finished.version, before: structuredClone(prev), after: structuredClone(finished) });
        hub.sendOp({ boardId, pageId, title: `Move ${finished.type}`, actor: nickname, actorId: userId, element: finished });
    }
    dragMode = null;
});

canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    vp.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.1 : 0.9);
}, { passive: false });

function commitNew(el, title) {
    undoMgr.record({ type: "create", title, elementId: el.id, expectedVersion: el.version, after: structuredClone(el) });
    hub.sendOp({ boardId, pageId, title, actor: nickname, actorId: userId, element: el });
}

document.querySelectorAll(".tool-btn").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll(".tool-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    tool = btn.dataset.tool;
}));
document.getElementById("colorPicker").oninput = e => { color = e.target.value; };
document.getElementById("addPageBtn").onclick = () => hub.sendPageAdd(boardId);
pageStrip.onclick = e => { const b = e.target.closest("[data-pid]"); if (b) { pageId = b.dataset.pid; renderPages(); render(); } };

document.getElementById("undoBtn").onclick = () => {
    const { op } = undoMgr.popUndo();
    if (!op) return;
    if (op.type === "create") hub.sendDelete(boardId, pageId, op.elementId, userId);
    else if (op.before) hub.sendOp({ boardId, pageId, title: `Undo ${op.title}`, actor: nickname, actorId: userId, element: op.before });
};

document.getElementById("redoBtn").onclick = () => {
    const { op } = undoMgr.popRedo();
    if (!op) return;
    if (op.type === "delete") hub.sendDelete(boardId, pageId, op.elementId, userId);
    else if (op.after) hub.sendOp({ boardId, pageId, title: `Redo ${op.title}`, actor: nickname, actorId: userId, element: op.after });
};

document.getElementById("exportBtn").onclick = () => {
    const out = document.createElement("canvas");
    out.width = 1600; out.height = 900;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    for (const el of activePage()?.elements || []) drawElement(octx, el);
    const a = document.createElement("a");
    a.download = `${board.title || "sketchpulse"}.jpg`;
    a.href = out.toDataURL("image/jpeg", 0.92);
    a.click();
};

window.addEventListener("resize", vp.resize);
(async () => {
    const loaded = await fetchBoard(boardId);
    if (loaded) { board = { ...board, ...loaded }; titleEl.textContent = board.title; pageId = board.pages[0]?.id || pageId; }
    renderPages();
    renderHistory(board.history || []);
    vp.resize();
    await hub.start(boardId, userId, nickname);
})();