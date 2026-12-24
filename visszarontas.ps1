# DM Screen – visszarontásos próba: tényleg elkapják-e a tesztek a hibát? (TERV-munkarend.md)
# A munkafa ideiglenes másolatain dolgozik (%TEMP%): a valódi fájlokhoz és a legutóbbi teszteredményhez nem nyúl.
# Használat:  .\visszarontas.ps1 -Csoport "Zsákmány"     az új tesztek a régi (HEAD szerinti) kóddal; -Szuro is adható
#             .\visszarontas.ps1 -Alap origin/main       a régi kód az élő változat (több commitból álló lépésnél)
#             .\visszarontas.ps1 -Lista probak.json      célzott elrontások; a fájl egy UTF-8 JSON-lista:
#               [{"nev": "…", "fajl": "js/lap/lap-dobas.js", "mit": "eredeti szöveg", "mire": "elrontott", "csoport": "…", "szuro": "…"}]
# Előbb elrontás nélkül is lefuttatja a kiválasztott teszteket. Egyszerre legfeljebb 2 futás megy (a gép 4 processzoros).
# Kilépési kód: 0 = minden próbát elkaptak a tesztek; 1 = van, amit nem; 2 = nem értékelhető (hibás kiindulás, rossz lista, el sem induló oldal).
param([string]$Csoport, [string]$Szuro, [string]$Alap = 'HEAD', [string]$Lista)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
. (Join-Path $root 'tests\ujjlenyomat.ps1')
. (Join-Path $root 'tests\folyamat.ps1')
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$git = Get-DmGit
$EGYSZERRE = 2
$script:mappak = New-Object Collections.ArrayList
$script:futok = New-Object Collections.ArrayList

function Baj([string]$s) { Write-Host $s -ForegroundColor Red; exit 2 }
# git-parancs, a kimenete sorokban; a stderr figyelmeztetései (pl. sorvégek) nem számítanak hibának
function Git-Sorok([string[]]$a) {
  $ErrorActionPreference = 'Continue'
  $ki = @(& $git -C $root -c core.quotepath=false -c core.safecrlf=false @a 2>$null)
  if ($LASTEXITCODE -ne 0) { throw "A git nem futott le: $($a -join ' ')" }
  $ki
}
function Uj-Masolat {
  $d = Join-Path ([IO.Path]::GetTempPath()) ('dmscreen-vissza-' + [Guid]::NewGuid().ToString('N'))
  [void][IO.Directory]::CreateDirectory($d); [void]$script:mappak.Add($d)
  foreach ($f in $script:fajlok) {
    $cel = Join-Path $d $f
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($cel)); [IO.File]::Copy((Join-Path $root $f), $cel)
  }
  $d
}
# a próbákat legfeljebb kettesével futtatja; mindegyikhez beírja az eredményt (E)
function Futtat($probak) {
  $sor = New-Object Collections.Queue (, @($probak))
  while ($sor.Count -or $script:futok.Count) {
    while ($sor.Count -and $script:futok.Count -lt $EGYSZERRE) {
      $x = $sor.Dequeue()
      $x.F = Start-DmFolyamat (Join-Path $x.Mappa 'teszt.ps1') @{ Csoport = $x.Csoport; Szuro = $x.Szuro }
      [void]$script:futok.Add($x)
    }
    $kesz = $script:futok | Where-Object { $_.F.P.HasExited -or $_.F.Ora.Elapsed.TotalMinutes -gt 6 } | Select-Object -First 1
    if (-not $kesz) { Start-Sleep -Milliseconds 200; continue }
    $kesz.E = Wait-DmFolyamat $kesz.F
    $script:futok.Remove($kesz)
  }
}
# a másolatba egy ellenőrző tesztet tesz: ha az elrontott fájl szintaxishibás, minden teszt elbukna, és az nem a tesztek érdeme
$SZINTAXIS = '[szintaxis] a visszarontott fájl betölthető'
function Szintaxis-Teszt($d, $f) {
  $js = "describe(CSOPORT + ' [visszarontas]', () => test(SZURO + ' $SZINTAXIS', async () => { new Function(await (await fetch('../$f')).text()); }));"
  [IO.File]::WriteAllText((Join-Path $d 'tests\csoportok\99-szintaxis.js'), $js, (New-Object Text.UTF8Encoding $false))
  $o = Join-Path $d 'tests\index.html'; $h = [IO.File]::ReadAllText($o, [Text.Encoding]::UTF8); $jel = '<script src="indit.js">'
  if (-not $h.Contains($jel)) { throw 'A tests\index.html-ben nincs indit.js sor.' }
  [IO.File]::WriteAllText($o, $h.Replace($jel, '<script src="csoportok/99-szintaxis.js"></script>' + "`n" + $jel), (New-Object Text.UTF8Encoding $false))
}
function Proba($nev, $mappa, $csoport, $szuro) { [pscustomobject]@{ Nev = $nev; Mappa = $mappa; Csoport = [string]$csoport; Szuro = [string]$szuro; F = $null; E = $null } }
function Bukott($e) { @($e.Szoveg -split "`r?`n" | Where-Object { $_ -like 'HIBA  *' } | ForEach-Object { $_.Substring(6).Trim() }) }
function Sikeres($e) { @($e.Szoveg -split "`r?`n" | Where-Object { $_ -like 'OK    *' } | ForEach-Object { $_.Substring(6).Trim() }) }
# a futtató a tesztek előtt elakadt (pl. az app el sem indult): ez nem a tesztek érdeme (tests\indit.js)
function Elakadt($e) { [bool]($e.Szoveg -match '(?m)^HIBA\s+a tesztfuttatás elakadt') }
function Vege($e) { ($e.Szoveg -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 4) -join "`n    " }
# a kiindulás: elrontás nélkül minden kiválasztott tesztnek át kell mennie
function Kiindulas-Rendben($p) {
  if ($p.E.Kod -eq 0) { return $true }
  Write-Host "A kiválasztott tesztek elrontás nélkül sem mennek át (csoport: '$($p.Csoport)', szűrő: '$($p.Szuro)'), ezért a próba nem értékelhető:" -ForegroundColor Red
  $b = Bukott $p.E
  if ($b.Count) { $b | ForEach-Object { Write-Host "    $_" } } else { Write-Host "    $(Vege $p.E)" }
  $false
}

