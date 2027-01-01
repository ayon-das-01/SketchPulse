# SketchPulse

A collaborative, real-time multi-user whiteboard built with **ASP.NET Core Minimal APIs**, **SignalR**, and **HTML5 Canvas**. SketchPulse supports multi-page boards, live stroke streaming, pan/zoom viewport transforms, conflict-aware undo/redo, presence tracking, history logs, JPEG export, and persistent JSON state.

## Features

- **Real-time Collaboration:** Live stroke chunk streaming (`SendStrokeChunk`) and authoritative element sync over SignalR.
- **Multi-Page Boards:** Create and switch between multiple pages inside a single board with synced tab updates.
- **Drawing & Editing Tools:** Pen, Straight Line (with optional `Shift` angle snapping), Rectangle, Circle, Text, Select/Move, and Erase.
- **Pan & Zoom Viewport:** Smooth zoom around the cursor, middle-click/`Shift` panning, and `devicePixelRatio`-aware canvas rendering.
- **Conflict-Aware Undo/Redo:** Per-user undo/redo stacks that check element `version` and `lastActor` before reverting edits.
- **Lobby & Thumbnails:** Board gallery with auto-saved debounced JPEG thumbnails and nickname-based entry.
- **Presence & History:** Live room member badges and a recent activity log (capped at 200 entries per board).
- **Export:** Download the active page as a high-resolution JPEG (`1600×900`).
- **JSON Persistence:** Thread-safe in-memory `ConcurrentDictionary` store persisted to `boards.json`.

## Tech Stack

- **Backend:** ASP.NET Core Minimal APIs, SignalR, `System.Text.Json`, `ConcurrentDictionary`
- **Frontend:** Vanilla JavaScript (ES Modules), HTML5 Canvas, Bootstrap

## Project Structure

```text
SketchPulse/
├── Program.cs                 # App setup, DI, Minimal API endpoints, SignalR route
├── Models/
│   └── BoardModels.cs         # BoardDto, PageDto, HistoryDto, request records
├── Data/
│   └── BoardStore.cs          # Thread-safe in-memory store & boards.json persistence
├── Hubs/
│   └── BoardHub.cs            # SignalR hub (rooms, presence, stroke chunks, ops)
└── wwwroot/
    ├── html/
    │   ├── index.html         # Lobby page
    │   └── board.html         # Whiteboard canvas page
    └── js/
        ├── api.js             # REST fetch helpers
        ├── lobby.js           # Lobby grid & board creation
        ├── viewport.js        # Pan/zoom & world-to-screen coordinate math
        ├── undoManager.js     # Conflict-aware undo/redo stacks
        ├── hub.js             # SignalR client wrapper
        └── canvasApp.js       # Main canvas controller & drawing tools
