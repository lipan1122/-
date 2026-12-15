# uninstall.ps1 — 卸载 dsh-infinite-gen-n（无限N代）
#
# 做三件事：删三处插件目录 → 摘掉 profile 依赖条目 → 提示重启。
# 不碰：sessions/、credentials、plugin-backups/、其他插件。
#
# 用法：
#   .\uninstall.ps1
#   .\uninstall.ps1 -Profile desktop -DryRun
#   .\uninstall.ps1 -PurgeBackups      # 连 plugin-backups 一起清掉（不可恢复）
param(
  [string]$Profile = "desktop",
  [string]$DshHome = "",
  [switch]$DryRun,
  [switch]$PurgeBackups
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"

function Step($m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn($m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }

if (-not $DshHome) {
  if ($env:DSH_HOME) { $DshHome = $env:DSH_HOME }
  elseif ($env:USERPROFILE) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
  else { throw "无法定位 DSH_HOME，请用 -DshHome 指定" }
}
if (-not (Test-Path $DshHome)) { throw "DSH_HOME 不存在：$DshHome" }
$resolved = (Resolve-Path -LiteralPath $DshHome)
$DshHome = $resolved.ProviderPath
Step "DSH_HOME = $DshHome"

$running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match "DeepSeek Harness" }
if ($running) { Warn "检测到 DeepSeek Harness 正在运行；卸载后请重启一次应用（文件可能被占用）" }

function Find-DshInstallRoots {
  $roots = @()
  if ($env:DSH_DESKTOP_INSTALL) { $roots += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness") }
  if ($env:ProgramFiles) { $roots += (Join-Path $env:ProgramFiles "DeepSeek Harness") }
  return $roots | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique
}

function Get-DshBundledPnpm {
  $candidates = @()
  if ($DshHome) {
    $rtHome = Join-Path $DshHome "dsh-runtimes\dsh-primary-runtime\dependencies"
    foreach ($nodeRel in @("node\bin\node.exe", "node\node.exe")) {
      $candidates += @{
        Node = Join-Path $rtHome $nodeRel
        Pnpm = @(
          (Join-Path $rtHome "pnpm\bin\pnpm.mjs"),
          (Join-Path $rtHome "pnpm\bin\pnpm.cjs")
        )
      }
    }
  }
  foreach ($root in (Find-DshInstallRoots)) {
    $rtApp = Join-Path $root "resources\runtime\primary-runtime\dependencies"
    foreach ($nodeRel in @("node\bin\node.exe", "node\node.exe")) {
      $candidates += @{
        Node = Join-Path $rtApp $nodeRel
        Pnpm = @(
          (Join-Path $rtApp "pnpm\bin\pnpm.mjs"),
          (Join-Path $rtApp "pnpm\bin\pnpm.cjs")
        )
      }
    }
  }
  foreach ($c in $candidates) {
    if (-not (Test-Path $c.Node)) { continue }
    foreach ($p in $c.Pnpm) {
      if (Test-Path $p) { return @{ File = $c.Node; Prefix = @($p) } }
    }
  }
  $pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
  if ($pnpm) { return @{ File = $pnpm.Source; Prefix = @() } }
  return $null
}

function Get-DshCommand {
  $cmd = Get-Command dsh -ErrorAction SilentlyContinue
  if ($cmd) { return @{ File = $cmd.Source; Prefix = @() } }
  foreach ($root in (Find-DshInstallRoots)) {
    $cli = Join-Path $root "resources\runtime\cli\bin\dsh.cmd"
    if (Test-Path $cli) { return @{ File = $cli; Prefix = @() } }
  }
  return $null
}

$profileDir = Join-Path $DshHome "profiles\$Profile"
$pj = Join-Path $profileDir "package.json"

Step "清理 profile 依赖与 pnpm 锁文件"
if (-not $DryRun -and (Test-Path $pj)) {
  $removedViaPkgMgr = $false
  if ($Profile.ToLowerInvariant() -eq "desktop") {
    $pnpmCmd = Get-DshBundledPnpm
    if ($null -ne $pnpmCmd) {
      Push-Location $profileDir
      try {
        $pnpmArgs = @($pnpmCmd.Prefix) + @("remove", $Plugin)
        & $pnpmCmd.File @pnpmArgs 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
          Ok "已通过 pnpm remove 移除 $Plugin（同步更新 pnpm-lock.yaml）"
          $removedViaPkgMgr = $true
        }
      } catch {} finally { Pop-Location }
    }
  } else {
    $dsh = Get-DshCommand
    if ($null -ne $dsh) {
      $oldDshHome = $env:DSH_HOME
      $env:DSH_HOME = $DshHome
      try {
        $arguments = @($dsh.Prefix) + @("plugin", "--profile", $Profile, "remove", $Plugin)
        & $dsh.File @arguments 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
          Ok "已通过 dsh plugin remove 移除 $Plugin"
          $removedViaPkgMgr = $true
        }
      } catch {} finally {
        if ($null -eq $oldDshHome) { Remove-Item Env:DSH_HOME -ErrorAction SilentlyContinue }
        else { $env:DSH_HOME = $oldDshHome }
      }
    }
  }
}

