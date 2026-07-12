
$ErrorActionPreference='Stop'
$bin='D:\\newdownloder\\bin'
$zip=Join-Path $bin 'ffmpeg.zip'
Expand-Archive -Path $zip -DestinationPath (Join-Path $bin 'ffmpeg-tmp') -Force
$exe=Get-ChildItem -Path (Join-Path $bin 'ffmpeg-tmp') -Recurse -Filter ffmpeg.exe | Select-Object -First 1
if (-not $exe) { throw 'ffmpeg.exe not found in zip' }
Copy-Item -Force $exe.FullName (Join-Path $bin 'ffmpeg.exe')
Remove-Item -Recurse -Force (Join-Path $bin 'ffmpeg-tmp') -ErrorAction SilentlyContinue
Remove-Item -Force $zip -ErrorAction SilentlyContinue
Write-Host 'ffmpeg OK'
