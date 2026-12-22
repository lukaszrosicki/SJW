# Ski Jump World: a small local web server for the game folder (Windows PowerShell 5.1+, nothing to install).
# The game is a web page that loads its files with fetch(), which browsers do not allow from file://, hence the server.
# It listens only on this computer (localhost) and stops when this window is closed.
param([switch]$NoBrowser) # -NoBrowser: do not open the browser (tests)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot 'gra'
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.woff2' = 'font/woff2'; '.txt' = 'text/plain; charset=utf-8'; '.wav' = 'audio/wav'
  '.ogg' = 'audio/ogg'; '.mp3' = 'audio/mpeg'; '.ico' = 'image/x-icon'
}
$listener = $null
$port = 8427
for ($i = 0; $i -lt 50; $i++) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$port/")
  try { $l.Start(); $listener = $l; break } catch { $l.Close(); $port++ }
}
if (-not $listener) { Write-Host 'Nie udalo sie uruchomic serwera (brak wolnego portu).'; Read-Host 'Enter zamyka'; exit 1 }
$url = "http://localhost:$port/"
Write-Host ''
Write-Host "  Ski Jump World dziala pod adresem $url"
Write-Host '  Gra otworzy sie w przegladarce. Zeby zakonczyc, zamknij to okno.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }
$rootFull = [System.IO.Path]::GetFullPath($root)
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $path = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($path.EndsWith('/')) { $path += 'index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $rootFull ($path.TrimStart('/') -replace '/', '\')))
    if (-not $file.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
      $res.StatusCode = 404
    } else {
      $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
      $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    $res.StatusCode = 500
  } finally {
    $res.Close()
  }
}
