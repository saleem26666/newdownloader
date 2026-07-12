
Add-Type -AssemblyName System.Drawing
function Save-Icon([int]$size, [string]$path) {
  $bmp = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([Drawing.Color]::FromArgb(225,29,72))
  $brush = New-Object Drawing.SolidBrush ([Drawing.Color]::White)
  $fontSize = [Math]::Max(8, [int]($size * 0.45))
  $font = New-Object Drawing.Font 'Arial', $fontSize, ([Drawing.FontStyle]::Bold)
  $sf = New-Object Drawing.StringFormat
  $sf.Alignment = 'Center'
  $sf.LineAlignment = 'Center'
  $rect = New-Object Drawing.RectangleF 0, 0, $size, $size
  $g.DrawString('T', $font, $brush, $rect, $sf)
  $bmp.Save($path, [Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $font.Dispose(); $brush.Dispose()
}
$dir = 'D:\\newdownloder\\extension\\icons'
Save-Icon 16 (Join-Path $dir 'icon16.png')
Save-Icon 48 (Join-Path $dir 'icon48.png')
Save-Icon 128 (Join-Path $dir 'icon128.png')
Write-Host 'ICONS_OK'
