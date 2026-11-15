# Enchaîne tous les essais d'Analyse planning : essais unitaires (Vitest, Master plan compris), contrôle des types et construction de la page d'analyse, puis chaque scénario Edge de ce dossier sur son port de débogage, vérifié libre, et les contrôles Excel et PowerPoint par COM des fichiers exportés ; tableau final « essai, résultat, détail ».
#   .\tout.ps1                                 atelier mplan-an-h ; captures et téléchargements dans <atelier>\captures
#   .\tout.ps1 -Atelier mplan-x                 autre atelier
#   .\tout.ps1 -Seulement recette-xer,socle    ces essais seulement (noms de la colonne « Essai »), sans les essais unitaires
#   .\tout.ps1 -Sauf charge                    tout, sauf ces essais
#   .\tout.ps1 -Port 9376                      port de débogage d'Edge de tous les scénarios (un à la fois)
# Chaque scénario reçoit l'atelier (ou un dossier de travail dedans) et le port : aucun n'écrit dans l'atelier d'un lot.
param([string]$Atelier = "mplan-an-h", [int]$Port = 9376, [string[]]$Seulement = @(), [string[]]$Sauf = @())
$ErrorActionPreference = "Stop"
$app = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$construire = Join-Path $app "construire.ps1"
$dossier = Join-Path $env:LOCALAPPDATA "Temp\$Atelier"
$captures = Join-Path $dossier "captures"
$pageAnalyse = Join-Path $dossier "dist-analyse\analyse.html"
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"

# Scénarios : nom de l'essai, fichier, port de débogage, banc à construire (vide : la page d'analyse), arguments, dossier des téléchargements à contrôler par Office (vide : aucun contrôle).
# Arguments : socle et qualite <page> <dossier> <port> ; chemins, deuxmla et gantt --atelier= --port= (page lue dans l'atelier, travail dans <atelier>\essai ou <atelier>\captures-gantt-<mode>) ; recette <page> <dossier> <format> <port> ; charge --atelier= --port= (gros jeu dans <atelier>\gros, fabriqué s'il manque).
$s = $captures
$scenarios = @(
    @{ Nom = "socle"; Fichier = "socle"; Port = $Port; Banc = ""; Arguments = @($pageAnalyse, "$s\socle", $Port); Office = "" },
    @{ Nom = "qualite"; Fichier = "qualite"; Port = $Port; Banc = ""; Arguments = @($pageAnalyse, "$s\qualite", $Port); Office = "" },
    @{ Nom = "chemins"; Fichier = "chemins"; Port = $Port; Banc = ""; Arguments = @("--atelier=$dossier", "--port=$Port"); Office = "" },
    @{ Nom = "deuxmla"; Fichier = "deuxmla"; Port = $Port; Banc = ""; Arguments = @("--atelier=$dossier", "--port=$Port"); Office = "" },
    @{ Nom = "deuxmla-preparation"; Fichier = "deuxmla-preparation"; Port = $Port; Banc = ""; Arguments = @("--atelier=$dossier", "--port=$Port"); Office = "" },
    @{ Nom = "deuxmla-xer"; Fichier = "deuxmla-xer"; Port = $Port; Banc = ""; Arguments = @("--atelier=$dossier", "--port=$Port"); Office = "" },
    @{ Nom = "gantt-banc"; Fichier = "gantt"; Port = $Port; Banc = "analyse/ecrans/gantt"; Arguments = @("banc", "--atelier=$dossier", "--port=$Port"); Office = "$dossier\captures-gantt-banc\telechargements" },
    @{ Nom = "gantt-exemple"; Fichier = "gantt"; Port = $Port; Banc = ""; Arguments = @("exemple", "--atelier=$dossier", "--port=$Port"); Office = "$dossier\captures-gantt-exemple\telechargements" },
    @{ Nom = "gantt-xer"; Fichier = "gantt"; Port = $Port; Banc = ""; Arguments = @("xer", "--atelier=$dossier", "--port=$Port"); Office = "$dossier\captures-gantt-xer\telechargements" },
    @{ Nom = "gantt-xml"; Fichier = "gantt"; Port = $Port; Banc = ""; Arguments = @("xml", "--atelier=$dossier", "--port=$Port"); Office = "$dossier\captures-gantt-xml\telechargements" },
    @{ Nom = "recette-xer"; Fichier = "recette"; Port = $Port; Banc = ""; Arguments = @($pageAnalyse, "$s\recette-xer", "xer", $Port); Office = "$s\recette-xer\telechargements" },
    @{ Nom = "recette-xml"; Fichier = "recette"; Port = $Port; Banc = ""; Arguments = @($pageAnalyse, "$s\recette-xml", "xml", $Port); Office = "$s\recette-xml\telechargements" },
    @{ Nom = "charge"; Fichier = "charge"; Port = $Port; Banc = ""; Arguments = @("--atelier=$dossier", "--port=$Port"); Office = "" }
)
if ($Seulement.Count) { $scenarios = @($scenarios | Where-Object { $Seulement -contains $_.Nom }) }
$scenarios = @($scenarios | Where-Object { $Sauf -notcontains $_.Nom })

