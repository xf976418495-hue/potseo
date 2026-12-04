$ErrorActionPreference = 'Stop'

$appRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$ffmpegRoot = Join-Path $appRoot 'ffmpeg'
$ffmpegExe = Join-Path $ffmpegRoot 'bin\ffmpeg.exe'
$downloadUrls = @(
    'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip',
    'https://github.com/GyanD/codexffmpeg/releases/download/9.0.1/ffmpeg-9.0.1-essentials_build.zip'
)
$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ('seo-ffmpeg-' + [Guid]::NewGuid().ToString('N'))
$archivePath = Join-Path $tempRoot 'ffmpeg.zip'
$extractPath = Join-Path $tempRoot 'extracted'

try {
    if (-not (Test-Path -LiteralPath $ffmpegExe)) {
        New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
        $downloaded = $false
        foreach ($downloadUrl in $downloadUrls) {
            Write-Host "Downloading FFmpeg with Windows BITS: $downloadUrl"
            try {
                Import-Module BitsTransfer -ErrorAction Stop
                Start-BitsTransfer -Source $downloadUrl -Destination $archivePath -DisplayName 'SEO Workspace FFmpeg' -ErrorAction Stop
                $downloaded = (Test-Path -LiteralPath $archivePath) -and ((Get-Item -LiteralPath $archivePath).Length -gt 10MB)
            } catch {
                Write-Warning "BITS download failed: $($_.Exception.Message)"
            }
            if ($downloaded) { break }

            $curl = Get-Command 'curl.exe' -ErrorAction SilentlyContinue
            if ($curl) {
                Write-Host 'Retrying with curl (resumable download)...'
                & $curl.Source -L --retry 10 --retry-delay 5 --connect-timeout 30 -C - -o $archivePath $downloadUrl
                $downloaded = ($LASTEXITCODE -eq 0) -and (Test-Path -LiteralPath $archivePath) -and ((Get-Item -LiteralPath $archivePath).Length -gt 10MB)
            }
            if ($downloaded) { break }
        }
        if (-not $downloaded) {
            throw 'All FFmpeg download methods failed. Check the server network and retry.'
        }
        Expand-Archive -LiteralPath $archivePath -DestinationPath $extractPath -Force

        $downloadedExe = Get-ChildItem -LiteralPath $extractPath -Filter 'ffmpeg.exe' -File -Recurse |
            Select-Object -First 1
        if (-not $downloadedExe) {
            throw 'The downloaded package does not contain ffmpeg.exe.'
        }

        $packageRoot = Split-Path -Parent (Split-Path -Parent $downloadedExe.FullName)
        if (Test-Path -LiteralPath $ffmpegRoot) {
            $resolvedAppRoot = [IO.Path]::GetFullPath($appRoot).TrimEnd('\')
            $resolvedFfmpegRoot = [IO.Path]::GetFullPath($ffmpegRoot).TrimEnd('\')
            if (-not $resolvedFfmpegRoot.StartsWith($resolvedAppRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
                throw 'Refusing to replace an FFmpeg directory outside the application folder.'
            }
            Remove-Item -LiteralPath $resolvedFfmpegRoot -Recurse -Force
        }
        Copy-Item -LiteralPath $packageRoot -Destination $ffmpegRoot -Recurse
    }

    Write-Host 'Verifying FFmpeg...'
    & $ffmpegExe -version | Select-Object -First 1
    if ($LASTEXITCODE -ne 0) {
        throw 'FFmpeg verification failed.'
    }

    Write-Host 'Restarting the service on port 3000...'
    $listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($listener -and $listener.OwningProcess) {
        Stop-Process -Id $listener.OwningProcess -Force
        Start-Sleep -Seconds 1
    }

    $nodeExe = (Get-Command node -ErrorAction Stop).Source
    Start-Process -FilePath $nodeExe -ArgumentList 'server.js' -WorkingDirectory $appRoot -WindowStyle Hidden
    Start-Sleep -Seconds 3

    $newListener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $newListener) {
        throw 'The service did not start listening on port 3000.'
    }

    Write-Host ''
    Write-Host 'SUCCESS: FFmpeg is installed and the website has restarted.' -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $tempRoot) {
        Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
