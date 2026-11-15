# Fabrique par COM (MS Project) un petit .mpp d'essai : champs à liste de valeurs et codes hiérarchiques sur des tâches.
param([Parameter(Mandatory)][string]$Sortie)
$ErrorActionPreference = "Stop"
$m = [Type]::Missing

# Identifiants des champs de tâche : 0x0B400000 + index MPP.
$TEXT1 = 188743731; $TEXT2 = 188743734; $TEXT3 = 188743737; $NUMBER1 = 188743767; $DURATION1 = 188743783; $COST1 = 188743786; $DATE1 = 188743945; $OC1 = 188744096; $OC2 = 188744098

$p = New-Object -ComObject MSProject.Application
try {
    $p.DisplayAlerts = $false
    $null = $p.FileNew($m, $m, $m, $m)
    $pr = $p.ActiveProject
    $pr.Title = "Listes de valeurs"

    # Texte 1 « Phase » : liste restreinte.
    $null = $p.CustomFieldRename($TEXT1, "Phase", $m)
    foreach ($v in "Études", "Travaux", "Essais") { $null = $p.CustomFieldValueListAdd($TEXT1, $v, "Phase $v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($TEXT1, 2, 10, $m, $m, $m)
    $null = $p.CustomFieldValueList($TEXT1, $false, $m, $true, $false, $false, 0)
    # Texte 3 « Zone » : liste ouverte, une valeur hors liste.
    $null = $p.CustomFieldRename($TEXT3, "Zone", $m)
    foreach ($v in "Nord", "Sud") { $null = $p.CustomFieldValueListAdd($TEXT3, $v, "Zone $v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($TEXT3, 2, 10, $m, $m, $m)
    $null = $p.CustomFieldValueList($TEXT3, $false, $m, $false, $false, $false, 0)
    # Nombre 1, Coût 1, Date 1, Durée 1 : listes.
    foreach ($v in "10", "20", "30") { $null = $p.CustomFieldValueListAdd($NUMBER1, $v, "N$v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($NUMBER1, 2, 10, $m, $m, $m)
    foreach ($v in "100", "250") { $null = $p.CustomFieldValueListAdd($COST1, $v, "C$v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($COST1, 2, 10, $m, $m, $m)
    foreach ($v in "15/01/2026", "16/02/2026") { $null = $p.CustomFieldValueListAdd($DATE1, $v, "D$v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($DATE1, 2, 10, $m, $m, $m)
    foreach ($v in "1j", "3j") { $null = $p.CustomFieldValueListAdd($DURATION1, $v, "U$v", $m, $m, $m) }
    $null = $p.CustomFieldPropertiesEx($DURATION1, 2, 10, $m, $m, $m)

    # Code hiérarchique 1 « Lot » : deux niveaux séparés par un point.
    $oc = $pr.OutlineCodes.Add($OC1, "Lot")
    $null = $oc.CodeMask.Add(3, $m, ".")
    $null = $oc.CodeMask.Add(3, $m, ".")
    $a = $oc.LookupTable.AddChild("GC", $m)
    $b = $oc.LookupTable.AddChild("ELEC", $m)
    $null = $oc.LookupTable.AddChild("FONDATIONS", $a.UniqueID)
    $null = $oc.LookupTable.AddChild("STRUCTURE", $a.UniqueID)
    $null = $oc.LookupTable.AddChild("CABLAGE", $b.UniqueID)
    # Code hiérarchique 2 : un seul niveau.
    $oc2 = $pr.OutlineCodes.Add($OC2, "Famille")
    $null = $oc2.CodeMask.Add(3, $m, ".")
    $null = $oc2.LookupTable.AddChild("F1", $m)
    $null = $oc2.LookupTable.AddChild("F2", $m)

    # Six tâches.
    $valeurs = @(
        @{ Nom = "Terrassement"; Text1 = "Études"; Text2 = "libre A"; Text3 = "Nord"; Number1 = 10; Cost1 = 100; Date1 = [datetime]"2026-01-15"; Duration1 = "1j"; OC1 = "GC.FONDATIONS"; OC2 = "F1" },
        @{ Nom = "Gros oeuvre"; Text1 = "Travaux"; Text3 = "Hors liste"; Number1 = 30; Cost1 = 250; OC1 = "GC.STRUCTURE"; OC2 = "F2" },
        @{ Nom = "Câblage"; Text1 = "Travaux"; Text2 = "libre B"; Text3 = "Sud"; Date1 = [datetime]"2026-02-16"; Duration1 = "3j"; OC1 = "ELEC.CABLAGE" },
        @{ Nom = "Électricité"; Text1 = "Essais"; Number1 = 20; OC1 = "ELEC" },
        @{ Nom = "Réception"; Text2 = "libre C"; OC1 = "GC" },
        @{ Nom = "Clôture" }
    )
    foreach ($v in $valeurs) {
        $t = $pr.Tasks.Add($v.Nom, $m)
        $t.Duration = 2400
        foreach ($k in "Text1", "Text2", "Text3", "Number1", "Cost1", "Date1") { if ($v.ContainsKey($k)) { try { $t.$k = $v[$k] } catch { "REFUS $($v.Nom) $k = $($v[$k]) : $($_.Exception.Message)" } } }
        if ($v.ContainsKey("Duration1")) { try { $null = $t.SetField($DURATION1, $v.Duration1) } catch { "REFUS $($v.Nom) Duration1 : $($_.Exception.Message)" } }
        if ($v.ContainsKey("OC1")) { $t.OutlineCode1 = $v.OC1 }
        if ($v.ContainsKey("OC2")) { $t.OutlineCode2 = $v.OC2 }
    }
    foreach ($t in $pr.Tasks) { "{0} {1} | T1={2} T2={3} T3={4} N1={5} C1={6} D1={7} U1={8} OC1={9} OC2={10}" -f $t.UniqueID, $t.Name, $t.Text1, $t.Text2, $t.Text3, $t.Number1, $t.Cost1, $t.Date1, $t.Duration1, $t.OutlineCode1, $t.OutlineCode2 }
    $null = $p.FileSaveAs($Sortie)
    "Enregistré : $Sortie"
} catch {
    throw "Ligne $($_.InvocationInfo.ScriptLineNumber) : $($_.Exception.Message)"
} finally {
    $null = $p.FileCloseEx(0, $m, $m)
    $p.Quit()
}