$bilan = New-Object System.Collections.Generic.List[object]
function Noter([string]$essai, [bool]$ok, [string]$detail) {
    $bilan.Add([pscustomobject]@{ Essai = $essai; Resultat = $(if ($ok) { "passé" } else { "ÉCHEC" }); Detail = $detail })
}
# Lance un scénario Node et note son résultat : dernière ligne « n constats sur m », lignes ECHEC.
function Jouer([string]$nom, [string]$fichier, [string[]]$arguments) {
    $sortie = & node (Join-Path $PSScriptRoot "$fichier.mjs") @arguments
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
# Contrôle par Office (controle-gantt.ps1) des .pptx et .xlsx de Gantt qu'un scénario vient de télécharger ; le registre des écarts et le fichier de préparation 2MLA de la recette n'en sont pas (le second a son contrôle, controle-excel-2mla.ps1, joué par deuxmla.mjs).
function ControlerOffice([string]$nom, [string]$telechargements) {
    $fichiers = @(Get-ChildItem $telechargements -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".pptx", ".xlsx" -and $_.Name -notlike "Registre *" -and $_.Name -notlike "2MLA *" } | ForEach-Object FullName)
    if (-not $fichiers.Count) { Noter "$nom : Office" $false "aucun .pptx ni .xlsx dans $telechargements"; return }
    # Appel dans ce processus : « powershell -File » ne lie qu'un seul fichier au paramètre tableau -Fichiers.
    # Le script ne sort par « exit 1 » qu'en cas de fichier non conforme : le code part de 0.
    $global:LASTEXITCODE = 0
    try { $sortie = & (Join-Path $PSScriptRoot "controle-gantt.ps1") -Fichiers $fichiers; $code = $LASTEXITCODE }
    catch { Noter "$nom : Office" $false "controle-gantt.ps1 -Fichiers $($fichiers -join ', ') : $($_.Exception.Message)"; return }
    $sortie | ForEach-Object { Write-Output "  [$nom : Office] $_" }
    $resume = @($sortie | Where-Object { $_ -match "fichiers conformes sur" }) | Select-Object -Last 1
    $refus = @($sortie | Where-Object { $_ -match '"conforme":false' } | ForEach-Object { ($_ | ConvertFrom-Json).fichier }) -join ", "
    Noter "$nom : Office" ($code -eq 0) "$resume $(if ($refus) { "non conformes : $refus" })".Trim()
}

if (-not $Seulement.Count) {
    try {
        $sortie = & $construire -Atelier $Atelier -Essais "."
        $sortie | ForEach-Object { Write-Output "  [vitest] $_" }
        $compte = @($sortie | Where-Object { $_ -match "^\s*(Test Files|Tests)\s" } | ForEach-Object { $_.Trim() -replace "\s+", " " }) -join " ; "
        Noter "Essais unitaires (Vitest)" $true $compte
    } catch { Noter "Essais unitaires (Vitest)" $false $_.Exception.Message }
}
try { & $construire -Outil analyse -Atelier $Atelier | Out-Null; Noter "Contrôle des types et construction" $true $pageAnalyse }
catch { Noter "Contrôle des types et construction" $false $_.Exception.Message; $bilan | Format-Table -AutoSize -Wrap; exit 1 }
New-Item -ItemType Directory -Force $captures | Out-Null

foreach ($e in $scenarios) {
    if (-not (PortLibre $e.Nom $e.Port)) { continue }
    # Le banc se construit dans l'atelier (dist-banc\banc.html), où gantt.mjs le lit.
    if ($e.Banc) {
        try { & $construire -Atelier $Atelier -Banc $e.Banc | Out-Null }
        catch { Noter $e.Nom $false "banc $($e.Banc) non construit : $($_.Exception.Message)"; continue }
    }
    Jouer $e.Nom $e.Fichier ([string[]]$e.Arguments)
    if ($e.Office) { ControlerOffice $e.Nom $e.Office }
}

$bilan | Format-Table -AutoSize -Wrap
if (@($bilan | Where-Object { $_.Resultat -ne "passé" }).Count) { exit 1 }
