import { fetchBoards, createBoard } from "./api.js";

const grid = document.getElementById("grid");
const nick = document.getElementById("nick");
const createBtn = document.getElementById("createBtn");

const esc = s => String(s ?? "").replace(/[&<>"']/g, m =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

const getNick = () => (sessionStorage.nick || "").trim();
const setNick = v => { sessionStorage.nick = String(v ?? "").trim(); };

function ensureNick() {
    const name = (nick.value || getNick() || prompt("Nickname:") || "").trim();
    if (!name) return "";
    setNick(name);
    nick.value = name;
    return name;
}

nick.value = getNick();
nick.oninput = () => setNick(nick.value);

const cardHtml = b => `
  <div class="col-12 col-sm-6 col-md-4 col-lg-3">
    <div class="card h-100 shadow-sm">
      <img class="card-img-top thumb" src="${esc(b.thumb || "")}" alt="">
      <div class="card-body d-flex flex-column justify-content-between">
        <div class="fw-medium text-truncate">${esc(b.title || "Untitled")}</div>
        <a class="btn btn-outline-dark btn-sm mt-2" data-id="${encodeURIComponent(b.id)}" href="#">Open</a>
      </div>
    </div>
  </div>`;

async function render() {
    const boards = await fetchBoards();
    grid.innerHTML = boards.map(cardHtml).join("") || `<p class="text-muted">No boards yet.</p>`;
}

grid.onclick = e => {
    const a = e.target.closest("a[data-id]");
    if (!a) return;
    e.preventDefault();
    if (!ensureNick()) return;
    location.href = `./board.html?id=${encodeURIComponent(a.dataset.id)}`;
};

createBtn.onclick = async () => {
    const owner = ensureNick();
    if (!owner) return;
    const title = (prompt("Board title:") || "Untitled").trim();
    const board = await createBoard(title, owner);
    if (board) location.href = `./board.html?id=${encodeURIComponent(board.id)}`;
};

render();