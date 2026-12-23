$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$backend=Join-Path $root 'backend'
$pg='C:\Program Files\PostgreSQL\17\bin'
if (!(Test-Path -LiteralPath (Join-Path $pg 'initdb.exe'))) { throw 'PostgreSQL 17 doit être installé.' }
$base=Join-Path $env:LOCALAPPDATA 'CorporateSocialNetwork\portfolio-demo'
$data=Join-Path $base 'data'
$config=Join-Path $base 'demo-config.json'
if (!(Test-Path -LiteralPath $config)) {
    if (Test-Path -LiteralPath $data) { throw 'Une base existe sans fichier de configuration. Ne pas la remplacer.' }
    New-Item -ItemType Directory -Force -Path $base | Out-Null
    $settings=@{dbPassword=[guid]::NewGuid().ToString('N');jwt=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N');demoPassword=[guid]::NewGuid().ToString('N').Substring(0,16)}
    $settings | ConvertTo-Json | Set-Content -LiteralPath $config -Encoding utf8
    $pwfile=Join-Path $base 'initial-password.txt'
    Set-Content -LiteralPath $pwfile -Encoding ascii -Value $settings.dbPassword
    & "$pg\initdb.exe" -D $data -U csn_portfolio --auth=scram-sha-256 --pwfile=$pwfile --encoding=UTF8 --locale=C
    if($LASTEXITCODE -ne 0){throw 'Initialisation de la base isolée en échec.'}
    Remove-Item -LiteralPath $pwfile
} else { $settings=Get-Content -Raw -LiteralPath $config | ConvertFrom-Json }
& "$pg\pg_ctl.exe" -D $data status | Out-Null
if($LASTEXITCODE -ne 0){ & "$pg\pg_ctl.exe" -D $data -l (Join-Path $base 'postgres.log') -o '-h 127.0.0.1 -p 55433' -w start; if($LASTEXITCODE -ne 0){throw 'Impossible de démarrer la base de démo.'} }
$env:PGPASSWORD=$settings.dbPassword
$exists=& "$pg\psql.exe" -h 127.0.0.1 -p 55433 -U csn_portfolio -d postgres -w -t -A -c "SELECT 1 FROM pg_database WHERE datname='csn_portfolio'"
if($LASTEXITCODE -ne 0){throw 'Connexion à la base de démo impossible.'}
if($exists -ne '1'){& "$pg\createdb.exe" -h 127.0.0.1 -p 55433 -U csn_portfolio -w csn_portfolio; if($LASTEXITCODE -ne 0){throw 'Création de la base en échec.'}}
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
$env:DATABASE_URL="postgresql://csn_portfolio:$($settings.dbPassword)@127.0.0.1:55433/csn_portfolio?schema=public"
$env:JWT_SECRET=$settings.jwt
$env:ATELIER_DEMO_PASSWORD=$settings.demoPassword
$env:HOST='127.0.0.1'
Set-Location $backend
& .\node_modules\.bin\prisma.cmd generate
if($LASTEXITCODE -ne 0){throw 'Génération Prisma en échec.'}
& .\node_modules\.bin\prisma.cmd migrate deploy
if($LASTEXITCODE -ne 0){throw 'Migration de la base de démo en échec.'}
node.exe seed-portfolio.cjs
if($LASTEXITCODE -ne 0){throw 'Jeu de données de démo en échec.'}
Write-Host "Démo locale : omar@demo.invalid (mot de passe de démonstration : $($settings.demoPassword))"
npm.cmd run start:dev
