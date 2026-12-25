# 一江春水 · 本地模型（Ollama）离线启动
# 用法：powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1
#       powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1 -Model qwen2.5:3b
#
# 只影响本次启动：把对话端点临时切到本机 Ollama，不修改 .env.local 里的云端配置；
# 不加 -Model / 不设 LIYU_LOCAL_MODEL 时，继续用 start.ps1 走 DeepSeek + 智谱的联网版本。

param(
  [string]$Model = "qwen2.5:7b",
  [string]$Base = "http://127.0.0.1:11434",
  [int]$Port = 53422
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$baseUrl = $Base.TrimEnd("/")
$hostUrl = $baseUrl -replace "/v1$", ""

function Find-Ollama {
  $cmd = Get-Command ollama -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $default = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
  if (Test-Path $default) { return $default }
  return $null
}

$ollama = Find-Ollama
$tags = $null
try { $tags = Invoke-RestMethod -Uri "$hostUrl/api/tags" -TimeoutSec 3 } catch { $tags = $null }

if (-not $tags) {
  if (-not $ollama) {
    Write-Host "未检测到 Ollama。先安装：winget install Ollama.Ollama  或到 https://ollama.com/download 下载。" -ForegroundColor Yellow
    return
  }
  Write-Host "Ollama 尚未运行，正在后台启动 ollama serve ..."
  Start-Process -FilePath $ollama -ArgumentList "serve" -WindowStyle Hidden
  for ($i = 0; $i -lt 30 -and -not $tags; $i++) {
    Start-Sleep -Milliseconds 500
    try { $tags = Invoke-RestMethod -Uri "$hostUrl/api/tags" -TimeoutSec 2 } catch { $tags = $null }
  }
  if (-not $tags) {
    Write-Host "Ollama 未能启动。请先打开 Ollama 应用或手动运行 ollama serve，再重新执行本脚本。" -ForegroundColor Red
    return
  }
}

$names = @($tags.models | Where-Object { $_ } | ForEach-Object { $_.name })
if (-not ($names -contains $Model -or $names -contains "$Model:latest")) {
  if (-not $ollama) {
    Write-Host "本机还没有模型 $Model。请先安装 Ollama 命令行并执行：ollama pull $Model" -ForegroundColor Yellow
    return
  }
  Write-Host "正在下载模型 $Model（首次需要等待几分钟到十几分钟）..."
  & $ollama pull $Model
  if ($LASTEXITCODE -ne 0) {
    Write-Host "模型下载失败，请检查网络或换一个更小的模型，例如 -Model qwen2.5:3b。" -ForegroundColor Red
    return
  }
}

# Node 定位与 start.ps1 一致：压缩包 runtime\node.exe → 便携版 → 系统 PATH
$node = Join-Path $root "runtime\node.exe"
if (-not (Test-Path $node)) {
  $node = Join-Path $env:LOCALAPPDATA "nodejs\node-v26.13.0-win-x64\node.exe"
}
if (-not (Test-Path $node)) {
  $systemNode = Get-Command node -ErrorAction SilentlyContinue
  if ($systemNode) { $node = $systemNode.Source }
  else {
    Write-Host "未找到 Node.js。请将 Node 22.18+ 放入 runtime\node.exe，或先安装 Node.js。" -ForegroundColor Yellow
    return
  }
}

$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host "端口 $Port 已有服务在运行。先关闭它（例如结束占用进程 $($busy.OwningProcess)），再启动本地模型版。" -ForegroundColor Yellow
  return
}

Push-Location $root
try {
  $env:LIYU_LOCAL_MODEL = $Model
  $env:LIYU_LOCAL_BASE = $baseUrl
  $env:PORT = "$Port"
  Write-Host "本地模型模式：$Model @ $baseUrl" -ForegroundColor Green
  Write-Host "视觉评鉴仍需 ZHIPU_API_KEY 或 STUDIO_VISION_*；其余问答、对读、小测、续写、评分均可离线。" -ForegroundColor DarkGray
  Write-Host "启动后访问 http://localhost:$Port" -ForegroundColor Green
  & $node server\index.mjs
}
finally {
  Pop-Location
}
