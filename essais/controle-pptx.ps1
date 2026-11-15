# Ouvre une présentation exportée dans PowerPoint par COM (lecture seule, sans fenêtre) : compte diapositives, formes par type et textes ; ferme sans enregistrer.
# PowerPoint n'est quitté que s'il ne tournait pas avant : une présentation ouverte par Jonathan reste ouverte.
#   controle-pptx.ps1 <presentation.pptx>   -> une ligne JSON : ouvert, diapositives, formes, natives, libres, textes, images
param([Parameter(Mandatory)][string]$Presentation)
$ErrorActionPreference = "Stop"
$dejaOuvert = [bool](Get-Process POWERPNT -ErrorAction SilentlyContinue)
$pp = New-Object -ComObject PowerPoint.Application
$bilan = [ordered]@{ ouvert = $false; diapositives = 0; formes = 0; natives = 0; libres = 0; textes = 0; images = 0 }
try {
    # Lecture seule, sans titre, sans fenêtre.
    $p = $pp.Presentations.Open($Presentation, -1, 0, 0)
    $bilan.ouvert = $true
    $bilan.diapositives = $p.Slides.Count
    foreach ($s in $p.Slides) {
        foreach ($f in $s.Shapes) {
            $bilan.formes++
            # Types de forme : 1 forme automatique, 5 forme libre, 13 image, 17 zone de texte.
            switch ([int]$f.Type) { 1 { $bilan.natives++ } 5 { $bilan.libres++ } 13 { $bilan.images++ } }
            if ($f.HasTextFrame -and $f.TextFrame.HasText) { $bilan.textes++ }
        }
    }
    $p.Close()
} finally {
    if (-not $dejaOuvert) { $pp.Quit() }
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($pp)
}
$bilan | ConvertTo-Json -Compress
