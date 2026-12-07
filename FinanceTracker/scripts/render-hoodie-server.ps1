param(
  [Parameter(Mandatory=$true)][string]$SpecPath,
  [Parameter(Mandatory=$true)][string]$MockupsDir,
  [Parameter(Mandatory=$true)][string]$OutPath
)

Add-Type -AssemblyName System.Drawing
$spec = Get-Content -Raw -Path $SpecPath -Encoding UTF8 | ConvertFrom-Json

$W = 1200
$H = 1200
$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

function Parse-HexColor([string]$hex, [int]$alpha = 255) {
  if ([string]::IsNullOrWhiteSpace($hex)) { return [System.Drawing.Color]::FromArgb($alpha, 20, 20, 24) }
  $c = $hex.Trim().TrimStart('#')
  if ($c.Length -ne 6) { return [System.Drawing.Color]::FromArgb($alpha, 20, 20, 24) }
  $r = [Convert]::ToInt32($c.Substring(0,2), 16)
  $gr = [Convert]::ToInt32($c.Substring(2,2), 16)
  $b = [Convert]::ToInt32($c.Substring(4,2), 16)
  return [System.Drawing.Color]::FromArgb($alpha, $r, $gr, $b)
}

# 1. Base solid or gradient fill
$c1 = Parse-HexColor $spec.primary_hex
if ($spec.color_mode -eq 'gradient' -and $spec.secondary_hex) {
  $c2 = Parse-HexColor $spec.secondary_hex
  $angle = [float]($spec.gradient_angle)
  $rect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, $angle)
  $g.FillRectangle($brush, $rect)
  $brush.Dispose()
} else {
  $g.Clear($c1)
}

# 1.5. Shade overlay (folds, seams & drawstrings) underneath user prints/text/drawings
$side = if ($spec.print_side -eq 'back') { 'back' } else { 'front' }
$cutoutPath = Join-Path $MockupsDir "hoodie-$side-cutout.png"
$shadePath  = Join-Path $MockupsDir "hoodie-$side-shade.png"
if (Test-Path $shadePath) {
  $si = [System.Drawing.Image]::FromFile($shadePath)
  $g.DrawImage($si, 0, 0, $W, $H)
  $si.Dispose()
}

# 2. Render unified layers (photos, brush strokes, text) ON TOP of drawstrings
$layers = $spec.layers
if ($layers) {
  foreach ($layer in $layers) {
    if ($layer.visible -eq $false) { continue }

    if ($layer.kind -eq 'draw' -and $layer.strokes) {
      foreach ($stk in $layer.strokes) {
        if (-not $stk.points -or $stk.points.Count -lt 1) { continue }
        $alpha = [int]([Math]::Max(20, [Math]::Min(255, [Math]::Round(([double]$stk.opacity) * 255))))
        $col = Parse-HexColor $stk.color $alpha
        $pw = [float]([Math]::Max(2, ([double]$stk.width / 100.0) * $W))
        $pen = New-Object System.Drawing.Pen($col, $pw)
        $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
        if ($stk.points.Count -eq 1) {
          $p0 = $stk.points[0]
          $x0 = [float](([double]$p0.x / 100.0) * $W)
          $y0 = [float](([double]$p0.y / 100.0) * $H)
          $sb = New-Object System.Drawing.SolidBrush($col)
          $g.FillEllipse($sb, $x0 - $pw/2, $y0 - $pw/2, $pw, $pw)
          $sb.Dispose()
        } else {
          $pts = New-Object System.Drawing.PointF[] $stk.points.Count
          for ($i = 0; $i -lt $stk.points.Count; $i++) {
            $pts[$i] = New-Object System.Drawing.PointF([float](([double]$stk.points[$i].x / 100.0) * $W), [float](([double]$stk.points[$i].y / 100.0) * $H))
          }
          $g.DrawLines($pen, $pts)
        }
        $pen.Dispose()
      }
    }

    if ($layer.kind -eq 'image' -and $layer.data) {
      $d = $layer.data
      $img = $null
      try {
        if ($d.base64) {
          $cleanB64 = ($d.base64 -replace '^data:image/[\w+.-]+;base64,', '')
          $bytes = [Convert]::FromBase64String($cleanB64)
          $ms = New-Object System.IO.MemoryStream(,$bytes)
          $img = [System.Drawing.Image]::FromStream($ms)
        } elseif ($d.uri -and $d.uri.StartsWith('http')) {
          $wc = New-Object System.Net.WebClient
          $bytes = $wc.DownloadData($d.uri)
          $ms = New-Object System.IO.MemoryStream(,$bytes)
          $img = [System.Drawing.Image]::FromStream($ms)
        }
      } catch {}
      if ($img) {
        $state = $g.Save()
        if ($d.maskStyle -eq 'all-over') {
          $g.DrawImage($img, 0, 0, $W, $H)
        } else {
          $cx = [float](([double]$d.x / 100.0) * $W)
          $cy = [float](([double]$d.y / 100.0) * $H)
          $bw = [float](410.0 * ([double]$d.scale))
          $bh = if ($d.maskStyle -eq 'vintage-poster') { [float](512.0 * ([double]$d.scale)) } else { $bw }
          $g.TranslateTransform($cx, $cy)
          $g.RotateTransform([float]($d.rotation))
          $g.DrawImage($img, -$bw/2, -$bh/2, $bw, $bh)
        }
        $g.Restore($state)
        $img.Dispose()
      }
    }

    if ($layer.kind -eq 'text' -and $layer.data) {
      $o = $layer.data
      $state = $g.Save()
      $ox = [float](([double]$o.x / 100.0) * $W)
      $oy = [float](([double]$o.y / 100.0) * $H)
      $g.TranslateTransform($ox, $oy)
      $g.RotateTransform([float]($o.rotation))
      $fontSize = [float]([Math]::Max(24, ([double]$o.size) * 2.90))
      $font = New-Object System.Drawing.Font("Arial", $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
      $sf = New-Object System.Drawing.StringFormat
      $sf.Alignment = [System.Drawing.StringAlignment]::Center
      $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
      $tb = New-Object System.Drawing.SolidBrush((Parse-HexColor $o.color))
      $g.DrawString([string]$o.content, $font, $tb, 0, 0, $sf)
      $tb.Dispose()
      $font.Dispose()
      $g.Restore($state)
    }
  }
}

# 3. Cutout overlay (clips everything strictly to the hoodie silhouette)
if (Test-Path $cutoutPath) {
  $ci = [System.Drawing.Image]::FromFile($cutoutPath)
  $g.DrawImage($ci, 0, 0, $W, $H)
  $ci.Dispose()
}

$g.Dispose()
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
