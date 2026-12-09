$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath '.env.local') { throw '.env.local already exists; preserve it and configure manually.' }
$status = (& npx supabase status -o json | ConvertFrom-Json)
if ($LASTEXITCODE -ne 0 -or -not $status.API_URL) { throw 'Start Supabase first: npm run db:start' }
if (([Uri]$status.API_URL).Host -notin @('127.0.0.1','localhost')) { throw 'Expected local Supabase.' }
$lines = @('NEXT_PUBLIC_APP_URL=http://localhost:3000', "NEXT_PUBLIC_SUPABASE_URL=$($status.API_URL)", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$($status.PUBLISHABLE_KEY)", "SUPABASE_SERVICE_ROLE_KEY=$($status.SERVICE_ROLE_KEY)", 'GRAFIS_DEMO_SEED=true', 'APP_TIMEZONE=Asia/Jakarta', 'DRIVE_MODE=manual')
[IO.File]::WriteAllLines((Join-Path (Get-Location) '.env.local'), $lines, [Text.UTF8Encoding]::new($false))
Write-Output 'Local configuration written to ignored .env.local; no credentials printed.'
