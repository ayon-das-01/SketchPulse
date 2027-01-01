using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using SketchPulse.Data;
using SketchPulse.Models;

namespace SketchPulse.Hubs;

public sealed class BoardHub(BoardStore store) : Hub
{
    private static readonly ConcurrentDictionary<string, ConcurrentDictionary<string, string>> Rooms = new();

    public record OpPayload(string BoardId, string PageId, string Title, string Actor, string ActorId, JsonElement Element);

    public async Task JoinBoard(string boardId, string userId, string nickname)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, boardId);
        var room = Rooms.GetOrAdd(boardId, _ => new());
        room[Context.ConnectionId] = string.IsNullOrWhiteSpace(nickname) ? "Guest" : nickname.Trim();

        if (store.Get(boardId) is { } board)
            await Clients.Caller.SendAsync("BoardJoined", board);

        await BroadcastPresence(boardId);
    }

    public Task SendStrokeChunk(JsonElement payload)
    {
        var boardId = payload.TryGetProperty("boardId", out var b) ? b.GetString() : null;
        return string.IsNullOrEmpty(boardId)
            ? Task.CompletedTask
            : Clients.OthersInGroup(boardId).SendAsync("StrokeChunk", payload);
    }

    public async Task CommitOperation(OpPayload op)
    {
        store.UpsertElement(op.BoardId, op.PageId, op.Element);
        await Clients.Group(op.BoardId).SendAsync("ElementUpserted", op.Element);
        var hist = new HistoryDto(op.Actor, op.Title, DateTime.UtcNow);
        store.AddHistory(op.BoardId, hist);
        await Clients.Group(op.BoardId).SendAsync("HistoryAppended", hist);
    }

    public async Task DeleteElement(string boardId, string pageId, string elementId, string actorId)
    {
        store.DeleteElement(boardId, pageId, elementId);
        await Clients.Group(boardId).SendAsync("ElementDeleted", new { pageId, elementId, actorId });
    }

    public async Task AddPage(string boardId)
    {
        var page = store.AddPage(boardId);
        await Clients.Group(boardId).SendAsync("PageAdded", page);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        foreach (var (boardId, room) in Rooms)
        {
            if (room.TryRemove(Context.ConnectionId, out _))
                await BroadcastPresence(boardId);
        }
        await base.OnDisconnectedAsync(exception);
    }

    private Task BroadcastPresence(string boardId)
    {
        var users = Rooms.TryGetValue(boardId, out var room)
            ? room.Values.Distinct().Select(n => new { nickname = n }).ToList()
            : [];
        return Clients.Group(boardId).SendAsync("PresenceChanged", users);
    }
}