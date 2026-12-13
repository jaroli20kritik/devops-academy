# Build context: repo root.
#   docker build -f api/Dockerfile -t devops-academy-api .

# ---- Stage 1: content manifest (API startup pe DB sync ke liye) ----
FROM node:22-alpine AS content
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY content /src/content
COPY web/scripts ./scripts
COPY web/src/lib/search-options.ts ./src/lib/search-options.ts
COPY web/tsconfig.json ./
RUN npm run content:build

# ---- Stage 2: .NET build + publish ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
# Pehle sirf project files: restore layer cache hoti hai jab tak dependencies na badlein.
COPY api/global.json api/Directory.Build.props api/Directory.Packages.props ./
COPY api/src/DevOpsAcademy.Domain/DevOpsAcademy.Domain.csproj src/DevOpsAcademy.Domain/
COPY api/src/DevOpsAcademy.Application/DevOpsAcademy.Application.csproj src/DevOpsAcademy.Application/
COPY api/src/DevOpsAcademy.Infrastructure/DevOpsAcademy.Infrastructure.csproj src/DevOpsAcademy.Infrastructure/
COPY api/src/DevOpsAcademy.Api/DevOpsAcademy.Api.csproj src/DevOpsAcademy.Api/
RUN dotnet restore src/DevOpsAcademy.Api/DevOpsAcademy.Api.csproj
COPY api/src ./src
RUN dotnet publish src/DevOpsAcademy.Api/DevOpsAcademy.Api.csproj -c Release -o /app/publish --no-restore

# ---- Stage 3: chhota runtime image (SDK nahi) ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish ./
COPY --from=content /src/web/public/generated/manifest.json ./content/manifest.json
ENV ASPNETCORE_HTTP_PORTS=8080 \
    Content__ManifestPath=/app/content/manifest.json
EXPOSE 8080
# .NET images mein built-in non-root user — container root se nahi chalta.
USER $APP_UID
ENTRYPOINT ["dotnet", "DevOpsAcademy.Api.dll"]
