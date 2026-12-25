# Assemble the offline About panel from repository inputs. No runtime fetches.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Template,
    [string]$Timestamp = '',
    [string]$Variant = ''
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent $PSScriptRoot
function Read-InfoFile([string]$relative) {
    $value = [IO.File]::ReadAllText((Join-Path $base $relative), [Text.Encoding]::UTF8).Trim()
    if (!$value) { throw "Empty app information file: $relative" }
    return $value.Replace("`r`n", "`n")
}
function Encode-Info([string]$value) { return [Net.WebUtility]::HtmlEncode($value) }
function Read-InfoHash([string]$text) {
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($algorithm.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))).Replace('-', '').ToLowerInvariant() }
    finally { $algorithm.Dispose() }
}
$cfg = Read-InfoFile 'app.config.json' | ConvertFrom-Json
$settings = Read-InfoFile 'src/app-info.json' | ConvertFrom-Json
$version = [string]$cfg.version
if (!$version) { throw 'Missing application version' }
if (!$Timestamp) { $Timestamp = [DateTime]::UtcNow.ToString('o') }
$utc = [DateTimeOffset]::Parse($Timestamp, [Globalization.CultureInfo]::InvariantCulture).UtcDateTime
$displayTime = $utc.ToString('yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture) + ' UTC'
$license = Read-InfoFile 'LICENSE'
$licenseName = [string]$settings.license
if (!$licenseName -or !$license.Contains([string]$settings.licenseHeading)) { throw 'Check the app license and src/app-info.json' }
$repo = [string]$settings.repository
if (($cfg.PSObject.Properties.Name -contains 'repository') -and $cfg.repository) {
    $owner = [string]$cfg.repository.owner
    $name = [string]$cfg.repository.name
    if ($owner -and $name -and $owner -ne 'OWNER') { $repo = "$owner/$name" }
    elseif ([string]$cfg.slug -ne 'single-html-app-starter') { $repo = '' }
}
$project = ''
$revision = ''
if ($repo) {
    if ($repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') { throw 'Invalid GitHub repository name' }
    $project = "https://github.com/$repo"
    # A downloaded source tree may have no Git metadata. Do not guess a tag.
    if ((Test-Path -LiteralPath (Join-Path $base '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
        $head = git -C $base rev-parse --verify HEAD 2>$null
        if ($LASTEXITCODE -eq 0 -and $head -match '^[0-9a-f]{40}$') {
            $paths = @('src', 'scripts', 'tools', 'LICENSE', 'LICENSE-MIT', 'THIRD_PARTY_NOTICES.md', 'licenses', 'app.config.json', 'dependencies.json', 'dependencies.lock.json', 'build-standalone.ps1', 'build-offline.ps1', 'vendor', 'assets', 'experiments/insertion-poc', '*.lock.json')
            $changes = git -C $base diff --numstat --ignore-cr-at-eol HEAD -- @paths
            if ($LASTEXITCODE -eq 0 -and !$changes) {
                $untracked = git -C $base ls-files --others --exclude-standard -- @paths
                if ($LASTEXITCODE -eq 0 -and !$untracked) { $revision = $head }
            }
        }
    }
}
$source = if ($revision) { "$project/tree/$revision" } else { $project }
$sourceLink = ''
if ($source) {
    $sourceLink = '<a data-bk-source href="' + (Encode-Info $source) + '" rel="noopener noreferrer" target="_blank">' + (Encode-Info $source) + '</a>'
}
$notices = @()
if ($settings.includeNotices) {
    $content = Read-InfoFile 'THIRD_PARTY_NOTICES.md'
    $content = [regex]::Replace($content, '(?s)<!--\s*TEMPLATE:BEGIN\s*-->.*?<!--\s*TEMPLATE:END\s*-->', '').Trim()
    $notices += '<pre>' + (Encode-Info $content) + '</pre>'
}
foreach ($entry in $settings.bundled) {
    $file = [string]$entry.file
    if ($file -notmatch '^licenses/[A-Za-z0-9_./-]+$' -or $file.Contains('..')) { throw "Unexpected license path: $file" }
    $body = Read-InfoFile $file
    if ((Read-InfoHash $body) -ne $entry.sha256) { throw "Review changed license text: $file" }
    $notices += '<details><summary>' + (Encode-Info $entry.name) + '</summary><pre>' + (Encode-Info $body) + '</pre></details>'
}
if (!$Template.Contains('<!--BK:VERSION-->') -or !$Template.Contains('data-bk-license')) { throw 'Missing offline app information markers' }
$values = [ordered]@{
    'NAME' = Encode-Info $cfg.name
    'VERSION' = Encode-Info $version
    'TIME' = Encode-Info $displayTime
    'LICENSE' = Encode-Info $licenseName
    'CREDIT' = Encode-Info $settings.copyright
    'REPO' = Encode-Info $project
    'REV' = Encode-Info $revision
    'VARIANT' = Encode-Info $Variant
    'SOURCELINK' = $sourceLink
    'NOTICES' = $notices -join "`n"
    'ORIGINAL' = Encode-Info $license
}
foreach ($token in $values.Keys) {
    $Template = $Template.Replace(('<!--BK:' + $token + '-->'), [string]$values[$token])
}
if ($Template -match '<!--BK:[A-Z]+-->') { throw "Unresolved app information marker: $($Matches[0])" }
return $Template
