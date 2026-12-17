$ErrorActionPreference = "Stop"
Write-Host "Running Netflix Streaming Platform end-to-end verification..." -ForegroundColor Cyan
node scripts/verify-all.mjs
