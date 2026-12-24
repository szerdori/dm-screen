# DM Screen – lépészárás: a teljes teszt és a gépi előellenőrzés egyszerre, közös összefoglalóval (TERV-munkarend.md)
# Használat:  .\lepeszaras.ps1                    a nem commitolt változásra
#             .\lepeszaras.ps1 -Alap origin/main  az élő változathoz képest (több commitból álló lépésnél)
# Nem commitol és nem tölt fel. Ha pontosan erre az állapotra már van friss, hibátlan teljes futás, a tesztet nem ismétli.
# Átadócsomag az ellenorzo ügynöknek: .git\dmscreen-atado.txt (összefoglaló, változás, új fájlok) – a .git mappából nem kerülhet a tárolóba.
# Kilépési kód: 0 = rendben; 1 = bukott teszt vagy HIBA; 2 = valamelyik rész nem futott le, vagy közben változott egy fájl.
param([string]$Alap = 'HEAD')

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
. (Join-Path $root 'tests\ujjlenyomat.ps1')
. (Join-Path $root 'tests\folyamat.ps1')
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$git = Get-DmGit
$ora = [Diagnostics.Stopwatch]::StartNew()
$ki = New-Object Collections.ArrayList
function Ir([string]$s, [string]$szin = 'Gray') { Write-Host $s -ForegroundColor $szin; [void]$ki.Add($s) }

# a régi csomag rögtön törlődik: ha ez a futás megszakad, az ellenőrző ne az előző lépését nézze
$dir = Split-Path (Get-DmEredmenyFajl $root) -Parent
$csomag = Join-Path $dir 'dmscreen-atado.txt'
[IO.File]::Delete($csomag)

$teszt = $null; $elo = $null
try {
  $elotte = Get-DmUjjlenyomat $root
  $friss = Test-DmFrissSiker $root
  if (-not $friss) { $teszt = Start-DmFolyamat (Join-Path $root 'teszt.ps1') }
  $elo = Start-DmFolyamat (Join-Path $root 'ellenorzes.ps1') @{ Alap = $Alap }
  $e = Wait-DmFolyamat $elo; $elo = $null
  $t = if ($teszt) { Wait-DmFolyamat $teszt } else { $null }; $teszt = $null
} catch { Write-Host "LÉPÉSZÁRÁS: megszakadt: $_" -ForegroundColor Red; exit 2 }
finally { foreach ($f in $teszt, $elo) { if ($f) { Stop-DmFolyamat $f } } }

$hiba = $false; $nemFutott = $false
Ir "LÉPÉSZÁRÁS ($Alap óta)" 'Cyan'
if ($friss) { Ir 'Teszt: erre az állapotra már van friss, teljes, hibátlan futás.' 'Green' }
else {
  $sorok = @($t.Szoveg -split "`r?`n")
  if ($t.Kod -eq 0) { Ir "Teszt: $($sorok | Where-Object { $_ -like 'MINDEN TESZT SIKERES*' } | Select-Object -First 1)" 'Green' }
  elseif ($t.Kod -eq 1) { $hiba = $true; Ir 'Teszt: VAN BUKOTT TESZT' 'Red'; $sorok | Where-Object { $_.Trim() -and $_ -notlike 'OK *' } | ForEach-Object { Ir "  $_" 'Red' } }
  else { $nemFutott = $true; Ir "Teszt: NEM FUTOTT LE (kód: $($t.Kod))" 'Red'; $sorok | Where-Object { $_.Trim() -and $_ -notlike 'OK *' } | Select-Object -Last 8 | ForEach-Object { Ir "  $_" 'Red' } }
}
if ($e.Kod -eq 1) { $hiba = $true } elseif ($e.Kod -ne 0) { $nemFutott = $true; Ir "Előellenőrzés: NEM FUTOTT LE (kód: $($e.Kod))" 'Red' }
$e.Szoveg -split "`r?`n" | Where-Object { $_.Trim() } | ForEach-Object { Ir "  $_" $(if ($_ -like 'HIBA*') { 'Red' } elseif ($_ -like 'FIGYELEM*') { 'Yellow' } else { 'Gray' }) }
if ((Get-DmUjjlenyomat $root) -ne $elotte) { $nemFutott = $true; Ir 'Futás közben változott egy fájl: az eredmény nem a mostani állapotra szól, futtasd újra.' 'Red' }

# ---------- átadócsomag ----------
$ErrorActionPreference = 'Continue'   # a git figyelmeztetései a stderr-re mennek
$g = @('-C', $root, '-c', 'core.quotepath=false', '-c', 'core.safecrlf=false')
& $git @g rev-parse --verify --quiet $Alap *> $null
if ($LASTEXITCODE -ne 0) { $Alap = 'HEAD' }   # ahogy az ellenorzes.ps1 is
$diffFajl = Join-Path $dir 'dmscreen-atado-diff.txt'
& $git @g diff --no-color "--output=$diffFajl" $Alap 2>$null
$csomagOk = $LASTEXITCODE -eq 0
$uj = @(& $git @g ls-files -o --exclude-standard 2>$null | Where-Object { $_ })
$csomagOk = $csomagOk -and $LASTEXITCODE -eq 0
if ($csomagOk) {
  $sb = New-Object Text.StringBuilder
  [void]$sb.AppendLine("Készült: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), HEAD: $(& $git @g rev-parse --short HEAD 2>$null)")
  [void]$sb.AppendLine(($ki -join "`r`n")).AppendLine().AppendLine("===== VÁLTOZÁS (git diff $Alap) =====").AppendLine([IO.File]::ReadAllText($diffFajl, [Text.Encoding]::UTF8))
  foreach ($f in $uj) {
    [void]$sb.AppendLine("===== ÚJ FÁJL: $f =====")
    if ($f -match '\.(js|html|md|ps1|cmd|bat|rules|json|css|txt|cs|yml|yaml|xml|svg|csv|webmanifest|gitignore|gitattributes)$') { [void]$sb.AppendLine([IO.File]::ReadAllText((Join-Path $root $f), [Text.Encoding]::UTF8)) } else { [void]$sb.AppendLine('(nem szöveges)') }
  }
  [IO.File]::WriteAllText($csomag, $sb.ToString(), (New-Object Text.UTF8Encoding $false))
  Write-Host "Átadócsomag: $csomag ($([Math]::Round((Get-Item -LiteralPath $csomag).Length / 1KB)) KB)" -ForegroundColor Cyan
} else { $nemFutott = $true; Write-Host 'Az átadócsomag nem készült el (git diff).' -ForegroundColor Red }
try { [IO.File]::Delete($diffFajl) } catch { }

$mp = '{0:N0} mp' -f $ora.Elapsed.TotalSeconds
if ($nemFutott) { Write-Host "LÉPÉSZÁRÁS: nem értékelhető ($mp)." -ForegroundColor Red; exit 2 }
if ($hiba) { Write-Host "LÉPÉSZÁRÁS: javítani kell ($mp)." -ForegroundColor Red; exit 1 }
Write-Host "LÉPÉSZÁRÁS: rendben ($mp)." -ForegroundColor Green
exit 0