$ora = [Diagnostics.Stopwatch]::StartNew()
try {
  # követett + új, nem git-ignorált fájlok: a privát jegyzet és az adatok\ nem kerül a másolatba
  $script:fajlok = @(Git-Sorok @('ls-files', '-co', '--exclude-standard') | Sort-Object -Unique | Where-Object { [IO.File]::Exists((Join-Path $root $_)) })
  if ($script:fajlok.Count -lt 10) { Baj 'Nem sikerült a fájllista (git ls-files).' }

  if ($Lista) {
    # ---------- listás mód ----------
    if (-not (Test-Path -LiteralPath $Lista)) { Baj "Nincs ilyen fájl: $Lista" }
    try { $j = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $Lista).ProviderPath, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { Baj "A lista nem érvényes JSON: $_" }
    $elemek = @($j | ForEach-Object { $_ })
    if (-not $elemek.Count) { Baj 'A lista üres.' }
    $probak = @()
    foreach ($x in $elemek) {
      $nev = if ($x.nev) { $x.nev } else { "$($x.fajl): $($x.mit)" }
      $f = ([string]$x.fajl).Replace('\', '/')
      if ($script:fajlok -cnotcontains $f) { Baj "$nev – nincs ilyen fájl a projektben: $f" }
      if (-not $x.mit -or $null -eq $x.mire -or $x.mit -ceq $x.mire) { Baj "$nev – kell a mit és a tőle különböző mire." }
      $b = [IO.File]::ReadAllBytes((Join-Path $root $f))
      $bom = $b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF
      $t = [IO.File]::ReadAllText((Join-Path $root $f), [Text.Encoding]::UTF8)
      $mit = ([string]$x.mit).Replace("`r`n", "`n"); $mire = ([string]$x.mire).Replace("`r`n", "`n")
      if ($t.Contains("`r`n")) { $mit = $mit.Replace("`n", "`r`n"); $mire = $mire.Replace("`n", "`r`n") }
      $elso = $t.IndexOf($mit, [StringComparison]::Ordinal)
      if ($elso -lt 0) { Baj "$nev – a mit szövege nincs benne a fájlban ($f)." }
      if ($t.IndexOf($mit, $elso + 1, [StringComparison]::Ordinal) -ge 0) { Baj "$nev – a mit szövege többször is szerepel ($f), adj meg hosszabb részletet." }
      $d = Uj-Masolat
      [IO.File]::WriteAllText((Join-Path $d $f), $t.Substring(0, $elso) + $mire + $t.Substring($elso + $mit.Length), (New-Object Text.UTF8Encoding $bom))
      if ($f -like '*.js') { Szintaxis-Teszt $d $f }
      $cs = if ($x.csoport) { $x.csoport } else { $Csoport }; $sz = if ($x.szuro) { $x.szuro } else { $Szuro }
      $probak += Proba $nev $d $cs $sz
    }
    $tiszta = Uj-Masolat
    $alapok = @($probak | Group-Object { "$($_.Csoport)|$($_.Szuro)" } | ForEach-Object { Proba 'kiindulás' $tiszta $_.Group[0].Csoport $_.Group[0].Szuro })
    Futtat $alapok
    $jo = $true; foreach ($p in $alapok) { if (-not (Kiindulas-Rendben $p)) { $jo = $false } }
    if (-not $jo) { exit 2 }
    Futtat $probak
    $nemKapta = 0; $nemErt = 0
    foreach ($p in $probak) {
      $b = @(Bukott $p.E)
      $ok = @(Sikeres $p.E | Where-Object { -not $_.EndsWith($SZINTAXIS, [StringComparison]::Ordinal) })
      if (Elakadt $p.E) { Write-Host "NEM ÉRTÉKELHETŐ $($p.Nev) – az app az elrontás után el sem indult, a tesztek nem futottak`n    $(Vege $p.E)" -ForegroundColor Yellow; $nemErt++; continue }
      if ($b | Where-Object { $_.EndsWith($SZINTAXIS, [StringComparison]::Ordinal) }) { Write-Host "NEM ÉRTÉKELHETŐ $($p.Nev) – az elrontás szintaxishibás, a fájl be sem töltődik" -ForegroundColor Yellow; $nemErt++; continue }
      if ($p.E.Kod -eq 1 -and $b.Count) { Write-Host "ELKAPTA        $($p.Nev) – $($b.Count) teszt bukott: $($b[0])$(if (-not $ok.Count -and $b.Count -gt 2) { ' (minden kiválasztott teszt bukott: nézd meg, betöltődik-e az oldal)' })" -ForegroundColor Green }
      elseif ($p.E.Kod -eq 0) { Write-Host "NEM KAPTA EL   $($p.Nev) – minden kiválasztott teszt átment" -ForegroundColor Red; $nemKapta++ }
      else { Write-Host "NEM ÉRTÉKELHETŐ $($p.Nev) (kód: $($p.E.Kod))`n    $(Vege $p.E)" -ForegroundColor Yellow; $nemErt++ }
    }
    Write-Host ('VISSZARONTÁS: {0} próba, {1} nem kapta el, {2} nem értékelhető ({3:N0} mp).' -f $probak.Count, $nemKapta, $nemErt, $ora.Elapsed.TotalSeconds) -ForegroundColor Cyan
    if ($nemErt) { exit 2 } elseif ($nemKapta) { exit 1 } else { exit 0 }
  }

  # ---------- egyszerű mód: az új tesztek a régi kóddal ----------
  # csak létező commit vagy ág lehet az alap
  if ($Alap.StartsWith('-')) { Baj "Nincs ilyen alap: $Alap" }
  try { [void](Git-Sorok @('rev-parse', '--verify', '--quiet', "$Alap^{commit}")) } catch { Baj "Nincs ilyen alap: $Alap" }
  $kodE = { param($f) $f -match '\.(js|html|css)$' -and $f -notlike 'tests/*' }   # amit a böngészős tesztek látnak
  $valt = @(Git-Sorok @('diff', '--no-renames', '--name-status', $Alap, '--') | ForEach-Object { $r = $_ -split "`t", 2; [pscustomobject]@{ All = $r[0]; F = $r[1] } } | Where-Object { & $kodE $_.F })
  $ujak = @(Git-Sorok @('ls-files', '-o', '--exclude-standard') | Where-Object { & $kodE $_ })
  $torlendo = @($valt | Where-Object { $_.All -eq 'A' } | ForEach-Object F) + $ujak
  $vissza = @($valt | Where-Object { $_.All -ne 'A' } | ForEach-Object F)
  if (-not ($torlendo.Count + $vissza.Count)) { Baj "Nincs visszavonható kódváltozás ($Alap óta) a tests\ mappán kívül." }

  # az új (hozzáadott vagy átírt nevű) tesztek nevei a tests\ változásából
  $sorok = @(Git-Sorok @('diff', '-U0', '--no-color', $Alap, '--', 'tests/csoportok') | Where-Object { $_.StartsWith('+') -and -not $_.StartsWith('+++') } | ForEach-Object { $_.Substring(1) })
  foreach ($f in @(Git-Sorok @('ls-files', '-o', '--exclude-standard', '--', 'tests/csoportok'))) { $sorok += [IO.File]::ReadAllLines((Join-Path $root $f), [Text.Encoding]::UTF8) }
  $ujTesztek = @(foreach ($s in $sorok) {
    $m = [regex]::Match($s, '^\s*k?test\(\s*([''"`])((?:\\.|(?!\1).)*)\1')
    if ($m.Success) { [regex]::Replace($m.Groups[2].Value, '\\(.)', '$1') }
  })

  $most = Uj-Masolat; $regi = Uj-Masolat
  foreach ($f in $torlendo) { [IO.File]::Delete((Join-Path $regi $f)) }
  if ($vissza.Count) {
    # git archive: a fájlok bájtjai a PowerShell szövegkezelése nélkül kerülnek a másolatba
    $zip = Join-Path $regi '__regi.zip'
    [void](Git-Sorok (@('archive', '--format=zip', '-o', $zip, $Alap, '--') + $vissza))
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $z = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
      foreach ($e in $z.Entries) {
        if (-not $e.Name) { continue }
        $cel = Join-Path $regi $e.FullName; [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($cel))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $cel, $true)
      }
    } finally { $z.Dispose() }
    [IO.File]::Delete($zip)
  }

  $a = Proba 'most' $most $Csoport $Szuro; $r = Proba 'régi kód' $regi $Csoport $Szuro
  Futtat @($a, $r)
  if (-not (Kiindulas-Rendben $a)) { exit 2 }
  Write-Host "A régi ($Alap szerinti) kóddal, $($vissza.Count + $torlendo.Count) kódfájl visszavonva:" -ForegroundColor Cyan
  if ($r.E.Kod -notin 0, 1 -or (Elakadt $r.E)) { Write-Host "NEM ÉRTÉKELHETŐ: a tesztoldal a régi kóddal nem futott végig – használd a -Lista módot.`n    $(Vege $r.E)" -ForegroundColor Yellow; exit 2 }
  $b = @(Bukott $r.E); $ok = @(Sikeres $r.E)
  $nemKapta = 0; $lattam = 0; $kimaradt = 0
  foreach ($n in $ujTesztek) {
    $veg = " › $n"
    if ($b | Where-Object { $_.EndsWith($veg, [StringComparison]::Ordinal) }) { Write-Host "ELKAPTA        $n" -ForegroundColor Green; $lattam++ }
    elseif ($ok | Where-Object { $_.EndsWith($veg, [StringComparison]::Ordinal) }) { Write-Host "NEM KAPTA EL   $n – a régi kóddal is átmegy" -ForegroundColor Red; $nemKapta++; $lattam++ }
    else { Write-Host "NEM FUTOTT     $n (a szűrőn kívül van, online teszt, vagy a neve változót tartalmaz)" -ForegroundColor Yellow; $kimaradt++ }
  }
  $regiBukott = @($b | Where-Object { $x = $_; -not ($ujTesztek | Where-Object { $x.EndsWith(" › $_", [StringComparison]::Ordinal) }) })
  $regiOk = @($ok | Where-Object { $x = $_; -not ($ujTesztek | Where-Object { $x.EndsWith(" › $_", [StringComparison]::Ordinal) }) })
  if ($regiBukott.Count -gt 2 -and -not $regiOk.Count) { Write-Host 'NEM ÉRTÉKELHETŐ: a régi kóddal a korábbi tesztek is mind elbuktak (az oldal valószínűleg be sem töltődik) – használd a -Lista módot.' -ForegroundColor Yellow; exit 2 }
  if ($regiBukott.Count) { Write-Host "Más, nem új teszt is elbukott a régi kóddal: $($regiBukott.Count)"; $regiBukott | Select-Object -First 5 | ForEach-Object { Write-Host "    $_" } }
  Write-Host ('VISSZARONTÁS: {0} új teszt futott, {1} nem kapta el, {2} új teszt kimaradt ({3:N0} mp).' -f $lattam, $nemKapta, $kimaradt, $ora.Elapsed.TotalSeconds) -ForegroundColor Cyan
  if ($nemKapta) { exit 1 }
  if ($kimaradt -and -not $lattam) { Write-Host 'NEM ÉRTÉKELHETŐ: egyetlen új teszt sem futott – bővítsd a szűrőt.' -ForegroundColor Yellow; exit 2 }
  if (-not $lattam -and -not $b.Count) { Write-Host 'Egy teszt sem bukott el, és új tesztet sem találtam: a változást semmi nem védi.' -ForegroundColor Red; exit 1 }
  exit 0
}
catch { Baj "A visszarontás megszakadt: $_" }
finally {
  foreach ($x in @($script:futok)) { Stop-DmFolyamat $x.F; foreach ($f in $x.F.Ki, "$($x.F.Ki).err") { try { [IO.File]::Delete($f) } catch { } } }
  # csak a saját, ebben a futásban létrehozott mappák
  foreach ($d in $script:mappak) { for ($i = 0; $i -lt 10 -and [IO.Directory]::Exists($d); $i++) { try { [IO.Directory]::Delete($d, $true) } catch { Start-Sleep -Milliseconds 200 } }; if ([IO.Directory]::Exists($d)) { Write-Host "Nem sikerült törölni az ideiglenes mappát: $d" -ForegroundColor Yellow } }
}
