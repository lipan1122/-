# restart-dsh.ps1 — 一键重启 DeepSeek Harness（Windows）
# 用法: powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
#       可加 -Exe "D:\path\DeepSeek Harness.exe" 或提前设置 $env:DSH_EXE
param(
  [string]$Exe = "",
  [int]$WaitSeconds = 5,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$procs = @(Get-Process -Name "DeepSeek Harness" -ErrorAction SilentlyContinue)
if (-not $Exe) {
  if ($procs.Count -gt 0) { $Exe = ($procs | Select-Object -First 1).Path }
  if (-not $Exe) { $Exe = $env:DSH_EXE }
  if (-not $Exe) {
    $cand = @(
      (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness\DeepSeek Harness.exe"),
      (Join-Path $env:ProgramFiles "DeepSeek Harness\DeepSeek Harness.exe")
    ) | Where-Object { $_ -and (Test-Path $_) }
    if ($cand) { $Exe = @($cand)[0] }
  }
}
if (-not $Exe) { throw "找不到 DeepSeek Harness.exe：请用 -Exe 指定路径，或设置环境变量 DSH_EXE。" }
if (-not (Test-Path $Exe)) { throw "DeepSeek Harness.exe 不存在: $Exe" }

if ($DryRun) {
  [Console]::WriteLine(("DRY-RUN OK (would stop {0} process(es) and start: {1})" -f $procs.Count, $Exe))
  exit 0
}

if ($procs.Count -gt 0) {
  [Console]::WriteLine(("==> 关闭 DeepSeek Harness（{0} 个进程）" -f $procs.Count))
  foreach ($p in $procs) { try { $p.Kill() } catch {} }
  Start-Sleep -Seconds 2
}
$still = @(Get-Process -Name "DeepSeek Harness" -ErrorAction SilentlyContinue)
if ($still.Count -gt 0) {
  foreach ($p in $still) { try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {} }
  Start-Sleep -Seconds 1
}

Start-Process -FilePath $Exe | Out-Null
Start-Sleep -Seconds $WaitSeconds

$ver = "?"
try { $ver = (Get-Content (Join-Path $PSScriptRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
$homeDir = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE ".dsh" }
$trace = Join-Path $homeDir "dsh-genie-trace.log"
[Console]::WriteLine(("RESTART-OK  DeepSeek Harness 已重启（插件 v{0}）" -f $ver))
if (Test-Path $trace) {
  [Console]::WriteLine("--- trace tail ---")
  Get-Content $trace -Tail 4 -Encoding UTF8 | ForEach-Object { [Console]::WriteLine($_) }
}
