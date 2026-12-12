<#
.SYNOPSIS
    Publishes Baby Beats and deploys it to IIS on the production VM over Web Deploy.

.DESCRIPTION
    Called by deploy.bat. Prompts for the user name (Enter keeps the default) and the
    deployment password (never stored, never echoed),
    runs `dotnet publish`, then syncs the output to the remote site over HTTPS on port 8172.

    Use -WhatIf first. It asks the server exactly what would change and prints the list
    without touching anything.

.EXAMPLE
    .\deploy.ps1 -WhatIf
.EXAMPLE
    .\deploy.ps1
#>
[CmdletBinding()]
param(
    [string] $Server        = 'datahoney-vm-web-prod-1.northcentralus.cloudapp.azure.com',
    [string] $SiteName      = 'www.babybeatsllc.com',
    [string] $UserName      = 'deploy.babybeats',
    [int]    $Port          = 8172,
    [string] $Configuration = 'Release',

    # Supply the password non-interactively (CI, or a secret from a vault).
    # Leave it out and the script prompts, which is the normal path.
    [System.Security.SecureString] $Password,

    # Show what would change on the server, then stop.
    [switch] $WhatIf,

    # Reuse the existing publish folder instead of rebuilding.
    [switch] $SkipPublish
)

$ErrorActionPreference = 'Stop'
$root       = $PSScriptRoot
$project    = Join-Path $root 'src\BabyBeats.Web'
$publishDir = Join-Path $root 'publish'

function Write-Step { param($m) Write-Host "`n==> $m" -ForegroundColor Cyan }
function Write-Ok   { param($m) Write-Host "    $m" -ForegroundColor Green }
function Write-Warn { param($m) Write-Host "    $m" -ForegroundColor Yellow }

# ---------------------------------------------------------------- prerequisites

Write-Step 'Checking prerequisites'

$msdeploy = @(
    "$env:ProgramFiles\IIS\Microsoft Web Deploy V3\msdeploy.exe",
    "${env:ProgramFiles(x86)}\IIS\Microsoft Web Deploy V3\msdeploy.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $msdeploy) {
    throw "msdeploy.exe not found. Install Web Deploy 3.6 from https://aka.ms/webdeploy and re-run."
}
Write-Ok "Web Deploy: $msdeploy"

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw 'The .NET SDK is not on PATH.'
}
Write-Ok "dotnet SDK: $(dotnet --version)"

if (-not (Test-Path $project)) {
    throw "Project not found at $project. Run this script from the repository root."
}

# ---------------------------------------------------------------- credentials

Write-Step "Signing in to $Server"
Write-Host "    Site:  $SiteName"

# Offer the default user name and let Enter accept it. Skipped when -UserName is given,
# or when -Password is given (a non-interactive run such as CI must never wait on a prompt).
if (-not $PSBoundParameters.ContainsKey('UserName') -and -not $Password) {
    $entered = Read-Host -Prompt "    User [$UserName]"
    if ($entered.Trim()) { $UserName = $entered.Trim() }
} else {
    Write-Host "    User:  $UserName"
}

$secure = if ($Password) { $Password } else { Read-Host -Prompt '    Password' -AsSecureString }
if ($secure.Length -eq 0) { throw 'No password entered. Nothing was deployed.' }

# Held in plain text only for the msdeploy call, then wiped from memory below.
# Deliberately NOT named $password: PowerShell variable names are case-insensitive, so
# that would collide with the [SecureString] $Password parameter and fail to assign.
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

# ---------------------------------------------------------------- publish

if ($SkipPublish) {
    if (-not (Test-Path $publishDir)) { throw "-SkipPublish was given but $publishDir does not exist." }
    Write-Step 'Skipping publish, reusing existing output'
} else {
    Write-Step "Publishing ($Configuration)"
    if (Test-Path $publishDir) { Remove-Item $publishDir -Recurse -Force }

    dotnet publish $project -c $Configuration -o $publishDir --nologo
    if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed with exit code $LASTEXITCODE. Nothing was deployed." }
}

$dll = Join-Path $publishDir 'BabyBeats.Web.dll'
if (-not (Test-Path $dll)) { throw "Publish output looks wrong: $dll is missing." }
Write-Ok "Published to $publishDir"

# ---------------------------------------------------------------- deploy

# Every value is individually quoted. The repository path contains a space, and the
# password may contain characters msdeploy would otherwise read as argument syntax.
$destination = @(
    "contentPath=`"$SiteName`""
    "computerName=`"https://${Server}:$Port/msdeploy.axd?site=$SiteName`""
    "userName=`"$UserName`""
    "password=`"$plainPassword`""
    'authType=Basic'
    'includeAcls=False'
) -join ','

$arguments = @(
    '-verb:sync'
    "-source:contentPath=`"$publishDir`""
    "-dest:$destination"
    '-allowUntrusted'                 # the management service usually has a self-signed cert
    '-enableRule:AppOffline'          # drops app_offline.htm so IIS releases the locked DLLs
    '-retryAttempts:3'
    '-retryInterval:2000'
    '-skip:Directory=logs'            # keep stdout logs that live on the server
    '-skip:objectName=filePath,absolutePath=appsettings\.Production\.json$'
)

if ($WhatIf) {
    $arguments += '-whatif'
    $arguments += '-verbose'
    Write-Step 'Dry run - nothing will be changed on the server'
} else {
    Write-Step "Deploying to $SiteName"
}

& $msdeploy @arguments
$code = $LASTEXITCODE

# Do not leave the password sitting in a variable.
$plainPassword = $null
[GC]::Collect()

# ---------------------------------------------------------------- result

if ($code -eq 0) {
    if ($WhatIf) {
        Write-Step 'Dry run finished'
        Write-Ok 'Re-run without -WhatIf to deploy for real.'
    } else {
        Write-Step 'Deployed'
        Write-Ok "https://$SiteName/"
        Write-Warn "Check https://$SiteName/api/health - status must be 'ok'."
    }
    exit 0
}

Write-Host "`n==> Deployment FAILED (exit code $code)" -ForegroundColor Red

switch ($code) {
    -1 {
        Write-Host @"
    ERROR_USER_UNAUTHORIZED is the usual cause. Check, in this order:
      1. The password is correct and has not expired.
      2. The IIS site is named exactly '$SiteName' in IIS Manager.
      3. '$UserName' is granted access to that site under
         IIS Manager > site > IIS Manager Permissions.
      4. Management Service allows 'Windows credentials or IIS Manager credentials',
         and the Management Service Delegation rules permit contentPath for this user.
"@ -ForegroundColor Yellow
    }
    default {
        Write-Host "    See https://go.microsoft.com/fwlink/?LinkId=221672 for this error code." -ForegroundColor Yellow
    }
}

exit $code
