# DM Screen – mennyi aktív idő és token ment el egy Claude-munkamenetben, ügynökönként (TERV-munkarend.md)
# A helyi Claude-naplókat olvassa (%USERPROFILE%\.claude\projects), és csak számokat ír ki: a beszélgetés szövegéből semmit.
# Használat:  .\munkaido.ps1                                   a legutóbbi munkamenet
#             .\munkaido.ps1 -Lista                            a legutóbbi 10 munkamenet azonosítója
#             .\munkaido.ps1 -Munkamenet 1a2b3c4d              egy adott munkamenet (az azonosító eleje is elég)
#             .\munkaido.ps1 -Tol "2026-12-21 13:50" -Ig "2026-12-21 14:10"   csak egy időszak (helyi idő)
# Aktív idő: két egymás utáni modellválasz közti idő, ha 10 percnél rövidebb (a hosszabb szünet várakozás).
param([string]$Munkamenet, [string]$Tol, [string]$Ig, [switch]$Lista)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$SZUNET = 10
$mappa = Join-Path "$env:USERPROFILE\.claude\projects" ([regex]::Replace($PSScriptRoot, '[^A-Za-z0-9]', '-'))
if (-not (Test-Path -LiteralPath $mappa)) { Write-Host "Nincs Claude-napló ehhez a mappához: $mappa" -ForegroundColor Red; exit 2 }
$naplok = @(Get-ChildItem -LiteralPath $mappa -Filter *.jsonl | Sort-Object LastWriteTime -Descending)
if ($Lista) { $naplok | Select-Object -First 10 | ForEach-Object { '{0:yyyy-MM-dd HH:mm}  {1}' -f $_.LastWriteTime, $_.BaseName }; exit 0 }
$talalt = @(if ($Munkamenet) { $naplok | Where-Object { $_.BaseName.StartsWith($Munkamenet) } } else { $naplok | Select-Object -First 1 })
if ($talalt.Count -ne 1) { Write-Host "$($talalt.Count) munkamenet illik erre: '$Munkamenet' (a lista: -Lista)." -ForegroundColor Red; exit 2 }
$innen = if ($Tol) { [DateTime]::Parse($Tol) } else { [DateTime]::MinValue }
$eddig = if ($Ig) { [DateTime]::Parse($Ig) } else { [DateTime]::MaxValue }

function Szam([string]$s, [string]$n) { $m = [regex]::Match($s, "`"$n`":(\d+)"); if ($m.Success) { [long]$m.Groups[1].Value } else { 0 } }
function Osszeg($g, [string]$mezo) { ($g | Measure-Object $mezo -Sum).Sum }
function Aktiv($g) {
  $i = @($g | ForEach-Object { $_.Elso; $_.Utolso } | Sort-Object); $p = 0
  for ($n = 1; $n -lt $i.Count; $n++) { $d = ($i[$n] - $i[$n - 1]).TotalMinutes; if ($d -lt $SZUNET) { $p += $d } }
  $p
}

$fajlok = @($talalt[0])
$al = Join-Path $mappa (Join-Path $talalt[0].BaseName 'subagents')
if (Test-Path -LiteralPath $al) { $fajlok += Get-ChildItem -LiteralPath $al -Filter *.jsonl }
$uz = @{}
foreach ($f in $fajlok) {
  $ki = 'fő session'
  if ($f.FullName -ne $talalt[0].FullName) {
    $meta = Join-Path $f.DirectoryName ($f.BaseName + '.meta.json'); $ki = 'ügynök'
    if (Test-Path -LiteralPath $meta) { $m = [regex]::Match([IO.File]::ReadAllText($meta), '"agentType":"([^"]+)"'); if ($m.Success) { $ki = $m.Groups[1].Value } }
  }
  # a futó munkamenet naplója írásra nyitva lehet: megosztott olvasás
  $fs = New-Object IO.FileStream $f.FullName, 'Open', 'Read', 'ReadWrite'
  $be = New-Object IO.StreamReader $fs, ([Text.Encoding]::UTF8)
  try {
    while ($null -ne ($l = $be.ReadLine())) {
      if ($l.IndexOf('"type":"assistant"') -lt 0) { continue }
      $u = $l.LastIndexOf('"usage":{'); $k = $l.LastIndexOf('"timestamp":"')
      $id = [regex]::Match($l, '"id":"(msg_[^"]+)"').Groups[1].Value
      if ($u -lt 0 -or $k -lt 0 -or -not $id) { continue }
      $ido = [DateTime]::Parse($l.Substring($k + 13, $l.IndexOf('"', $k + 13) - $k - 13), [Globalization.CultureInfo]::InvariantCulture)
      if ($ido -lt $innen -or $ido -gt $eddig) { continue }
      $s = $l.Substring($u); $out = Szam $s 'output_tokens'
      # egy válasz több sorban is szerepel a naplóban: egyszer számít
      if ($uz.ContainsKey($id)) { $x = $uz[$id]; if ($out -gt $x.Out) { $x.Out = $out }; if ($ido -gt $x.Utolso) { $x.Utolso = $ido }; if ($ido -lt $x.Elso) { $x.Elso = $ido }; continue }
      $uz[$id] = [pscustomobject]@{ Ki = $ki; Fajl = $f.BaseName; Modell = [regex]::Match($l, '"model":"claude-([^"]+)"').Groups[1].Value; Elso = $ido; Utolso = $ido
        Out = $out; Mind = (Szam $s 'input_tokens') + (Szam $s 'cache_creation_input_tokens') + (Szam $s 'cache_read_input_tokens') }
    }
  } finally { $be.Dispose() }
}
if (-not $uz.Count) { Write-Host 'Nincs modellválasz a kért időszakban.' -ForegroundColor Yellow; exit 0 }

$mindenki = @($uz.Values)
$sor = { param($nev, $modell, $g, $perc, $futas) [pscustomobject]@{ Ki = $nev; Modell = $modell; Futas = $futas; 'Aktív perc' = '{0:N1}' -f $perc; 'Írt token (ezer)' = '{0:N0}' -f ((Osszeg $g 'Out') / 1000); 'Összes token (millió)' = '{0:N1}' -f (((Osszeg $g 'Out') + (Osszeg $g 'Mind')) / 1e6) } }
$tabla = @($mindenki | Group-Object Ki, Modell | ForEach-Object {
  $futasok = @($_.Group | Group-Object Fajl); $perc = 0; foreach ($q in $futasok) { $perc += Aktiv $q.Group }
  & $sor $_.Group[0].Ki $_.Group[0].Modell $_.Group $perc $futasok.Count
} | Sort-Object Ki)
$tabla += & $sor 'ÖSSZESEN' '' $mindenki (Aktiv $mindenki) ''
Write-Host "Munkamenet: $($talalt[0].BaseName)" -ForegroundColor Cyan
$tabla | Format-Table -AutoSize | Out-String -Width 160 | Write-Host
Write-Host 'Az összes aktív idő nem a sorok összege: a fő session ideje alatt az ügynökök is futnak.' -ForegroundColor DarkGray
exit 0
