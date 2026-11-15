# Contrôle du fichier de préparation 2MLA dans le vrai Excel (COM), sur une copie dans %TEMP% : ouverture sans réparation, titres des lignes 2 et 3 de l'onglet Revue, listes déroulantes (Etat, Causes, Criticité) et leurs valeurs, couleurs de période et de réponse lues par DisplayFormat ; puis « Non » et une cause saisis sur une ligne de la période précédente, classeur enregistré sous un autre nom pour la relecture.
# Évolutions (A69 à A72) : onglet Planning global (titres, lignes, volets figés, filtre), « Fait » en P (titre, liste Oui / Non), colonnes ajoutées, notes de la version précédente ; avec -Fait, « Oui » posé en P sur la ligne de cet ID activité.
#   controle-excel-2mla.ps1 -Classeur <préparation.xlsx> -Sortie <rempli.xlsx> [-Fait <ID activité>]   -> une ligne JSON : constats et saisie faite
param([Parameter(Mandatory)][string]$Classeur, [Parameter(Mandatory)][string]$Sortie, [string]$Fait = "")
$ErrorActionPreference = "Stop"
# La ligne JSON sort en UTF-8 : le scénario Node la lit telle quelle.
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$copie = Join-Path $env:TEMP ("mplan-2mla-" + [guid]::NewGuid().ToString("N") + ".xlsx")
Copy-Item -LiteralPath $Classeur $copie
$avant = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue | ForEach-Object FullName)
$dejaLa = @(Get-Process EXCEL -ErrorAction SilentlyContinue | ForEach-Object Id)
$excel = New-Object -ComObject Excel.Application
$lancee = @(Get-Process EXCEL -ErrorAction SilentlyContinue | Where-Object { $dejaLa -notcontains $_.Id } | ForEach-Object Id)
# Style de référence du poste, rendu avant de quitter : COM peut le laisser en L1C1.
$style = $excel.ReferenceStyle
# Couleur d'Excel (BGR) d'une couleur écrite RRGGBB.
function Couleur([string]$hex) { [Convert]::ToInt32($hex.Substring(4, 2) + $hex.Substring(2, 2) + $hex.Substring(0, 2), 16) }
$constats = [ordered]@{}
try {
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    $excel.ReferenceStyle = 1
    $wb = $excel.Workbooks.Open($copie)
    $journaux = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue | Where-Object { $avant -notcontains $_.FullName } | ForEach-Object Name)
    $constats.ouvertSansReparation = (-not ($wb.Name -match "R.par|Repaired")) -and $journaux.Count -eq 0
    $ws = $wb.Worksheets.Item("Revue")
    $constats.feuilles = (@($wb.Worksheets | ForEach-Object { "$($_.Name):$($_.Visible)" }) -join ", ")

    # Titres de la trame.
    $bandeaux = @("B2", "C2", "H2", "K2", "L2") | ForEach-Object { $ws.Range($_).Text }
    $constats.bandeaux = $bandeaux -join " | "
    $constats.bandeauxConformes = ($bandeaux -join "|") -eq "2: Tri|1: Copier/coller les données  planning|3: Prépa|Date BiM-1|Date BiM-1"
    $titres = @(2..15 | ForEach-Object { $ws.Cells.Item(3, $_).Text })
    $constats.titres = $titres -join " | "
    $constats.titresConformes = $titres[0] -eq "Période" -and $titres[1] -eq "ID activité" -and $titres[6] -like "Adhérence*" -and $titres[7] -like "Robustesse*" -and $titres[13] -eq "Impact / criticité"

    # Listes déroulantes : type liste (3), source nommée, valeurs de la source.
    $listes = [ordered]@{}
    foreach ($colonne in @("H", "I", "J", "O")) {
        $v = $ws.Range("${colonne}4").Validation
        $source = $v.Formula1
        $valeurs = @($excel.Evaluate($source).Value2 | ForEach-Object { $_ })
        $listes[$colonne] = [ordered]@{ type = $v.Type; source = $source; valeurs = ($valeurs -join " / ") }
    }
    $constats.listes = $listes
    $constats.listesConformes = $listes.H.type -eq 3 -and $listes.H.valeurs -eq "Oui / Non / N/A" -and $listes.I.valeurs -eq "Oui / Non / N/A" -and $listes.O.valeurs -eq "Critique / Sous-critique / Pas critique" -and $listes.J.valeurs.StartsWith("Priorité/Stratégie / Ressources") -and ($listes.J.valeurs -split " / ").Count -eq 19

    # Couleurs de période sur B (une cellule de chaque période) et de réponse sur H:I.
    $derniere = $ws.Cells.Item($ws.Rows.Count, 3).End(-4162).Row
    $attendues = @{ "[Periode 1]" = "FFE699"; "[Periode 1,2]" = "BDD7EE"; "[Periode 2]" = "C6E0B4" }
    $periodes = [ordered]@{}
    foreach ($p in $attendues.Keys) {
        foreach ($r in 4..$derniere) {
            if ($ws.Cells.Item($r, 2).Value2 -eq $p) { $periodes[$p] = ($ws.Cells.Item($r, 2).DisplayFormat.Interior.Color -eq (Couleur $attendues[$p])); break }
        }
    }
    $constats.couleursPeriode = $periodes
    $constats.couleursPeriodeConformes = $periodes.Count -eq 3 -and -not ($periodes.Values -contains $false)

    # Saisie du titulaire : « Non » et une cause sur la première ligne de la période précédente qui n'a pas déjà « Non ».
    $ligne = $null
    foreach ($r in 4..$derniere) {
        if ($ws.Cells.Item($r, 2).Value2 -ne "[Periode 2]" -and $ws.Cells.Item($r, 8).Value2 -ne "Non") { $ligne = $r; break }
    }
    if ($null -eq $ligne) { throw "Aucune ligne de la période précédente sans « Non » dans $Classeur (lignes 4 à $derniere)." }
    $cause = ($listes.J.valeurs -split " / ")[1]
    $ws.Cells.Item($ligne, 8).Value2 = "Non"
    $ws.Cells.Item($ligne, 10).Value2 = $cause
    $id = $ws.Cells.Item($ligne, 3).Text
    $constats.saisie = [ordered]@{ ligne = $ligne; id = $id; adherence = "Non"; cause = $cause }
    $couleurNon = $ws.Cells.Item($ligne, 8).DisplayFormat.Interior.Color
    $oui = $null
    foreach ($r in 4..$derniere) { foreach ($c in 8, 9) { if ($null -eq $oui -and $ws.Cells.Item($r, $c).Value2 -eq "Oui") { $oui = $ws.Cells.Item($r, $c) } } }
    if ($null -eq $oui) {
        # Aucun « Oui » dans le fichier : un « Oui » posé en robustesse d'une autre ligne, pour lire sa couleur.
        $autre = if ($ligne -lt $derniere) { $ligne + 1 } else { 4 }
        $ws.Cells.Item($autre, 9).Value2 = "Oui"
        $oui = $ws.Cells.Item($autre, 9)
        $constats.saisie.ouiPose = "I$autre"
    }
    $constats.couleursReponse = [ordered]@{ non = ($couleurNon -eq (Couleur "FFC7CE")); oui = ($oui.DisplayFormat.Interior.Color -eq (Couleur "C6EFCE")) }
    $constats.couleursReponseConformes = $constats.couleursReponse.non -and $constats.couleursReponse.oui

    # R-fichier-2mla : « Fait » en P (liste Oui / Non), colonnes ajoutées après P, en gris ; notes de cellule de la version précédente sur Début et Fin.
    $p = $ws.Range("P4").Validation
    $constats.fait = [ordered]@{ titre = $ws.Range("P3").Text; type = $p.Type; source = $p.Formula1 }
    # La source de la liste est rendue avec le séparateur de liste du poste (« ; » en français).
    $constats.faitConforme = $constats.fait.titre -eq "Fait" -and $constats.fait.type -eq 3 -and $constats.fait.source -match "^Oui[,;]Non$"
    $ajoutees = @()
    for ($c = 17; $ws.Cells.Item(3, $c).Text -ne ""; $c++) { $ajoutees += $ws.Cells.Item(3, $c).Text }
    $constats.colonnesAjoutees = $ajoutees -join " | "
    $constats.colonnesAjouteesGrises = $ajoutees.Count -gt 0 -and $ws.Cells.Item(4, 17).Interior.Color -eq (Couleur "EDEDED")
    $notes = @($ws.Comments | ForEach-Object { "$($_.Parent.Address($false, $false)) $($_.Text())" })
    $constats.notes = $notes.Count
    $constats.notesConformes = $notes.Count -gt 0 -and -not (@($notes | Where-Object { $_ -notmatch "^[FG]\d+ Version précédente : \d\d/\d\d/\d{4} \([+−]\d+ j ouvrés\)$" }).Count)
    $constats.notesExemple = if ($notes.Count) { $notes[0] } else { "" }

    # A71 : onglet Planning global, après Revue : titres, une ligne par tâche, récapitulatives en gras, volets figés, filtre.
    $g = $wb.Worksheets.Item("Planning global")
    $titresGlobal = @(1..9 | ForEach-Object { $g.Cells.Item(1, $_).Text })
    $lignesGlobal = $g.Cells.Item($g.Rows.Count, 1).End(-4162).Row - 1
    $gras = 0
    foreach ($r in 2..($lignesGlobal + 1)) { if ($g.Cells.Item($r, 3).Font.Bold) { $gras++ } }
    $g.Activate()
    $constats.planningGlobal = [ordered]@{ rang = $g.Index; titres = ($titresGlobal -join " | "); lignes = $lignesGlobal; recapitulatives = $gras; filtre = $g.AutoFilterMode; fige = $excel.ActiveWindow.FreezePanes }
    $constats.planningGlobalConforme = $g.Index -eq 2 -and $titresGlobal[0] -eq "ID activité" -and $titresGlobal[8] -eq "Période de la séance" -and $lignesGlobal -gt $derniere - 3 -and $gras -gt 0 -and $g.AutoFilterMode -and $excel.ActiveWindow.FreezePanes
    $ws.Activate()

    # « Oui » en P sur la ligne de l'ID demandé.
    if ($Fait) {
        $ligneFait = $null
        foreach ($r in 4..$derniere) { if ($ws.Cells.Item($r, 3).Text -eq $Fait) { $ligneFait = $r; break } }
        if ($null -eq $ligneFait) { throw "ID activité « $Fait » absent de la colonne C de l'onglet Revue de $Classeur (lignes 4 à $derniere)." }
        $ws.Cells.Item($ligneFait, 16).Value2 = "Oui"
        $constats.saisie.fait = [ordered]@{ ligne = $ligneFait; id = $Fait }
    }

    if (Test-Path -LiteralPath $Sortie) { Remove-Item -LiteralPath $Sortie }
    $wb.SaveAs($Sortie, 51)
    $wb.Close($false)
    $constats.enregistre = Test-Path -LiteralPath $Sortie
    $constats | ConvertTo-Json -Compress -Depth 5
} finally {
    $excel.ReferenceStyle = $style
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
