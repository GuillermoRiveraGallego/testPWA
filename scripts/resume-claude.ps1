<#
.SYNOPSIS
  Reanuda el desarrollo de mysterPou en Claude Code cuando vuelva a haber cuota.

.DESCRIPTION
  Espera (opcionalmente) hasta una hora concreta y abre Claude Code en modo interactivo, en la
  conversación de desarrollo, con el comando /continuar (.claude/commands/continuar.md). Ese
  comando lee PROGRESS.md, comprueba el estado real (git, migraciones, usuarios de prueba) y sigue
  desde el siguiente paso sin repetir operaciones.

  No cambia permisos ni configuración: Claude Code usa tu configuración habitual. Solo actúa
  dentro de esta carpeta.

.EXAMPLE
  pwsh scripts/resume-claude.ps1              # reanuda ya
  pwsh scripts/resume-claude.ps1 -At 17:05    # espera hasta las 17:05 (hora local) y reanuda
  pwsh scripts/resume-claude.ps1 -InMinutes 90
#>
param(
  [string]$At,
  [int]$InMinutes = 0,
  # Conversación del desarrollo de las fases 5–9. Si ya no existe, se usa la más reciente.
  [string]$SessionId = '2c34ec11-8ed0-4245-919a-4d5dbae772d5'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path (Join-Path $projectRoot 'PROGRESS.md'))) {
  throw "No se encuentra PROGRESS.md en $projectRoot"
}

$target = $null
if ($At) {
  $target = [datetime]::ParseExact($At, 'HH:mm', $null)
  if ($target -le (Get-Date)) { $target = $target.AddDays(1) }
} elseif ($InMinutes -gt 0) {
  $target = (Get-Date).AddMinutes($InMinutes)
}

if ($target) {
  Write-Host "Esperando hasta $($target.ToString('dd/MM HH:mm')) para reanudar (Ctrl+C para cancelar)…"
  while ((Get-Date) -lt $target) {
    $left = [int][math]::Ceiling(($target - (Get-Date)).TotalMinutes)
    Write-Host -NoNewline "`r  Faltan $left min   "
    Start-Sleep -Seconds ([math]::Min(60, [math]::Max(1, ($target - (Get-Date)).TotalSeconds)))
  }
  Write-Host ''
}

$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude) { throw 'No se encuentra el comando claude (Claude Code).' }

Write-Host 'Abriendo Claude Code con /continuar…'
& claude --resume $SessionId '/continuar'
if ($LASTEXITCODE -ne 0) {
  Write-Host 'No se pudo abrir esa conversación; se continúa la más reciente de esta carpeta.'
  & claude --continue '/continuar'
}
