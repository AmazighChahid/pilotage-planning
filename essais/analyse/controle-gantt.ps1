# Contrôle par Office des Gantt exportés par l'écran Gantt de l'analyse : chaque .pptx passe controle-pptx.ps1, chaque .xlsx controle-excel.ps1 (ouvert sans réparation), puis ses barres sont relevées dans la frise.
# Une barre du classeur est une mise en forme conditionnelle : une ligne du tableau en a une si une cellule de sa frise est peinte, hors la colonne de la date d'état.
#   controle-gantt.ps1 <fichier.pptx | fichier.xlsx> [...]   -> une ligne JSON par fichier, puis « n fichiers conformes sur m » ; code 1 si un fichier ne l'est pas
param([Parameter(Mandatory)][string[]]$Fichiers)
$ErrorActionPreference = "Stop"
$essais = Split-Path $PSScriptRoot -Parent

# Lignes du tableau du classeur qui portent une barre ou un jalon peint dans la frise ; ferme Excel sans enregistrer.
function Get-BarresExcel([string]$Classeur) {
    $copie = Join-Path $env:TEMP ("mplan-barres-" + [guid]::NewGuid().ToString("N") + ".xlsx")
    Copy-Item -LiteralPath $Classeur $copie
    $dejaLa = @(Get-Process EXCEL -ErrorAction SilentlyContinue | ForEach-Object Id)
    $excel = New-Object -ComObject Excel.Application
    $lancee = @(Get-Process EXCEL -ErrorAction SilentlyContinue | Where-Object { $dejaLa -notcontains $_.Id } | ForEach-Object Id)
    try {
        $excel.Visible = $false
        $excel.DisplayAlerts = $false
        $ouvert = $excel.Workbooks.Open($copie)
        $feuille = $ouvert.Worksheets.Item(1)
        if ($feuille.ListObjects.Count -lt 1) { throw "Classeur « $Classeur » : aucun tableau dans la feuille « $($feuille.Name) »." }
        $tableau = $feuille.ListObjects.Item(1)
        $entete = $tableau.HeaderRowRange.Row
        $premiere = $tableau.DataBodyRange.Row
        $derniere = $premiere + $tableau.DataBodyRange.Rows.Count - 1
        $debutFrise = $tableau.Range.Column + $tableau.Range.Columns.Count
        $finFrise = $feuille.UsedRange.Column + $feuille.UsedRange.Columns.Count - 1
        $peinte = { param($c) [double]$c.DisplayFormat.Interior.Color -ne [double]$c.Interior.Color }
        # Colonne de la date d'état : son en-tête est peint par sa mise en forme conditionnelle.
        $dateEtat = @($debutFrise..$finFrise | Where-Object { & $peinte $feuille.Cells.Item($entete, $_) })
        $lignes = 0
        $avecBarre = 0
        for ($r = $premiere; $r -le $derniere; $r++) {
            if (-not $feuille.Cells.Item($r, 1).Text) { continue }
            $lignes++
            foreach ($c in $debutFrise..$finFrise) {
                if ($dateEtat -contains $c) { continue }
                $cellule = $feuille.Cells.Item($r, $c)
                if ((& $peinte $cellule) -or $cellule.Text) { $avecBarre++; break }
            }
        }
        $ouvert.Close($false)
        [pscustomobject]@{ lignes = $lignes; lignesAvecBarre = $avecBarre; colonnesFrise = $finFrise - $debutFrise + 1; colonneDateEtat = $dateEtat.Count -eq 1 }
    } finally {
        $excel.Quit()
        [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
        Remove-Item -LiteralPath $copie -ErrorAction SilentlyContinue
        foreach ($id in $lancee) {
            if (Get-Process -Id $id -ErrorAction SilentlyContinue) { Wait-Process -Id $id -Timeout 5 -ErrorAction SilentlyContinue }
            if (Get-Process -Id $id -ErrorAction SilentlyContinue) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
        }
    }
}

$conformes = 0
foreach ($fichier in $Fichiers) {
    $chemin = (Resolve-Path -LiteralPath $fichier).Path
    $extension = [IO.Path]::GetExtension($chemin).ToLowerInvariant()
    if ($extension -eq ".pptx") {
        $bilan = & (Join-Path $essais "controle-pptx.ps1") -Presentation $chemin | ConvertFrom-Json
        $ok = $bilan.ouvert -and $bilan.diapositives -gt 0 -and ($bilan.natives + $bilan.libres) -gt 0
    } elseif ($extension -eq ".xlsx") {
        $bilan = & (Join-Path $essais "controle-excel.ps1") -Classeur $chemin | ConvertFrom-Json
        $barres = Get-BarresExcel $chemin
        $bilan | Add-Member -NotePropertyName barres -NotePropertyValue $barres
        $ok = $bilan.ouvert -and -not $bilan.repare -and $bilan.journaux.Count -eq 0 -and $barres.lignes -gt 0 -and $barres.lignesAvecBarre -eq $barres.lignes
    } else {
        throw "controle-gantt.ps1 : « $chemin » n'est ni un .pptx ni un .xlsx."
    }
    if ($ok) { $conformes++ }
    [pscustomobject]@{ fichier = Split-Path $chemin -Leaf; conforme = [bool]$ok; bilan = $bilan } | ConvertTo-Json -Compress -Depth 4
}
Write-Output "$conformes fichiers conformes sur $($Fichiers.Count)"
if ($conformes -ne $Fichiers.Count) { exit 1 }
