FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_USE_MOCK=false
ENV VITE_ENABLE_P2=false
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /src
COPY backend/Directory.Build.props ./
COPY backend/src/Api/Api.csproj src/Api/
COPY backend/src/Application/Application.csproj src/Application/
COPY backend/src/Domain/Domain.csproj src/Domain/
COPY backend/src/Infrastructure/Infrastructure.csproj src/Infrastructure/
RUN dotnet restore src/Api/Api.csproj
COPY backend/src/ src/
RUN dotnet publish src/Api/Api.csproj -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
      gcc \
      g++ \
      python3 \
      openjdk-21-jdk-headless \
      time \
    && rm -rf /var/lib/apt/lists/* \
    && (id -u 1000 >/dev/null 2>&1 || useradd -m -u 1000 appuser)

WORKDIR /app
COPY --from=backend-build /app/publish ./
COPY --from=frontend-build /frontend/dist ./wwwroot
COPY backend/data/*.sql ./data/

RUN mkdir -p /app/logs \
    && chmod -R a+rX /app \
    && chown -R 1000:1000 /app/logs

USER 1000

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_HTTP_PORTS=7860
ENV Judge__Provider=LocalProcess
ENV Database__AutoMigrate=true
ENV Database__ImportCourses=true

EXPOSE 7860
ENTRYPOINT ["dotnet", "CodeForge.Api.dll"]
