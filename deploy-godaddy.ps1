<#
.SYNOPSIS
    Deploys babybeatsllc.com to GoDaddy by pushing to GitHub, then telling
    cPanel's Git Version Control feature to pull and deploy.

.DESCRIPTION
    1. Pushes the current branch to GitHub (origin).
    2. Calls the cPanel UAPI to pull the latest commit into the server-side repo
       (VersionControl/update).
    3. Calls the cPanel UAPI to run the .cpanel.yml deployment tasks, copying
       src/BabyBeats.Web/wwwroot into public_html (VersionControlDeployment/create).

    Credentials are read from .cpanel-api-token in the repo root (gitignored,
    never committed). That file has three lines:
        username=...
        token=...
        host=...

.EXAMPLE
    .\deploy-godaddy.ps1
#>
[CmdletBinding()]
param(
    [string] $RepositoryRoot = '/home/hyovaj9c6uck/repositories/babybeats',
    [string] $Branch         = 'master'
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$credFile = Join-Path $root '.cpanel-api-token'

function Write-Step { param($m) Write-Host "`n==> $m" -ForegroundColor Cyan }
function Write-Ok   { param($m) Write-Host "    $m" -ForegroundColor Green }

if (-not (Test-Path $credFile)) {
    throw ".cpanel-api-token not found at $credFile. Create it with username=/token=/host= lines."
}

$cred = @{}
Get-Content $credFile | ForEach-Object {
    if ($_ -match '^(\w+)=(.*)$') { $cred[$Matches[1]] = $Matches[2] }
}
foreach ($key in 'username', 'token', 'host') {
    if (-not $cred.ContainsKey($key)) { throw "$credFile is missing a '$key=' line." }
}

# ---------------------------------------------------------------- push to GitHub

Write-Step "Pushing $Branch to GitHub"
git push origin $Branch
if ($LASTEXITCODE -ne 0) { throw "git push failed with exit code $LASTEXITCODE. Nothing was deployed." }
Write-Ok 'Pushed'

# ---------------------------------------------------------------- cPanel API helper

$authHeader = @{ Authorization = "cpanel $($cred.username):$($cred.token)" }
$base = "https://$($cred.host):2083/execute"

function Invoke-Uapi {
    param([string] $Module, [string] $Function, [string] $Method = 'GET')
    $uri = "$base/$Module/$Function"
    $body = @{ repository_root = $RepositoryRoot }
    if ($Method -eq 'GET') {
        Invoke-RestMethod -Uri $uri -Headers $authHeader -Method Get -Body $body
    } else {
        Invoke-RestMethod -Uri $uri -Headers $authHeader -Method Post -Body $body
    }
}

# ---------------------------------------------------------------- pull latest on server

Write-Step 'Pulling latest commit into the server-side repo'
$update = Invoke-Uapi -Module 'VersionControl' -Function 'update' -Method 'GET'
if ($update.errors) { throw "VersionControl/update failed: $($update.errors -join '; ')" }
Write-Ok "Server repo now at $($update.data.last_update.identifier.Substring(0,7))"

# ---------------------------------------------------------------- deploy

Write-Step 'Deploying (running .cpanel.yml tasks into public_html)'
$deploy = Invoke-Uapi -Module 'VersionControlDeployment' -Function 'create' -Method 'POST'
if ($deploy.errors) { throw "VersionControlDeployment/create failed: $($deploy.errors -join '; ')" }
Write-Ok "Deploy queued (deploy_id $($deploy.data.deploy_id))"

Write-Step 'Deployed'
Write-Ok 'https://www.babybeatsllc.com/'
