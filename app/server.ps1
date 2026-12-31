# MPC Piano Roll - background watcher + local server. Never changes MPC projects (colour copy goes to a NEW file).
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

# znacznik kompilacji (do odswiezania starych okien) = data najnowszego pliku (kopiowanie zachowuje date zmiany)
function Get-AppVersion {
    (Get-ChildItem -LiteralPath $dir -File | Where-Object { ($_.Extension -in '.html', '.js', '.ps1') -or $_.Name -eq 'version.txt' } |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime.ToString('yyyy-MM-dd HH:mm')
}

# kolory zaproponowane przez skill (kolory.js proponuj) i stan kolorowania w tle
$proposalFile = Join-Path $env:USERPROFILE '.claude\skills\mpc-kolory\propozycja.json'
function Get-Proposal {
    if (-not (Test-Path -LiteralPath $proposalFile)) { return $null }
    try { $p = Get-Content -LiteralPath $proposalFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return $null }
    @{ id = Get-Id $p.project; time = $p.time; map = $p.map }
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
    @{ app = Get-AppVersion; colours = Get-Proposal; current = $cur; projects = $projects; mpc = [bool](Get-Process -Name 'MPC 3' -ErrorAction SilentlyContinue) }
}

function Send-Bytes($ctx, [byte[]]$bytes, [string]$type, [int]$code = 200) {
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = $type
    $ctx.Response.Headers['Cache-Control'] = 'no-store'
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.Close()
}

# --- skille: otwieraja interaktywne Claude Code, niczego nie robia same ---
# synchronizacja z claude.ai trzyma stare wydania wtyczek w folderach nazwa~g2, nazwa~g3;
# aktualne jest to z manifest.json (a gdy go brak: najwyzszy numer)
function Get-SkillFiles {
    foreach ($bucket in Get-ChildItem "$env:USERPROFILE\.claude\plugins\synced\*" -Directory -ErrorAction SilentlyContinue) {
        $current = @{}
        try {
            $manifest = Get-Content -LiteralPath (Join-Path $bucket.FullName 'manifest.json') -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
            foreach ($p in $manifest.plugins) { $current[$p.name] = if ($p.generation -gt 1) { "$($p.name)~g$($p.generation)" } else { $p.name } }
        } catch {
            Get-ChildItem -LiteralPath $bucket.FullName -Directory | Sort-Object { [int]($_.Name -replace '^.*~g|^\D.*$', '0') } |
                ForEach-Object { $current[($_.Name -replace '~g\d+$', '')] = $_.Name }
        }
        foreach ($folder in $current.Values) { Get-ChildItem (Join-Path $bucket.FullName "$folder\skills\*\SKILL.md") -ErrorAction SilentlyContinue }
    }
    Get-ChildItem "$env:USERPROFILE\.claude\skills\*\SKILL.md" -ErrorAction SilentlyContinue
}

function Get-Skills {
    Get-SkillFiles |
        Where-Object { $_.Directory.Name -match '^(mpc-|voice-leading)' } | ForEach-Object {
            $skill = $_.Directory.Name
            $plugin = $_.Directory.Parent.Parent.Name -replace '~g\d+$', ''
            $full = if ($_.FullName -like '*\plugins\synced\*') { "${plugin}:$skill" } else { $skill }   # wlasne skille bez prefiksu
            $desc = ''
            $line = Get-Content -LiteralPath $_.FullName -Encoding UTF8 -TotalCount 10 | Where-Object { $_ -match '^description:' } | Select-Object -First 1
            if ($line) { $desc = (($line -replace '^description:\s*', '').Trim('"', "'", ' ') -split '(?<=\.)\s')[0] }
            $title = ($skill -replace '^mpc-', '' -replace '-', ' ')
            @{ name = $full; title = $title.Substring(0, 1).ToUpper() + $title.Substring(1); description = $desc }
        }
}
function Find-Claude {
    $c = Get-Command claude.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    Get-ChildItem "$env:USERPROFILE\.vscode\extensions\anthropic.claude-code-*\resources\native-binary\claude.exe" -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
function Send-Text($ctx, [string]$text, [int]$code = 200) { Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes($text)) 'text/plain; charset=utf-8' $code }

# wersja w nazwie: duza-zmiana-poprawka (np. "Utwor v-36-1-0"); myslniki, bo MPC nie lubi kropek w nazwach; stare "v-36" to 1-36-0 (to byly kolejne zmiany, nie przebudowy).
# duza = przebudowa, zmiana = zamierzona zmiana w muzyce, poprawka = techniczna (to, czego nie da sie zrobic w MPC)
function Get-VersionName([string]$path, [string]$bump) {
    $folder = [IO.Path]::GetDirectoryName($path)
    $base = [IO.Path]::GetFileNameWithoutExtension($path) -replace '( (kolory|edycja)( \d+)?)+$', ''
    if ($base -match '^(.*(?<![A-Za-z])v-?)(\d+)(?:[.-](\d+))?(?:[.-](\d+))?(.*)$') {
        $prefix = $matches[1]; $suffix = [string]$matches[5]
        if ($null -ne $matches[4]) { $a = [int]$matches[2]; $b = [int]$matches[3]; $c = [int]$matches[4] }
        else { $a = 1; $b = [int]$matches[2]; $c = [int]$matches[3] }   # stara numeracja: v-36 albo v9-1
    } else { $prefix = "$base v-"; $a = 1; $b = 0; $c = 0; $suffix = '' }
    while ($true) {
        if ($bump -eq 'major') { $a++; $b = 0; $c = 0 } elseif ($bump -eq 'patch') { $c++ } else { $b++; $c = 0 }
        $names = @("$prefix$a-$b-$c$suffix")
        if ($a -eq 1 -and $c -eq 0) { $names += "$prefix$b$suffix" }   # stary plik "v-37" zajmuje numer 1-37-0
        $taken = $names | Where-Object { (Test-Path -LiteralPath (Join-Path $folder "$_.xpj")) -or (Test-Path -LiteralPath (Join-Path $folder "${_}_[ProjectData]")) }
        if (-not $taken) { return $names[0] }
    }
}

# kopia projektu jako nowa wersja; oryginal i istniejace pliki nie sa nadpisywane
# zapis w biezacym pliku na zyczenie uzytkownika; poprzednia zawartosc trafia do %LOCALAPPDATA%\MPCPianoRoll\backup
function Save-InPlace([string]$path, [IO.Stream]$body, [string]$mtime) {
    $now = [long]((Get-Item -LiteralPath $path).LastWriteTimeUtc - [datetime]'1970-01-01').TotalMilliseconds
    if ([string]$now -ne $mtime) { return 'zmieniony' }   # MPC zapisal w miedzyczasie: nie nadpisujemy
    $backup = Join-Path $env:LOCALAPPDATA 'MPCPianoRoll\backup'
    New-Item -ItemType Directory -Force -Path $backup | Out-Null
    $stamp = Get-Date -Format 'yyyy-MM-dd HH-mm-ss-fff'
    Copy-Item -LiteralPath $path -Destination (Join-Path $backup "$([IO.Path]::GetFileNameWithoutExtension($path)) $stamp.xpj")
    $temp = "$path.tmp"
    $fs = [IO.File]::Open($temp, 'Create', 'Write')
    try { $body.CopyTo($fs) } finally { $fs.Dispose() }
    [IO.File]::Replace($temp, $path, [NullString]::Value)
    'ok'
}

# dane z aplikacji dla skilla (brzmiace wysokosci, akordy, zaznaczenie); poza AppData, bo aplikacja Claude ze Store ja przekierowuje
function Save-Context([string]$path, [IO.Stream]$body) {
    $text = (New-Object IO.StreamReader($body, [Text.Encoding]::UTF8)).ReadToEnd()
    if (-not $text) { return '' }
    $folder = Join-Path $env:USERPROFILE 'MPCPianoRoll\kontekst'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $file = Join-Path $folder "$([IO.Path]::GetFileNameWithoutExtension($path)).md"
    [IO.File]::WriteAllText($file, $text, (New-Object Text.UTF8Encoding($false)))
    $file
}

function Save-Copy([string]$path, [IO.Stream]$body, [string]$bump) {
    if (@('major', 'minor', 'patch') -notcontains $bump) { $bump = 'minor' }
    $folder = [IO.Path]::GetDirectoryName($path); $base = [IO.Path]::GetFileNameWithoutExtension($path)
    $name = Get-VersionName $path $bump
    $target = Join-Path $folder "$name.xpj"; $data = Join-Path $folder "${name}_[ProjectData]"
    $source = Join-Path $folder "${base}_[ProjectData]"
    if (Test-Path -LiteralPath $source) { Copy-Item -LiteralPath $source -Destination $data -Recurse }
    $fs = [IO.File]::Open($target, 'CreateNew', 'Write')
    try { $body.CopyTo($fs) } finally { $fs.Dispose() }
    # data oryginalu: kopia nie ma udawac swiezego zapisu z MPC
    (Get-Item -LiteralPath $target).LastWriteTimeUtc = (Get-Item -LiteralPath $path).LastWriteTimeUtc
    $name
}

function Invoke-Post($ctx) {
    # tylko wlasne okno: naglowek X-MPC wymusza preflight, ktorego obce strony nie przejda
    $origin = $ctx.Request.Headers['Origin']
    if ($ctx.Request.Headers['X-MPC'] -ne '1' -or ($origin -and $origin -ne $url.TrimEnd('/'))) { Send-Text $ctx 'odmowa' 403; return }
    $path = $script:ids[[string]$ctx.Request.QueryString['id']]
    if (-not $path) { Send-Text $ctx 'nie znam tego projektu' 404; return }
    switch ($ctx.Request.Url.AbsolutePath) {
        '/save' { Send-Text $ctx (Save-InPlace $path $ctx.Request.InputStream ([string]$ctx.Request.QueryString['mtime'])) }
        '/copy' { Send-Text $ctx (Save-Copy $path $ctx.Request.InputStream ([string]$ctx.Request.QueryString['bump'])) }
        '/skill' {
            $name = [string]$ctx.Request.QueryString['name']
            if (-not (Get-Skills | Where-Object { $_.name -eq $name })) { Send-Text $ctx 'nie ma takiego skilla' 404; return }
            $desktop = [string]$ctx.Request.QueryString['where'] -ne 'terminal'
            $context = Save-Context $path $ctx.Request.InputStream
            # skille powstaly w Cowork, wiec mowimy im, gdzie teraz dzialaja (bez cudzyslowow w tresci)
            $note = $(if ($name -eq 'mpc-kolory') { 'Uruchomienie z aplikacji MPC Piano Roll: kolory pokaz w niej komenda proponuj. ' }) + 'Dzialasz w Claude Code na tym komputerze, nie w Cowork: zamiast narzedzi device_* czytaj i zapisuj pliki bezposrednio. ' +
                'Zapis, wczytanie i eksport w MPC (takze osobne tracki do pomiaru) rob sam, jesli masz narzedzia sterowania ekranem; w przeciwnym razie popros o to uzytkownika. Kodu aplikacji MPC Piano Roll (F:\MPC Tools\MPC Piano Roll) nie zmieniaj bez wyraznej zgody uzytkownika: potrzebna zmiane opisz i zapytaj. ' +
                'Zanim cokolwiek zmienisz, dopytaj po polsku o to, czego brakuje (tracki, sekwencja, styl, zakres). ' +
                'Oryginalu nie nadpisuj, zapisz nowa wersje z wlasnym folderem ProjectData. ' +
                'Nazwa wersji ma trzy liczby, np. v-36-1-0 rozdzielone myslnikami, bez kropek (stare v-36 to 1-36-0): pierwsza rosnie przy duzej przebudowie, ' +
                'druga przy zamierzonej zmianie w muzyce (nowy track, edycja nut, brzmienia, aranzu), trzecia przy poprawce technicznej ' +
                '(to, czego uzytkownik nie moze zrobic sam w MPC, np. kolory lub naprawa pliku). Nizsze liczby zeruj, nie zajmuj istniejacej nazwy, ' +
                'w razie watpliwosci zapytaj.'
            if ($context) { $note = "Najpierw przeczytaj plik $context - aplikacja podaje tam brzmiace wysokosci (oktawy) wszystkich glosow, akordy, pady perkusji i zaznaczone nuty; przyjmij je i nie pytaj o to, co tam jest. " + $note }
            if ($desktop) {
                # aplikacja Claude na pulpicie: link wpisuje polecenie w pole, wysyla je uzytkownik; modelu link nie przyjmuje
                Start-Process ("claude://code/new?q=$([uri]::EscapeDataString("/$name Projekt: $path . $note"))" +
                    "&folder=$([uri]::EscapeDataString([IO.Path]::GetDirectoryName($path)))")
                Send-Text $ctx 'ok'; return
            }
            $claude = Find-Claude
            if (-not $claude) { Send-Text $ctx 'nie znalazlem Claude Code' 500; return }
            $model = [string]$ctx.Request.QueryString['model']   # tylko znane nazwy; pusto = ustawienie Claude Code
            $flag = if (@('fable', 'opus', 'sonnet', 'haiku') -ccontains $model) { " --model $model" } else { '' }
            Start-Process -FilePath $claude -ArgumentList "`"/$name Projekt: $path . $note`"$flag" -WorkingDirectory ([IO.Path]::GetDirectoryName($path))
            Send-Text $ctx 'ok'
        }
        default { Send-Text $ctx 'nie ma' 404 }
    }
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
            if ($ctx.Request.HttpMethod -eq 'POST') { Invoke-Post $ctx }
            else { switch ($ctx.Request.Url.AbsolutePath) {
                '/' { Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText((Join-Path $dir 'index.html'), [Text.Encoding]::UTF8).Replace('__APP_VERSION__', (Get-AppVersion)).Replace('__VERSION__', [IO.File]::ReadAllText((Join-Path $dir 'version.txt')).Trim()))) 'text/html; charset=utf-8' }
                { $_ -in '/music.js', '/player.js', '/editor.js', '/context.js' } { Send-Bytes $ctx ([IO.File]::ReadAllBytes((Join-Path $dir $_.TrimStart('/')))) 'text/javascript; charset=utf-8' }
                '/skills' { Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject @(Get-Skills) -Compress))) 'application/json; charset=utf-8' }
                '/sample' {
                    # tylko pliki wav z folderu ProjectData danego projektu
                    $path = $script:ids[[string]$ctx.Request.QueryString['id']]
                    $file = [IO.Path]::GetFileName([string]$ctx.Request.QueryString['file'])
                    $full = if ($path -and $file -like '*.wav') { Join-Path ($path -replace '\.xpj$', '_[ProjectData]') $file }
                    if ($full -and (Test-Path -LiteralPath $full -PathType Leaf)) { Send-Bytes $ctx ([IO.File]::ReadAllBytes($full)) 'audio/wav' }
                    else { Send-Bytes $ctx ([byte[]]@()) 'text/plain' 404 }
                }
                '/versions' {
                    $path = $script:ids[[string]$ctx.Request.QueryString['id']]
                    if ($path) {
                        $v = @{ major = Get-VersionName $path 'major'; minor = Get-VersionName $path 'minor'; patch = Get-VersionName $path 'patch' }
                        Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $v -Compress))) 'application/json; charset=utf-8'
                    } else { Send-Bytes $ctx ([byte[]]@()) 'text/plain' 404 }
                }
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
            } }
        } catch { try { $ctx.Response.Abort() } catch { } }
    }
    # open the window once each time MPC 3 starts
    $running = [bool](Get-Process -Name 'MPC 3' -ErrorAction SilentlyContinue)
    if ($running -and -not $wasRunning) { Show-Window }
    $wasRunning = $running
}
