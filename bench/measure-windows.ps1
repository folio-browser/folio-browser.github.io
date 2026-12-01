# Folio vs Helium memory snapshot. READ-ONLY: it only looks at running processes, it changes nothing.
# 1) Play the SAME YouTube video in Folio and in Helium for about a minute. Close everything else.
# 2) In PowerShell:   powershell -ExecutionPolicy Bypass -File .\folio-vs-helium-memory.ps1
# "MB" is the PRIVATE working set: the same number Task Manager shows in its Memory column.
$samples = 3
$gap = 10

function Get-Rows {
    $cmd = @{}
    Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'folio.exe' -or $_.Name -eq 'chrome.exe' } | ForEach-Object { $cmd[[int]$_.ProcessId] = $_ }
    foreach ($perf in (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process)) {
        $id = [int]$perf.IDProcess
        if (-not $cmd.ContainsKey($id)) { continue }
        $p = $cmd[$id]
        $path = [string]$p.ExecutablePath
        $line = [string]$p.CommandLine
        if ($path -like '*\Folio\*') {
            $b = 'Folio'
            if ($line -match '-contentproc') { $t = ($line.Trim() -split '\s+')[-1] } else { $t = 'browser' }
        } elseif ($path -like '*Helium*') {
            $b = 'Helium'
            if ($line -match '--type=([\w-]+)') { $t = $Matches[1] } else { $t = 'browser' }
        } else { continue }
        [pscustomobject]@{ Browser = $b; Type = $t; PID = $id; MB = [math]::Round($perf.WorkingSetPrivate / 1MB); CPU = $perf.PercentProcessorTime }
    }
}

$all = New-Object System.Collections.ArrayList
for ($i = 1; $i -le $samples; $i++) {
    [void]$all.Add(@(Get-Rows))
    if ($i -lt $samples) { Start-Sleep -Seconds $gap }
}

$out = @()
$out += "Folio vs Helium, private working set (MB), $samples samples $gap s apart, $(Get-Date -Format 's')"
foreach ($b in 'Folio', 'Helium') {
    $totals = @()
    foreach ($s in $all) { $totals += ($s | Where-Object { $_.Browser -eq $b } | Measure-Object -Property MB -Sum).Sum }
    $out += ''
    $out += "== ${b}: total per sample = $($totals -join ' / ') MB"
    $last = $all[$all.Count - 1] | Where-Object { $_.Browser -eq $b } | Sort-Object MB -Descending
    $out += ($last | Format-Table Type, PID, MB, CPU -AutoSize | Out-String).TrimEnd()
}
$out | ForEach-Object { Write-Host $_ }
$out | Set-Content -Path (Join-Path $PSScriptRoot 'folio-vs-helium-memory-result.txt')
Write-Host ''
Write-Host 'Saved next to this script: folio-vs-helium-memory-result.txt. Send a photo of this window or the file.'
