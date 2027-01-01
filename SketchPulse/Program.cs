using SketchPulse.Data;
using SketchPulse.Hubs;
using SketchPulse.Models;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSignalR();

var storePath = builder.Configuration["BOARD_STORE_PATH"];
if (string.IsNullOrWhiteSpace(storePath))
{
    storePath = Path.Combine(builder.Environment.ContentRootPath, "boards.json");
}
builder.Services.AddSingleton(new BoardStore(storePath));

var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/", () => Results.Redirect("/html/index.html"));
app.MapGet("/api/boards", (BoardStore store) => Results.Ok(store.ListSummaries()));
app.MapGet("/api/boards/{id}", (string id, BoardStore store) =>
    store.Get(id) is { } b ? Results.Ok(b) : Results.NotFound());
app.MapPost("/api/boards", (CreateBoardReq req, BoardStore store) =>
    Results.Ok(store.Create(req.Title, req.Owner)));
app.MapPut("/api/boards/{id}/thumb", (string id, ThumbReq req, BoardStore store) =>
    store.SetThumb(id, req.Thumb) ? Results.Ok(new { ok = true }) : Results.NotFound());

app.MapHub<BoardHub>("/hubs/board");
app.Run();