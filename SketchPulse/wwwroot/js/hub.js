export function createHub(handlers = {}) {
    const connection = new signalR.HubConnectionBuilder()
        .withUrl("/hubs/board")
        .withAutomaticReconnect()
        .build();

    connection.on("BoardJoined", d => handlers.onJoined?.(d));
    connection.on("PresenceChanged", u => handlers.onPresence?.(u));
    connection.on("StrokeChunk", c => handlers.onStrokeChunk?.(c));
    connection.on("ElementUpserted", el => handlers.onElementUpserted?.(el));
    connection.on("ElementDeleted", id => handlers.onElementDeleted?.(id));
    connection.on("HistoryAppended", item => handlers.onHistory?.(item));
    connection.on("PageAdded", page => handlers.onPageAdded?.(page));

    const start = async (boardId, userId, nickname) => {
        await connection.start();
        await connection.invoke("JoinBoard", boardId, userId, nickname);
    };

    const sendChunk = payload => connection.invoke("SendStrokeChunk", payload);
    const sendOp = op => connection.invoke("CommitOperation", op);
    const sendDelete = (boardId, pageId, elementId, actorId) =>
        connection.invoke("DeleteElement", boardId, pageId, elementId, actorId);
    const sendPageAdd = boardId => connection.invoke("AddPage", boardId);

    return { connection, start, sendChunk, sendOp, sendDelete, sendPageAdd };
}