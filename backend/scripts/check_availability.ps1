param(
  [string]$BaseUrl = "http://localhost:8080",
  [int]$Checks = 10,
  [int]$IntervalSeconds = 5
)

$passed = 0
for ($i = 1; $i -le $Checks; $i++) {
  try {
    $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -TimeoutSec 3
    $ready = Invoke-RestMethod -Uri "$BaseUrl/api/ready" -TimeoutSec 3
    if ($health.status -eq "ok" -and $ready.status -eq "ready") {
      $passed++
      Write-Output "[$i/$Checks] OK (health=ok, ready=ready)"
    } else {
      Write-Warning "[$i/$Checks] Degraded response"
    }
  } catch {
    Write-Warning "[$i/$Checks] Failed: $($_.Exception.Message)"
  }
  if ($i -lt $Checks) {
    Start-Sleep -Seconds $IntervalSeconds
  }
}

$availability = [math]::Round(($passed / $Checks) * 100, 2)
Write-Output "Availability: $passed/$Checks ($availability%)"
if ($availability -lt 99.9) {
  exit 1
}
