
Add-Type -AssemblyName System.Drawing
function Save-Icon($size, $path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::FromArgb(225,29,72))
  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $font = New-Object System.Drawing.Font 'Segoe UI', ($size/2.8), ([System.Drawing.FontStyle]::Bold)
  $g.DrawString('T', $font, $brush, 2, 1)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
Save-Icon 16 'D:\\newdownloder\\extension\\icons\icon16.png'
Save-Icon 48 'D:\\newdownloder\\extension\\icons\icon48.png'
Save-Icon 128 'D:\\newdownloder\\extension\\icons\icon128.png'
