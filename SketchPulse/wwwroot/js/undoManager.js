export function createUndoManager(userId, getElement) {
    const undoStack = [];
    const redoStack = [];

    const record = op => {
        undoStack.push(op);
        redoStack.length = 0;
    };

    const hasConflict = op => {
        const cur = getElement(op.elementId);
        if (!cur) return op.type !== "create";
        return cur.version !== op.expectedVersion && cur.lastActor !== userId;
    };

    const popUndo = () => {
        while (undoStack.length) {
            const op = undoStack.pop();
            if (!hasConflict(op)) {
                redoStack.push(op);
                return { op, conflicted: false };
            }
        }
        return { op: null, conflicted: true };
    };

    const popRedo = () => {
        while (redoStack.length) {
            const op = redoStack.pop();
            if (!hasConflict(op)) {
                undoStack.push(op);
                return { op, conflicted: false };
            }
        }
        return { op: null, conflicted: true };
    };

    return { record, popUndo, popRedo, undoStack, redoStack };
}