# install.ps1 — 安装 / 更新 / 回滚 dsh-genie（破晓引擎）
#
# 用法（在仓库目录里执行）：
#   .\install.ps1                        # 从当前目录安装（推荐）
#   .\install.ps1 -LocalZip .\dsh-genie-1.1.0.zip   # 离线包安装
#   .\install.ps1 -Profile web           # 装到 web profile
#   .\install.ps1 -DryRun                # 只检查，不落盘
#   .\install.ps1 -ListBackups           # 列出可回滚点
#   .\install.ps1 -Restore 20261020-235501
#
# 设计原则：先备份、后覆盖；每一步都回读；失败即停，不留半装状态。
param(
  [string]$Profile = "desktop",
  [string]$DshHome = "",
  [string]$LocalZip = "",
  [switch]$DryRun,
  [switch]$Force,
  [switch]$NoBackup,
  [switch]$ListBackups,
  [string]$Restore = "",
  [switch]$Doctor
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-genie"

function Step($m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn($m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }
function Die($m)  { Write-Host "    [X]  $m" -ForegroundColor Red; exit 3 }

function Get-Sha256($path) {
  (Get-FileHash -Algorithm SHA256 -Path $path).Hash.ToLowerInvariant()
}

# 逐文件复制并回读哈希：避免 Copy-Item -Recurse 在 lib\host-patch 这类多文件目录静默漏拷。
function Copy-TreeVerified([string]$source, [string]$destination) {
  if (Test-Path $destination) { Remove-Item -LiteralPath $destination -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $destination | Out-Null
  $sourceRoot = (Resolve-Path -LiteralPath $source).ProviderPath.TrimEnd('\')
  $files = Get-ChildItem -LiteralPath $source -Recurse -File -Force
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($sourceRoot.Length).TrimStart('\')
    $target = Join-Path $destination $relative
    $parent = Split-Path -Parent $target
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    Copy-Item -LiteralPath $file.FullName -Destination $target -Force
    if ((Get-Sha256 $file.FullName) -ne (Get-Sha256 $target)) { Die "复制校验失败：$relative" }
  }
}

# DSH 0.2.2+ 的 profile 由 pnpm 管理：只把插件目录塞进 profile\node_modules 不会进入
# package.json / dsh.profile.bundles，下次 pnpm install 还会清掉。这里统一走官方
# `dsh plugin --profile <name> add <path>`，由 DSH 维护依赖、组合包列表和锁文件。
function Find-DshInstallRoots {
  $roots = @()
  foreach ($candidate in @($env:DSH_DESKTOP_INSTALL, $env:DSH_EXE)) {
    if (-not $candidate) { continue }
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $roots += (Split-Path -Parent $candidate) }
    elseif (Test-Path -LiteralPath $candidate) { $roots += $candidate }
  }
  # 支持自定义安装目录（例如 D:\...\DeepSeek Harness.exe）：从正在运行的 DSH 进程反推安装根目录。
  try {
    Get-Process -Name "DeepSeek Harness" -ErrorAction SilentlyContinue | ForEach-Object {
      if ($_.Path) { $roots += (Split-Path -Parent $_.Path) }
    }
  } catch {}
  if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness") }
  if ($env:ProgramFiles) { $roots += (Join-Path $env:ProgramFiles "DeepSeek Harness") }
  return $roots | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
}

function Get-DshBundledPnpm {
  $candidates = @()
  if ($DshHome) {
    $rtDeps = @((Join-Path $DshHome "dsh-runtimes\dsh-primary-runtime\dependencies"))
    try { $rtDeps += @(Get-ChildItem -Directory -ErrorAction SilentlyContinue (Join-Path $DshHome "dsh-runtimes") | ForEach-Object { Join-Path $_.FullName "dependencies" }) } catch {}
    foreach ($rtHome in ($rtDeps | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique)) {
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
  if ($env:DSH_NODE_EXECUTABLE -and $env:DSH_INSTALL_DIR) {
    return @{
      File = $env:DSH_NODE_EXECUTABLE
      Prefix = @((Join-Path $env:DSH_INSTALL_DIR "lib\bin.js"))
    }
  }
  foreach ($root in (Find-DshInstallRoots)) {
    $cli = Join-Path $root "resources\runtime\cli\bin\dsh.cmd"
    if (Test-Path $cli) { return @{ File = $cli; Prefix = @() } }
  }
  Die "找不到 dsh 命令；请把 dsh 加入 PATH，或安装 DeepSeek Harness 桌面端 / 设置 DSH_NODE_EXECUTABLE + DSH_INSTALL_DIR"
}

function Invoke-DshPluginAdd([string]$pluginDir) {
  # DSH Desktop 的 desktop profile 由 Electron 独占，CLI 拒绝 `dsh plugin --profile desktop`；
  # 优先使用 DSH 自带的 pnpm（免全局安装且锁文件版本一致），找不到再回退系统 PATH 中的 pnpm。
  if ($Profile.ToLowerInvariant() -eq "desktop") {
    $pnpmCmd = Get-DshBundledPnpm
    if ($null -eq $pnpmCmd) { Die "找不到 pnpm（未检测到 DSH 内置 pnpm，系统 PATH 中也无 pnpm）；请确认已安装 DeepSeek Harness 或安装 pnpm 后重试" }
    $relSpec = "file:../../plugins/$Plugin"
    $pnpmArgs = @($pnpmCmd.Prefix) + @("add", "--force", $relSpec)
    Push-Location $profileDir
    try {
      & $pnpmCmd.File @pnpmArgs
      if ($LASTEXITCODE -ne 0) { Die "pnpm add 失败（exit $LASTEXITCODE）" }
    } finally { Pop-Location }
    return
  }
  $dsh = Get-DshCommand
  $arguments = @($dsh.Prefix) + @("plugin", "--profile", $Profile, "add", $pluginDir)
  $oldDshHome = $env:DSH_HOME
  $env:DSH_HOME = $DshHome
  try {
    & $dsh.File @arguments
    if ($LASTEXITCODE -ne 0) { Die "dsh plugin add 失败（exit $LASTEXITCODE）" }
  } finally {
    if ($null -eq $oldDshHome) { Remove-Item Env:DSH_HOME -ErrorAction SilentlyContinue }
    else { $env:DSH_HOME = $oldDshHome }
  }
}

function Ensure-ProfileBundle {
  $pj = Join-Path $profileDir "package.json"
  if (-not (Test-Path $pj)) { Die "profile package.json 不存在：$pj" }
  $json = Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json
  $bundles = @($json.dsh.profile.bundles)
  if ($bundles -notcontains $Plugin) {
    $json.dsh.profile.bundles = @($bundles + $Plugin)
    [System.IO.File]::WriteAllText($pj, ($json | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
    Ok "已把 $Plugin 加入 dsh.profile.bundles"
  }
}

# ---- 0. 定位 DSH_HOME ----
if (-not $DshHome) {
  if ($env:DSH_HOME) { $DshHome = $env:DSH_HOME }
  elseif ($env:USERPROFILE) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
  else { Die "无法定位 DSH_HOME，请用 -DshHome 指定" }
}
$resolved = (Resolve-Path -LiteralPath $DshHome -ErrorAction SilentlyContinue)
if (-not $resolved) { Die "DSH_HOME 不存在：$DshHome（是不是还没装 DeepSeek Harness？）" }
$DshHome = $resolved.ProviderPath
Step "DSH_HOME = $DshHome"

$backupRoot = Join-Path $DshHome "plugin-backups"

# ---- 1. 只列回滚点 ----
if ($ListBackups) {
  if (-not (Test-Path $backupRoot)) { Warn "还没有回滚点（$backupRoot 不存在）"; exit 0 }
  Get-ChildItem $backupRoot -Directory | Sort-Object Name -Descending | ForEach-Object {
    $ver = ""
    $pj = Join-Path $_.FullName "plugins\$Plugin\package.json"
    if (Test-Path $pj) { try { $ver = (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {} }
    "{0}  v{1}" -f $_.Name, $ver
  }
  exit 0
}

# ---- 2. 插件目录与 profile ----
$pluginDir = Join-Path $DshHome "plugins\$Plugin"
$targets = @($pluginDir)
$profileDir = Join-Path $DshHome "profiles\$Profile"
if (-not (Test-Path $profileDir)) { Die "profile 不存在：$profileDir（可用 -Profile 指定，如 desktop）" }

# ---- 2.5 只读诊断 ----
if ($Doctor) {
  Step "Doctor（只读诊断，不改任何文件）"
  $nodeExe = (Get-Command node -ErrorAction SilentlyContinue)
  "    Node           : " + $(if ($nodeExe) { (& node --version) } else { "未找到（插件要求 >= 20）" })
  "    DSH_HOME       : $DshHome"
  "    profile        : $Profile"
  $bad = 0
  foreach ($t in $targets) {
    $pj = Join-Path $t "package.json"
    if (-not (Test-Path $pj)) { "    [缺] $t"; $bad++; continue }
    $v = try { (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" }
    $sha = if (Test-Path (Join-Path $t "index.js")) { (Get-Sha256 (Join-Path $t "index.js")).Substring(0, 12) } else { "无 index.js" }
    $nz = if (Test-Path (Join-Path $t "normalize.js")) { "有" } else { "无" }
    $mg = if (Test-Path (Join-Path $t "spoof-engine\index.js")) { "有" } else { "无" }
    "    [有] $t  v$v  index.js=$sha  normalize.js=$nz  merge=$mg"
    if ($nz -ne "有") { $bad++ }
    if ($mg -ne "有") { $bad++ }
  }
  $vers = @($targets | ForEach-Object {
      $pj = Join-Path $_ "package.json"
      if (Test-Path $pj) { try { (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" } }
    })
  $uniq = @($vers | Sort-Object -Unique)
  if ($uniq.Count -gt 1) { "    [!] 插件目录版本不一致：" + ($uniq -join ", "); $bad++ }
  if (Test-Path $backupRoot) { "    回滚点         : " + (@(Get-ChildItem $backupRoot -Directory).Count) + " 个（$backupRoot）" } else { "    回滚点         : 无" }
  $varDir = Join-Path $targets[0] "prompts\variants"
  if (Test-Path $varDir) { "    提示词变体     : " + (@(Get-ChildItem $varDir -File).Count) + " 个" }
  if ($bad -eq 0) { Write-Host "DOCTOR-OK" -ForegroundColor Green; exit 0 }
  Write-Host "DOCTOR-FAIL（$bad 项异常）" -ForegroundColor Red
  exit 4
}

function Install-FromDir($srcDir) {
  $ver = (Get-Content (Join-Path $srcDir "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if (-not $ver) { Die "源目录缺少 package.json：$srcDir" }
  $srcSha = Get-Sha256 (Join-Path $srcDir "index.js")

  # 版本比对：已是最新版本时，只有 profile 也已经登记为 bundle 才跳过。
  $cur = ""
  $curPj = Join-Path $targets[0] "package.json"
  if (Test-Path $curPj) { try { $cur = (Get-Content $curPj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {} }
  $registered = $false
  $profilePj = Join-Path $profileDir "package.json"
  if (Test-Path $profilePj) {
    try {
      $profileJson = Get-Content $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
      $registered = @($profileJson.dsh.profile.bundles) -contains $Plugin
    } catch {}
  }
  Step "安装 v$ver（当前 v$($cur -replace '^$','未安装')）"
  if ($cur -eq $ver -and $registered -and -not $Force) { Ok "已是最新 v$ver 且 profile 已登记，跳过（要强制覆盖加 -Force）"; return }

  # 备份
  if (-not $NoBackup -and -not $DryRun) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $bdir = Join-Path $backupRoot $stamp
    foreach ($t in $targets) {
      if (Test-Path $t) {
        $rel = if ($t -like "*\plugins\*") { "plugins" } elseif ($t -like "*\profiles\*") { "profile-node_modules" } else { "node_modules" }
        $dest = Join-Path $bdir (Join-Path $rel $Plugin)
        Copy-TreeVerified $t $dest
      }
    }
    if (Test-Path $bdir) { Ok "已备份到 plugin-backups\$stamp" }
  }

  if ($DryRun) { Ok "DRY-RUN：将写入 $($targets.Count) 处，未落盘"; return }

  # 覆盖插件目录（逐文件复制并校验，避免递归拷贝漏文件）
  Copy-TreeVerified $srcDir $pluginDir
  $v = (Get-Content (Join-Path $pluginDir "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
  $s = Get-Sha256 (Join-Path $pluginDir "index.js")
  if ($v -ne $ver) { Die "回读失败：$pluginDir 的版本是 v$v，期望 v$ver" }
  if ($s -ne $srcSha) { Die "回读失败：$pluginDir 的 index.js 哈希不一致" }
  Ok "插件目录回读一致（v$ver / index.js $($srcSha.Substring(0,12))…）"

  # 用官方 dsh plugin 命令写入 profile 依赖、dsh.profile.bundles、pnpm 锁文件和 node_modules
  Invoke-DshPluginAdd $pluginDir
  Ensure-ProfileBundle
  $profilePj = Join-Path $profileDir "package.json"
  $profileJson = Get-Content $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
  if (@($profileJson.dsh.profile.bundles) -notcontains $Plugin) {
    Die "dsh plugin add 后 profile 的 dsh.profile.bundles 仍没有 $Plugin"
  }
  $installedDir = Join-Path $profileDir "node_modules\$Plugin"
  if (-not (Test-Path (Join-Path $installedDir "package.json"))) {
    Die "dsh plugin add 后 profile node_modules 中没有 $Plugin"
  }
  # pnpm 在同版本号重装时可能报 "Already up to date" 而跳过刷新本地 file: 目录副本；
  # 核对关键文件哈希，不一致时直接从 $pluginDir 同步到 node_modules（若非符号链接）。
  $stale = $false
  foreach ($relCheck in @("index.js", "client.js", "lib\host-patch\core.js", "lib\host-patch\desktop.js", "prompts\N2.md", "spoof-engine\index.js", "knowledge\index.json", "specialists\roster.json")) {
    $srcF = Join-Path $pluginDir $relCheck
    $dstF = Join-Path $installedDir $relCheck
    if (-not (Test-Path $dstF) -or ((Get-Sha256 $srcF) -ne (Get-Sha256 $dstF))) {
      $stale = $true
      break
    }
  }
  if ($stale) {
    $item = Get-Item -LiteralPath $installedDir -Force
    if (-not $item.LinkType) {
      Warn "检测到 pnpm 缓存未刷新同版本文件，正在同步最新插件文件到 profile node_modules…"
      Copy-TreeVerified $pluginDir $installedDir
    }
  }
  if (-not (Test-Path (Join-Path $installedDir "lib\host-patch\core.js"))) {
    Die "安装不完整：profile node_modules\$Plugin 缺少 lib\host-patch\core.js（请检查 package.json 的 files 字段）"
  }
  foreach ($relNeed in @("prompts\N2.md", "spoof-engine\index.js", "knowledge\index.json", "specialists\roster.json")) {
    if (-not (Test-Path (Join-Path $installedDir $relNeed))) {
      Die "安装不完整：profile node_modules\$Plugin 缺少 $relNeed（请检查 package.json 的 files 字段）"
    }
  }
  if ((Get-Sha256 (Join-Path $pluginDir "index.js")) -ne (Get-Sha256 (Join-Path $installedDir "index.js")) -or
      (Get-Sha256 (Join-Path $pluginDir "client.js")) -ne (Get-Sha256 (Join-Path $installedDir "client.js"))) {
    Die "校验失败：profile node_modules\$Plugin 中的文件与源码哈希不一致"
  }
  Ok "profile 已登记：dsh.profile.bundles + node_modules（含 lib/host-patch 与 prompts，哈希一致）+ pnpm 锁文件"
  Write-Host ""
  Write-Host "INSTALL-OK v$ver (was v$($cur -replace '^$','none'))" -ForegroundColor Green
  Step "REA MCP 运行时（可选，自动尝试）"
  try {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCmd) {
      & $nodeCmd.Source (Join-Path $pluginDir "tools\rea_bootstrap.mjs") --quiet
      if ($LASTEXITCODE -eq 0) { Ok "REA 运行时已就绪（dsh-genie 会自动注册 rea_* 工具）" }
      else { Warn "REA 未安装（不影响其他功能）；可稍后运行: node tools\rea_bootstrap.mjs" }
    } else { Warn "未找到 node，REA 跳过；安装 Node.js 后运行: node tools\rea_bootstrap.mjs" }
  } catch { Warn "REA 安装跳过：$($_.Exception.Message)" }
  Write-Host "下一步：启动 DeepSeek Harness（或运行 .\restart-dsh.ps1）→ 任意会话直接可用（默认全局注入）。"
}

# ---- 3. 回滚 ----
if ($Restore) {
  $bdir = Join-Path $backupRoot $Restore
  if (-not (Test-Path $bdir)) { Die "回滚点不存在：$bdir（先跑 -ListBackups）" }
  Step "回滚到 $Restore"
  $map = @{
    "plugins"             = Join-Path $DshHome "plugins\$Plugin"
    "node_modules"        = Join-Path $DshHome "node_modules\$Plugin"
    "profile-node_modules" = Join-Path $profileDir "node_modules\$Plugin"
  }
  $restored = 0
  foreach ($k in $map.Keys) {
    $src = Join-Path $bdir (Join-Path $k $Plugin)
    if (-not (Test-Path $src)) { continue }
    $t = $map[$k]
    Copy-TreeVerified $src $t
    $v = (Get-Content (Join-Path $t "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
    Ok "$k -> v$v"
    $restored++
  }
  if ($restored -eq 0) { Die "回滚点里没有本插件的内容：$bdir（结构不对，未做任何改动）" }
  Write-Host "RESTORE-OK $Restore" -ForegroundColor Green
  exit 0
}

# ---- 4. 拿安装包：本地目录优先，其次 -LocalZip，最后远端自动拉取（支持 irm ... | iex 一键安装） ----
$srcDir = ""
if (-not $LocalZip) {
  $scriptPath = $MyInvocation.MyCommand.Path
  $repoRoot = if ($scriptPath) { Split-Path -Parent $scriptPath } else { (Get-Location).ProviderPath }
  if ($repoRoot -and (Test-Path (Join-Path $repoRoot "package.json"))) {
    try {
      $pjName = (Get-Content (Join-Path $repoRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).name
      if ($pjName -eq $Plugin) {
        $srcDir = $repoRoot
        Step "从当前目录安装：$repoRoot"
      }
    } catch {}
  }
}
if ($srcDir) {
  Install-FromDir $srcDir
  exit 0
}

# ---- 5. -LocalZip 离线包 / 远端 main.zip 一键拉取 ----
$tmp = Join-Path $env:TEMP ("genn-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
try {
  $zip = ""
  if ($LocalZip) {
    if (-not (Test-Path $LocalZip)) { Die "zip 不存在：$LocalZip" }
    $zip = (Resolve-Path $LocalZip).Path
    Step "使用本地包 $zip"
  } else {
    $repo = if ($env:GEN4_REPO) { $env:GEN4_REPO } else { "lipan1122/-" }
    $url = "https://github.com/$repo/archive/refs/heads/main.zip"
    $zip = Join-Path $tmp "$Plugin-main.zip"
    Step "正在从 GitHub 下载最新版：$url"
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    Ok "下载完成"
  }
  Step "解压"
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $root = $null
  $candsPkg = @(Get-ChildItem $tmp -Recurse -File -Filter package.json -ErrorAction SilentlyContinue)
  foreach ($c in $candsPkg) {
    try {
      $pjMeta = Get-Content $c.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($pjMeta.name -eq $Plugin) { $root = Get-Item $c.DirectoryName; break }
    } catch {}
  }
  if (-not $root -and $candsPkg.Count -gt 0) {
    $root = Get-Item $candsPkg[0].DirectoryName
    Write-Host ("    [!] 未找到 name=$Plugin 的 package.json，退回第一个: " + $root.FullName) -ForegroundColor Yellow
  }
  if (-not $root) { Die "zip 结构异常：找不到含 package.json 的目录" }
  if (-not (Test-Path (Join-Path $root.FullName "index.js"))) { Die ("zip 结构异常：目录里没有 index.js（可能认错目录）：" + $root.FullName) }
  Install-FromDir $root.FullName
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
