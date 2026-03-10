param(
  [string]$BaseUrl = "http://localhost:5000/api/v1",
  [string]$Email = "admin@gym.local",
  [string]$Password = "Change@123"
)

$ErrorActionPreference = "Stop"

function Get-ErrStatus($err) {
  try {
    if ($err.Exception.Response -and $err.Exception.Response.StatusCode) {
      return [int]$err.Exception.Response.StatusCode
    }
  } catch {}
  return $null
}

$results = New-Object System.Collections.Generic.List[object]
function Add-Result($endpoint, $ok, $status, $detail) {
  $results.Add([pscustomobject]@{
    endpoint = $endpoint
    ok = $ok
    status = $status
    detail = $detail
  }) | Out-Null
}

$healthUrl = $BaseUrl -replace "/api/v1/?$", ""
$healthUrl = "$healthUrl/health"

try {
  $health = Invoke-RestMethod -Method Get -Uri $healthUrl -TimeoutSec 5
  $ok = $health.success -eq $true
  Add-Result "GET /health" $ok 200 ($health.message | ForEach-Object { $_ } | Select-Object -First 1)
} catch {
  $status = Get-ErrStatus $_
  Add-Result "GET /health" $false $status $_.Exception.Message
}

$token = $null
try {
  $loginBody = @{ email = $Email; password = $Password } | ConvertTo-Json
  $login = Invoke-RestMethod -Method Post -Uri "$BaseUrl/auth/login" -Body $loginBody -ContentType "application/json"
  $token = $login.data.token
  if (-not $token) { throw "Token missing in login response" }
  Add-Result "POST /auth/login" $true 200 "Token received"
} catch {
  $status = Get-ErrStatus $_
  Add-Result "POST /auth/login" $false $status $_.Exception.Message
}

if ($token) {
  $headers = @{ Authorization = "Bearer $token" }
  $checks = @(
    @{ name = "GET /clients"; uri = "$BaseUrl/clients?page=1&limit=10" },
    @{ name = "GET /programs"; uri = "$BaseUrl/programs?page=1&limit=10" },
    @{ name = "GET /payments"; uri = "$BaseUrl/payments?page=1&limit=10" },
    @{ name = "GET /attendance/today"; uri = "$BaseUrl/attendance/today" },
    @{ name = "GET /reports/summary"; uri = "$BaseUrl/reports/summary" },
    @{ name = "GET /reminders"; uri = "$BaseUrl/reminders?page=1&limit=10" }
  )

  foreach ($check in $checks) {
    try {
      $res = Invoke-RestMethod -Method Get -Uri $check.uri -Headers $headers
      $msg = if ($res.message) { $res.message } else { "OK" }
      Add-Result $check.name ($res.success -ne $false) 200 $msg
    } catch {
      $status = Get-ErrStatus $_
      Add-Result $check.name $false $status $_.Exception.Message
    }
  }

  try {
    $scanBody = @{ memberCode = "MEM0001" } | ConvertTo-Json
    $scanRes = Invoke-RestMethod -Method Post -Uri "$BaseUrl/attendance/scan" -Headers $headers -Body $scanBody -ContentType "application/json"
    $msg = if ($scanRes.message) { $scanRes.message } else { "Scan success" }
    Add-Result "POST /attendance/scan" $true 200 $msg
  } catch {
    $status = Get-ErrStatus $_
    Add-Result "POST /attendance/scan" $false $status $_.Exception.Message
  }

  try {
    $csvRes = Invoke-WebRequest -Method Get -Uri "$BaseUrl/reports/export/clients" -Headers $headers
    $ct = $csvRes.Headers["Content-Type"]
    $isCsv = $false
    if ($ct) { $isCsv = $ct -like "text/csv*" }
    $size = 0
    if ($csvRes.Content) { $size = $csvRes.Content.Length }
    Add-Result "GET /reports/export/clients" ($isCsv -and $size -gt 0) 200 "content-type=$ct; size=$size"
  } catch {
    $status = Get-ErrStatus $_
    Add-Result "GET /reports/export/clients" $false $status $_.Exception.Message
  }
}

$passed = ($results | Where-Object { $_.ok }).Count
$total = $results.Count
Write-Output "SMOKE_SUMMARY $passed/$total"
$results | Format-Table -AutoSize

