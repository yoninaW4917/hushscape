# Installs silently, opens the app, checks that it stays open, uninstalls.
param([Parameter(Mandatory)][string]$Setup)
$ErrorActionPreference = 'Stop'

$install = Start-Process -FilePath (Resolve-Path $Setup) -ArgumentList '/S' -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "The installer failed with code $($install.ExitCode)" }

$folder = Join-Path $env:LOCALAPPDATA 'HUSHSCAPE'
$exe = Join-Path $folder 'hushscape.exe'
if (-not (Test-Path $exe)) { throw "The app was not installed at $exe" }

$app = Start-Process -FilePath $exe -PassThru
Start-Sleep -Seconds 30
$app.Refresh()
if ($app.HasExited) { throw "The app closed by itself with code $($app.ExitCode)" }
if ($app.MainWindowTitle -ne 'HUSHSCAPE') { throw "The app has no window (title: '$($app.MainWindowTitle)')" }

try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
  [System.Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $picture.Save((Join-Path $PWD 'smoke.png'))
} catch { Write-Host "No screenshot available on this runner: $_" }

Stop-Process -Id $app.Id -Force
Start-Sleep -Seconds 2
Start-Process -FilePath (Join-Path $folder 'uninstall.exe') -ArgumentList '/S' -Wait
Write-Host 'The app installed, opened, stayed open and uninstalled'
