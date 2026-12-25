# 一梦江愁 · 把四库语料打包成 history.tar.gz
# 语料不在 Git 里，Docker 构建或上传服务器时用这个包带上。
# 用法：powershell -ExecutionPolicy Bypass -File scripts\package-history.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "history.tar.gz"

$vecFile = Join-Path $root "data\history\vectors.json"
if (-not (Test-Path -LiteralPath $vecFile)) {
  Write-Host "缺少 data\history，请先确认语料已生成（scripts\sync-history.mjs 等）。" -ForegroundColor Red
  return
}

# 先删旧包再打新包，避免重复构建残留。
if (Test-Path $out) { Remove-Item -LiteralPath $out }
Push-Location $root
try {
  # Windows 自带 bsdtar，-a 按扩展名自动 gzip；只收 history 目录本体。
  tar -a -c -f "history.tar.gz" -C "data" "history"
} finally {
  Pop-Location
}

$size = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "已生成 history.tar.gz（$size MB），勿提交进 Git，构建 Docker 时放在仓库根目录即可。"
