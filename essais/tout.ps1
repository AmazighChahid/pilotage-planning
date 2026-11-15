# Enchaîne tous les essais de Master plan : essais unitaires (Vitest), impression, contrôle des types et construction, puis chaque scénario Edge sur son banc ou sur la page construite (un port de débogage par scénario, vérifié libre), et l'ouverture du PowerPoint exporté.
#   .\tout.ps1                          atelier mplan-recette ; captures, profils d'Edge et téléchargements dans l'atelier
#   .\tout.ps1 -Atelier mplan-x          autre atelier
#   .\tout.ps1 -Seulement scenario      un seul scénario (nom du fichier .mjs sans extension), sans les essais unitaires
param([string]$Atelier = "mplan-recette", [string]$Seulement = "")
$ErrorActionPreference = "Stop"
$app = Split-Path $PSScriptRoot -Parent
$construire = Join-Path $app "construire.ps1"
$dossier = Join-Path $env:LOCALAPPDATA "Temp\$Atelier"
# Tout ce que les scénarios écrivent (profils d'Edge, téléchargements, captures, fichiers fabriqués) reste dans l'atelier.
$captures = Join-Path $dossier "captures"
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"

# Scénarios : fichier, port de débogage (celui écrit dans le scénario), banc à construire (vide : la page de l'application).
$scenarios = @(
    @{ Nom = "etat"; Port = 9351; Banc = "etat" },
    @{ Nom = "editeur"; Port = 9356; Banc = "editeur" },
    @{ Nom = "affectation"; Port = 9357; Banc = "panneaux/affectation" },
    @{ Nom = "proprietes"; Port = 9358; Banc = "panneaux/proprietes" },
    @{ Nom = "instantanes"; Port = 9359; Banc = "panneaux/instantanes" },
    @{ Nom = "ecrans"; Port = 9355; Banc = "" },
    @{ Nom = "scenario"; Port = 9361; Banc = "" },
    @{ Nom = "saisie"; Port = 9391; Banc = "" }
)
if ($Seulement) { $scenarios = @($scenarios | Where-Object { $_.Nom -eq $Seulement }) }
if (-not $scenarios.Count) { throw "Scénario inconnu : $Seulement" }

$bilan = New-Object System.Collections.Generic.List[object]
function Noter([string]$essai, [bool]$ok, [string]$detail) {
    $bilan.Add([pscustomobject]@{ Essai = $essai; Resultat = $(if ($ok) { "passé" } else { "ÉCHEC" }); Detail = $detail })
}
# Lance un scénario Node et note son résultat : dernière ligne « n constats sur m », lignes ECHEC.
function Jouer([string]$nom, [string[]]$arguments) {
    $sortie = & node (Join-Path $PSScriptRoot "$nom.mjs") @arguments
    $code = $LASTEXITCODE
    $sortie | ForEach-Object { Write-Output "  [$nom] $_" }
    $resume = @($sortie | Where-Object { $_ -match "constats sur" }) | Select-Object -Last 1
    $echecs = @($sortie | Where-Object { $_ -match "^ECHEC" }) -join " / "
    Noter $nom ($code -eq 0) "$resume $echecs".Trim()
}
function PortLibre([string]$nom, [int]$port) {
    $ecoute = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    if ($ecoute.Count) { Noter $nom $false "port $port occupé (processus $($ecoute[0].OwningProcess)) : scénario non lancé" }
    return -not $ecoute.Count
}

if (-not $Seulement) {
    try { & $construire -Atelier $Atelier -Essais "."; Noter "Essais unitaires (Vitest)" $true "construire.ps1 -Essais ." }
    catch { Noter "Essais unitaires (Vitest)" $false $_.Exception.Message }
    # Les essais unitaires viennent d'écrire les documents d'impression dans l'atelier : Edge les imprime en PDF.
    if (PortLibre "impression" 9360) { Jouer "impression" @($dossier) }
}
try { & $construire -Atelier $Atelier; Noter "Contrôle des types et construction" $true "$dossier\dist\index.html" }
catch { Noter "Contrôle des types et construction" $false $_.Exception.Message; $bilan | Format-Table -AutoSize -Wrap; exit 1 }
$pageApp = Join-Path $dossier "dist\index.html"
New-Item -ItemType Directory -Force $captures | Out-Null

foreach ($s in $scenarios) {
    if (-not (PortLibre $s.Nom $s.Port)) { continue }
    $cible = $pageApp
    if ($s.Banc) {
        try { & $construire -Atelier $Atelier -Banc $s.Banc | Out-Null }
        catch { Noter $s.Nom $false "banc $($s.Banc) non construit : $($_.Exception.Message)"; continue }
        $cible = Join-Path $dossier "dist-banc\banc.html"
    }
    Jouer $s.Nom @($cible, $captures)
}

# Le PowerPoint que la recette vient d'exporter s'ouvre dans PowerPoint : des formes, aucune image.
$pptx = Get-ChildItem (Join-Path $captures "recette\telechargements") -Filter *.pptx -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($pptx) {
    try {
        $lu = & (Join-Path $PSScriptRoot "controle-pptx.ps1") $pptx.FullName | ConvertFrom-Json
        Noter "PowerPoint exporté ouvert dans PowerPoint" ($lu.ouvert -and $lu.diapositives -ge 1 -and $lu.formes -gt 20 -and $lu.images -eq 0) "$($lu.diapositives) diapositive(s), $($lu.formes) formes dont $($lu.natives) natives et $($lu.libres) libres, $($lu.textes) avec texte, $($lu.images) image(s)"
    } catch { Noter "PowerPoint exporté ouvert dans PowerPoint" $false $_.Exception.Message }
}

$bilan | Format-Table -AutoSize -Wrap
if (@($bilan | Where-Object { $_.Resultat -ne "passé" }).Count) { exit 1 }
