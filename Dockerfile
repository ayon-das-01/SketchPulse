# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

# Copy csproj from subfolder and restore NuGet packages as a cached layer
COPY SketchPulse/*.csproj ./SketchPulse/
RUN dotnet restore SketchPulse/SketchPulse.csproj

# Copy source code and publish release output
COPY . ./
RUN dotnet publish SketchPulse/SketchPulse.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app

# Create a writable directory for boards.json and chown it to the non-root app user
RUN mkdir -p /data && chown -R app:app /data
COPY --from=build /app/publish ./

USER app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENV BOARD_STORE_PATH=/data/boards.json

ENTRYPOINT ["dotnet", "SketchPulse.dll"]