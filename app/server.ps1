# MPC Piano Roll - background watcher + local server. Only READS MPC files.
param([switch]$Open, [switch]$NoBrowser, [int]$Port = 47333,
      [string]$Settings = "$env:APPDATA\Akai\MPC 3\MPC 3.settings")
$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$url = "http://localhost:$Port/"
$profileDir = Join-Path $dir 'browser-profile'

function Show-Window {
    if ($NoBrowser) { return }
    $exe = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
             "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
             "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($exe) {
        Start-Process $exe -ArgumentList "--app=$url", "--user-data-dir=`"$profileDir`"", '--no-first-run', '--no-default-browser-check', '--window-size=1500,850'
    } else { Start-Process $url }
}

$new = $false
$mutex = New-Object System.Threading.Mutex($true, "MpcPianoRoll$Port", [ref]$new)
if (-not $new) { if ($Open) { Show-Window }; exit }

$stateFile = Join-Path $dir 'state.txt'
$script:current = ''; $script:recent1 = ''; $script:newest = [long]0
if (Test-Path -LiteralPath $stateFile) {
    $s = @(Get-Content -LiteralPath $stateFile -Encoding UTF8)
    if ($s.Count -ge 3) { $script:current = $s[0]; $script:recent1 = $s[1]; $script:newest = [long]$s[2] }
}
$script:ids = @{}

function Get-Id([string]$path) {
    $md5 = [System.Security.Cryptography.MD5]::Create()
    -join ($md5.ComputeHash([Text.Encoding]::UTF8.GetBytes($path.ToLower())) | ForEach-Object { $_.ToString('x2') })
}

function Find-Xpj([string]$root, [int]$depth) {
    try {
        $d = New-Object System.IO.DirectoryInfo($root)
        $d.GetFiles('*.xpj')
        if ($depth -gt 0) {
            foreach ($sub in $d.GetDirectories()) {
                if ($sub.Name -notlike '*ProjectData*') { Find-Xpj $sub.FullName ($depth - 1) }
            }
        }
    } catch { }
}

function Get-State {
    $recent = @(); $folders = @()
    try {
        $xml = [xml](Get-Content -LiteralPath $Settings -Raw -Encoding UTF8)
        $vals = @($xml.PROPERTIES.VALUE)
        $recent = @($vals | Where-Object { $_.name -match '^recentProject\d+$' } |
            Sort-Object { [int]($_.name -replace '\D', '') } | ForEach-Object { $_.val })
        $folders = @($vals | Where-Object { $_.name -match '^folder\d$' } | ForEach-Object { $_.val })
    } catch { }
    $roots = @()
    foreach ($r in $recent) { $p = [IO.Path]::GetDirectoryName($r); if ($p) { $roots += $p; $roots += [IO.Path]::GetDirectoryName($p) } }
    $roots += $folders
    if ($script:current) { $roots += [IO.Path]::GetDirectoryName($script:current) }
    $skip = @($env:USERPROFILE, $env:ProgramData, $env:SystemDrive)
    $roots = $roots | Where-Object {
        $r = $_
        $r -and $r.Length -gt 3 -and -not ($skip | Where-Object { $_ -and ($r.TrimEnd('\') -ieq $_) }) -and
        -not ($env:ProgramData -and $r -like "$env:ProgramData*") -and (Test-Path -LiteralPath $r)
    } | Sort-Object -Unique

    $files = @{}
    foreach ($r in $roots) { foreach ($f in (Find-Xpj $r 2)) { $files[$f.FullName.ToLower()] = $f } }
    foreach ($r in $recent) {
        if ((Test-Path -LiteralPath $r) -and -not $files.ContainsKey($r.ToLower())) { $files[$r.ToLower()] = Get-Item -LiteralPath $r }
    }
    $sorted = @($files.Values | Sort-Object LastWriteTimeUtc -Descending)

    $first = if ($recent.Count) { $recent[0] } else { '' }
    $top = if ($sorted.Count) { $sorted[0] } else { $null }
    $topTime = if ($top) { $top.LastWriteTimeUtc.Ticks } else { [long]0 }
    if ($script:recent1 -and $first -and ($first -ne $script:recent1)) { $script:current = $first }   # project loaded
    if ($topTime -gt $script:newest) { $script:current = $top.FullName; $script:newest = $topTime }   # project saved
    if (-not $script:current -or -not (Test-Path -LiteralPath $script:current)) { if ($top) { $script:current = $top.FullName } }
    if ($first) { $script:recent1 = $first }
    Set-Content -LiteralPath $stateFile -Value @($script:current, $script:recent1, $script:newest) -Encoding UTF8

    $list = @($sorted | Select-Object -First 30)
    if ($script:current -and -not ($list | Where-Object { $_.FullName -ieq $script:current }) -and (Test-Path -LiteralPath $script:current)) {
        $list += Get-Item -LiteralPath $script:current
    }
    $script:ids = @{}
    $projects = @(foreach ($f in $list) {
        $id = Get-Id $f.FullName; $script:ids[$id] = $f.FullName
        @{ id = $id; name = $f.BaseName
           mtime = [long]($f.LastWriteTimeUtc - [datetime]'1970-01-01').TotalMilliseconds }
    })
    $cur = if ($script:current) { Get-Id $script:current } else { '' }
    @{ current = $cur; projects = $projects; mpc = [bool](Get-Process -Name 'MPC 3' -ErrorAction SilentlyContinue) }
}

function Send-Bytes($ctx, [byte[]]$bytes, [string]$type, [int]$code = 200) {
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = $type
    $ctx.Response.Headers['Cache-Control'] = 'no-store'
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.Close()
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
$listener.Start()
$wasRunning = $false
if ($Open) { Show-Window; $wasRunning = [bool](Get-Process -Name 'MPC 3' -ErrorAction SilentlyContinue) }
$pending = $listener.GetContextAsync()
while ($true) {
    if ($pending.Wait(1000)) {
        $ctx = $pending.Result
        $pending = $listener.GetContextAsync()
        try {
            switch ($ctx.Request.Url.AbsolutePath) {
                '/' { Send-Bytes $ctx ([IO.File]::ReadAllBytes((Join-Path $dir 'index.html'))) 'text/html; charset=utf-8' }
                '/state' { Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes((Get-State | ConvertTo-Json -Depth 4 -Compress))) 'application/json' }
                '/project' {
                    $path = $script:ids[[string]$ctx.Request.QueryString['id']]
                    if ($path) {
                        $fs = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite, Delete')
                        try { $ms = New-Object IO.MemoryStream; $fs.CopyTo($ms) } finally { $fs.Dispose() }
                        Send-Bytes $ctx $ms.ToArray() 'application/octet-stream'
                    } else { Send-Bytes $ctx ([byte[]]@()) 'text/plain' 404 }
                }
                default { Send-Bytes $ctx ([byte[]]@()) 'text/plain' 404 }
            }
        } catch { try { $ctx.Response.Abort() } catch { } }
    }
    # open the window once each time MPC 3 starts
    $running = [bool](Get-Process -Name 'MPC 3' -ErrorAction SilentlyContinue)
    if ($running -and -not $wasRunning) { Show-Window }
    $wasRunning = $running
}
