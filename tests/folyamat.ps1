# Szkript inditasa kulon folyamatban, UTF-8 kimenettel (a visszarontas.ps1 es a lepeszaras.ps1 kozos resze).
# Csak ASCII. Hasznalat:  . (Join-Path $PSScriptRoot 'tests\folyamat.ps1')

# $Param: a szkript nevesitett szoveges parameterei. A kimenet ideiglenes fajlba megy, a Wait-DmFolyamat olvassa be es torli.
function Start-DmFolyamat([string]$Szkript, [hashtable]$Param = @{}) {
  $q = { param($s) "'" + [Management.Automation.Language.CodeGeneration]::EscapeSingleQuotedStringContent([string]$s) + "'" }
  $arg = ($Param.GetEnumerator() | Where-Object { $_.Value } | ForEach-Object { "-$($_.Key) " + (& $q $_.Value) }) -join ' '
  # a Stop-pal megszakadt szkript is adjon nem nulla kodot (99): kulonben sikernek latszana
  $kod = "`$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=New-Object Text.UTF8Encoding `$false; `$global:LASTEXITCODE=99; try { & $(& $q $Szkript) $arg } catch { Write-Host `"MEGSZAKADT: `$_`"; exit 99 }; exit `$LASTEXITCODE"
  $ki = Join-Path ([IO.Path]::GetTempPath()) ('dmscreen-ki-' + [Guid]::NewGuid().ToString('N') + '.txt')
  $p = Start-Process -FilePath "$PSHOME\powershell.exe" -PassThru -WindowStyle Hidden -RedirectStandardOutput $ki -RedirectStandardError "$ki.err" `
    -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($kod)))
  [void]$p.Handle   # enelkul a PowerShell 5.1 nem adja vissza a kilepesi kodot
  [pscustomobject]@{ P = $p; Ki = $ki; Ora = [Diagnostics.Stopwatch]::StartNew() }
}

# Megvarja a folyamatot; { Kod; Szoveg }. Idotullepesnel a sajat folyamatfajat allitja le, a kod 98.
function Wait-DmFolyamat($F, [int]$Perc = 6) {
  $marad = [Math]::Max(1000, $Perc * 60000 - $F.Ora.ElapsedMilliseconds)
  if ($F.P.WaitForExit([int]$marad)) { $kod = $F.P.ExitCode } else { Stop-DmFolyamat $F; $kod = 98 }
  $sz = ''
  for ($i = 0; $i -lt 10; $i++) { try { $sz = [IO.File]::ReadAllText($F.Ki, [Text.Encoding]::UTF8); break } catch { Start-Sleep -Milliseconds 100 } }
  foreach ($ut in $F.Ki, "$($F.Ki).err") { try { [IO.File]::Delete($ut) } catch { } }
  [pscustomobject]@{ Kod = $kod; Szoveg = $sz }
}

function Stop-DmFolyamat($F) {
  if (-not $F.P.HasExited) { try { & "$env:SystemRoot\System32\taskkill.exe" /PID $F.P.Id /T /F 2>$null | Out-Null } catch { }; [void]$F.P.WaitForExit(3000) }
}
