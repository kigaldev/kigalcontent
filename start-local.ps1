#Requires -Version 5.1
& "$PSScriptRoot\scripts\install-local-stack-autostart.ps1" -StartNow @args
exit $LASTEXITCODE
