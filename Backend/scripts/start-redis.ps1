$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$wslArgs = @('-d', 'Ubuntu-22.04', '-u', 'root', '--', 'docker')
& wsl.exe @wslArgs compose up -d --wait redis
if ($LASTEXITCODE -ne 0) { throw 'Redis failed to start in Docker.' }

# WSL stops idle distributions even with active systemd services.
# docker wait returns when the container stops, releasing the WSL session.
$marker = Join-Path $env:TEMP 'career-intel-redis-wsl.pid'
$keeper = $null
if (Test-Path -LiteralPath $marker) {
    $keeper = Get-Process -Id ([int](Get-Content -LiteralPath $marker)) -ErrorAction SilentlyContinue
}
if (!$keeper -or $keeper.ProcessName -ne 'wsl') {
    $keeper = Start-Process -FilePath 'wsl.exe' -ArgumentList ($wslArgs + @('wait', 'career_intel_redis')) -WindowStyle Hidden -PassThru
    Set-Content -LiteralPath $marker -Value $keeper.Id
}
& wsl.exe @wslArgs compose exec -T redis redis-cli ping
if ($LASTEXITCODE -ne 0) { throw 'Redis ping failed.' }
