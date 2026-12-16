[CmdletBinding()]
param(
    [int]$Port = 8100,
    [switch]$Seed,
    [string]$PostgresUser = "postgres",
    [string]$Database = "iread"
)

$ErrorActionPreference = "Stop"
$backendRoot = Split-Path -Parent $PSScriptRoot
$python = Join-Path $backendRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    & python -m venv (Join-Path $backendRoot ".venv")
    if ($LASTEXITCODE -ne 0) { throw "无法创建 Python 虚拟环境" }
}

& $python -c "import fastapi, sqlalchemy, alembic, psycopg2, jwt, argon2, httpx" 2>$null
if ($LASTEXITCODE -ne 0) {
    & $python -m pip install -r (Join-Path $PSScriptRoot "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "后端依赖安装失败" }
}

if (-not $env:DATABASE_URL) {
    $securePassword = Read-Host "请输入本机 PostgreSQL 密码（不会写入文件）" -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try {
        $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        $escapedPassword = [Uri]::EscapeDataString($plainPassword)
        $escapedUser = [Uri]::EscapeDataString($PostgresUser)
        $env:DATABASE_URL = "postgresql+psycopg2://${escapedUser}:${escapedPassword}@127.0.0.1:5432/${Database}"
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $plainPassword = $null
        $securePassword = $null
    }
}

if (-not $env:JWT_SECRET) {
    $bytes = New-Object byte[] 48
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $random.GetBytes($bytes)
    $env:JWT_SECRET = [Convert]::ToBase64String($bytes)
    $random.Dispose()
}
if (-not $env:FRONTEND_ORIGINS) {
    $env:FRONTEND_ORIGINS = "http://localhost:7100,http://127.0.0.1:7100"
}
$env:APP_ENV = "development"
$env:PYTHONUTF8 = "1"

Push-Location $PSScriptRoot
try {
    & $python -m alembic -c alembic.ini upgrade head
    if ($LASTEXITCODE -ne 0) { throw "数据库迁移失败" }
    if ($Seed) {
        & $python -m app.seed
        if ($LASTEXITCODE -ne 0) { throw "种子数据初始化失败" }
    }
    Write-Host "API 将在 http://127.0.0.1:$Port 启动，按 Ctrl+C 停止"
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port $Port
} finally {
    Pop-Location
}
