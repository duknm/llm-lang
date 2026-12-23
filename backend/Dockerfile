# LỊCH SỬ THAY ĐỔI
# 2026-12-23: chạy bằng user thường
# 2026-12-18: ENTRYPOINT chạy Llm.Api.dll (đổi tên dự án thành LLM)
# 2026-12-18: gỡ stage docker:29-cli và Docker CLI trong image (không còn chấm code)

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY src/Api/Api.csproj src/Api/
COPY src/Application/Application.csproj src/Application/
COPY src/Domain/Domain.csproj src/Domain/
COPY src/Infrastructure/Infrastructure.csproj src/Infrastructure/
RUN dotnet restore src/Api/Api.csproj
COPY src/ src/
RUN dotnet publish src/Api/Api.csproj -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app/publish .
# The non-root user that comes with the .NET images. It cannot write to /app: production logs go to the console only.
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Llm.Api.dll"]
