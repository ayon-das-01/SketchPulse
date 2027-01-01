using System.Text.Json;

namespace SketchPulse.Models;

public record CreateBoardReq(string? Title, string? Owner);
public record ThumbReq(string? Thumb);
public record HistoryDto(string Actor, string Title, DateTime Timestamp);

public sealed class BoardDto
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    public string Owner { get; set; } = "";
    public string? Thumb { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<PageDto> Pages { get; set; } = [];
    public List<HistoryDto> History { get; set; } = [];
}

public sealed class PageDto
{
    public string Id { get; set; } = "";
    public int Index { get; set; }
    public List<JsonElement> Elements { get; set; } = [];
}