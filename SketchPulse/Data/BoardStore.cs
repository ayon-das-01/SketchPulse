using System.Collections.Concurrent;
using System.Text.Json;
using SketchPulse.Models;

namespace SketchPulse.Data;

public sealed class BoardStore
{
    private readonly string _path;
    private readonly object _lock = new();
    private readonly ConcurrentDictionary<string, BoardDto> _boards = new();

    public BoardStore(string path)
    {
        _path = Path.GetFullPath(path);
        var dir = Path.GetDirectoryName(_path);
        if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);

        if (!File.Exists(_path)) return;
        var list = JsonSerializer.Deserialize<List<BoardDto>>(File.ReadAllText(_path)) ?? [];
        foreach (var b in list) _boards[b.Id] = b;
    }

    public IEnumerable<object> ListSummaries() => _boards.Values
        .OrderByDescending(b => b.UpdatedAt)
        .Select(b => new { b.Id, b.Title, b.Thumb, b.UpdatedAt });

    public BoardDto? Get(string id) => _boards.GetValueOrDefault(id);

    public BoardDto Create(string? title, string? owner)
    {
        var board = new BoardDto
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            Title = string.IsNullOrWhiteSpace(title) ? "Untitled" : title.Trim(),
            Owner = string.IsNullOrWhiteSpace(owner) ? "Guest" : owner.Trim(),
            UpdatedAt = DateTime.UtcNow,
            Pages = [new PageDto { Id = "p1", Index = 0, Elements = [] }],
            History = []
        };
        _boards[board.Id] = board;
        lock (_lock) { Persist(); }
        return board;
    }

    public bool SetThumb(string id, string? thumb)
    {
        if (!_boards.TryGetValue(id, out var b)) return false;
        lock (_lock) { b.Thumb = thumb; b.UpdatedAt = DateTime.UtcNow; Persist(); }
        return true;
    }

    public void UpsertElement(string boardId, string pageId, JsonElement el)
    {
        if (!_boards.TryGetValue(boardId, out var b)) return;
        var elId = el.TryGetProperty("id", out var idProp) ? idProp.GetString() : null;
        if (string.IsNullOrEmpty(elId)) return;
        lock (_lock)
        {
            var page = b.Pages.FirstOrDefault(p => p.Id == pageId) ?? b.Pages.First();
            var idx = page.Elements.FindIndex(e => e.TryGetProperty("id", out var p) && p.GetString() == elId);
            if (idx >= 0) page.Elements[idx] = el.Clone();
            else page.Elements.Add(el.Clone());
            b.UpdatedAt = DateTime.UtcNow;
            Persist();
        }
    }

    public void DeleteElement(string boardId, string pageId, string elementId)
    {
        if (!_boards.TryGetValue(boardId, out var b)) return;
        lock (_lock)
        {
            var page = b.Pages.FirstOrDefault(p => p.Id == pageId) ?? b.Pages.First();
            page.Elements.RemoveAll(e => e.TryGetProperty("id", out var p) && p.GetString() == elementId);
            b.UpdatedAt = DateTime.UtcNow;
            Persist();
        }
    }

    public PageDto AddPage(string boardId)
    {
        var page = new PageDto { Id = $"p{Guid.NewGuid().ToString("N")[..6]}", Elements = [] };
        if (!_boards.TryGetValue(boardId, out var b)) return page;
        lock (_lock)
        {
            page.Index = b.Pages.Count;
            b.Pages.Add(page);
            b.UpdatedAt = DateTime.UtcNow;
            Persist();
        }
        return page;
    }

    public void AddHistory(string boardId, HistoryDto item)
    {
        if (!_boards.TryGetValue(boardId, out var b)) return;
        lock (_lock)
        {
            b.History.Insert(0, item);
            if (b.History.Count > 200) b.History.RemoveRange(200, b.History.Count - 200);
            Persist();
        }
    }

    private void Persist()
    {
        var dir = Path.GetDirectoryName(_path);
        if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);

        var json = JsonSerializer.Serialize(_boards.Values.ToList());
        var tmpPath = _path + ".tmp";
        File.WriteAllText(tmpPath, json);
        File.Move(tmpPath, _path, overwrite: true);
    }
}