if (Test-Path $pj) {
  try {
    $json = Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json
    $changed = $false
    foreach ($sec in @("dependencies", "devDependencies", "peerDependencies")) {
      if ($json.PSObject.Properties.Name -contains $sec -and $json.$sec.PSObject.Properties.Name -contains $Plugin) {
        if ($DryRun) { Ok "DRY-RUN 将从 $sec 移除 $Plugin" }
        else { $json.$sec.PSObject.Properties.Remove($Plugin); $changed = $true }
      }
    }
    if ($json.dsh -and $json.dsh.profile) {
      $bundles = @($json.dsh.profile.bundles)
      if ($bundles -contains $Plugin) {
        if ($DryRun) { Ok "DRY-RUN 将从 dsh.profile.bundles 移除 $Plugin" }
        else { $json.dsh.profile.bundles = @($bundles | Where-Object { $_ -ne $Plugin }); $changed = $true }
      }
    }
    if ($changed) {
      [System.IO.File]::WriteAllText($pj, ($json | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
      Ok "已从 package.json 的 dsh.profile.bundles 移除 $Plugin"
    } elseif (-not $DryRun) { Ok "package.json 中已无 $Plugin 残留" }
  } catch { Warn "读取 $pj 失败：$($_.Exception.Message)" }
} else { Warn "profile package.json 不存在：$pj" }

$targets = @(
  (Join-Path $DshHome "plugins\$Plugin"),
  (Join-Path $DshHome "node_modules\$Plugin"),
  (Join-Path $DshHome "profiles\$Profile\node_modules\$Plugin")
)

Step "删除安装目录"
foreach ($t in $targets) {
  if (Test-Path $t) {
    if ($DryRun) { Ok "DRY-RUN 将删除 $t" }
    else {
      try { Remove-Item -Recurse -Force $t; Ok "已删除 $t" }
      catch { Warn "删除失败（可能被占用）：$t — 退出应用后重试" }
    }
  } else {
    Ok "已清理或不存在：$t"
  }
}

if ($PurgeBackups) {
  $bk = Join-Path $DshHome "plugin-backups"
  if (Test-Path $bk) {
    if ($DryRun) { Ok "DRY-RUN 将删除 $bk" } else { Remove-Item -Recurse -Force $bk; Ok "已删除 plugin-backups" }
  }
}

Write-Host ""
if ($DryRun) { Write-Host "DRY-RUN 完成，未改动任何文件。" -ForegroundColor Yellow }
else { Write-Host "UNINSTALL-OK：已卸载 $Plugin（重启 DeepSeek Harness 后生效）" -ForegroundColor Green }
