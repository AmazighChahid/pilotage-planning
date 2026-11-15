# Ouvre un classeur exporté dans Excel par COM, sur une copie, sans alerte : dit s'il a fallu le réparer (nom « [Réparé] », nouveau journal error*.xml dans %TEMP%) et ce qu'il contient ; ferme sans enregistrer.
#   controle-excel.ps1 <classeur.xlsx>   -> une ligne JSON : ouvert, repare, journaux, feuilles, tableaux, cellules
param([Parameter(Mandatory)][string]$Classeur)
$ErrorActionPreference = "Stop"
$copie = Join-Path $env:TEMP ("mplan-controle-" + [guid]::NewGuid().ToString("N") + ".xlsx")
Copy-Item -LiteralPath $Classeur $copie
$avant = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue | ForEach-Object FullName)
# L'instance lancée ici se reconnaît à son numéro de processus : elle seule sera fermée de force si elle survit à Quit().
$dejaLa = @(Get-Process EXCEL -ErrorAction SilentlyContinue | ForEach-Object Id)
$excel = New-Object -ComObject Excel.Application
$lancee = @(Get-Process EXCEL -ErrorAction SilentlyContinue | Where-Object { $dejaLa -notcontains $_.Id } | ForEach-Object Id)
try {
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    $classeurOuvert = $excel.Workbooks.Open($copie)
    $feuilles = @($classeurOuvert.Worksheets | ForEach-Object { $_.Name })
    $tableaux = 0
    foreach ($f in $classeurOuvert.Worksheets) { $tableaux += $f.ListObjects.Count }
    $cellules = $classeurOuvert.Worksheets.Item(1).UsedRange.Cells.Count
    $nom = $classeurOuvert.Name
    $classeurOuvert.Close($false)
    $journaux = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue | Where-Object { $avant -notcontains $_.FullName } | ForEach-Object Name)
    [pscustomobject]@{ ouvert = $true; nom = $nom; repare = ($nom -match "R.par|Repaired"); journaux = $journaux; feuilles = $feuilles; tableaux = $tableaux; cellules = $cellules } | ConvertTo-Json -Compress
} finally {
    $excel.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
    Remove-Item -LiteralPath $copie -ErrorAction SilentlyContinue
    foreach ($id in $lancee) {
        $restant = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($restant) { $restant | Wait-Process -Timeout 5 -ErrorAction SilentlyContinue }
        if (Get-Process -Id $id -ErrorAction SilentlyContinue) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    }
}
