const API = "/api/boards";
const req = async (url, opts) => {
    const r = await fetch(url, opts);
    return r.ok ? r.json() : null;
};

export const fetchBoards = () => req(API).then(d => d ?? []);
export const fetchBoard = id => req(`${API}/${encodeURIComponent(id)}`);
export const createBoard = (title, owner) => req(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, owner })
});
export const saveThumb = (id, thumb) => req(`${API}/${encodeURIComponent(id)}/thumb`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ thumb })
});
export const addPage = id => req(`${API}/${encodeURIComponent(id)}/pages`, { method: "POST" });
