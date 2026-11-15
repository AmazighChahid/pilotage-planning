# Construit Master plan dans un atelier hors du depot (node_modules n'y a pas sa place), puis le livre ou l'empaquete a la demande.
#   .\construire.ps1                     controle des types, puis construction d'essai dans l'atelier
#   .\construire.ps1 -Atelier mplan-a1    atelier propre a un intervenant : un atelier par construction simultanee
#   .\construire.ps1 -Essais lecture     essais unitaires dont le chemin contient "lecture" ("." : tous), sans construction
#   .\construire.ps1 -SansControle       construction sans controle des types
#   .\construire.ps1 -Banc rendu         page d'essai d'un seul composant : monte src\rendu\banc.tsx, hors de l'application, sans controle des types
#   .\construire.ps1 -Livrer             controle, essais, construction, puis remplacement de "Master plan.html" dans le dossier de livraison
#   .\construire.ps1 -Paquet             controle, essais, construction, puis paquet de diffusion pour un autre poste : archive datee dans Diffusion\ du dossier de livraison (lanceur et Lisez-moi ; page, icone et licences dans Source\)
#   .\construire.ps1 -Outil analyse      la seconde page du meme code, "Analyse planning" (analyse.html, src\analyse\) ; -Livrer la pose dans son dossier de livraison ; -Essais et -Banc valent pour les deux outils
param([string]$Atelier = "mplan", [string]$Essais = "", [string]$Banc = "", [switch]$SansControle, [switch]$Livrer, [switch]$Paquet, [ValidateSet("master", "analyse")][string]$Outil = "master")
$ErrorActionPreference = "Stop"
$projet = $PSScriptRoot
$dossier = Join-Path $env:LOCALAPPDATA "Temp\$Atelier"
# Dossiers de livraison propres au poste, hors depot : construire.local.ps1 definit $livraisons = @{ master = "..."; analyse = "..." }.
$livraisons = @{}
if (Test-Path "$projet\construire.local.ps1") { . "$projet\construire.local.ps1" }
# Chaque outil : le nom de sa page livree, sa commande de construction et la page qu'elle produit.
$outils = @{
    master  = @{ Nom = "Master plan"; Construction = "build"; Page = "dist\index.html"; Icone = @("icone.ico") }
    analyse = @{ Nom = "Analyse planning"; Construction = "build:analyse"; Page = "dist-analyse\analyse.html"; Icone = @("icone-analyse.ico") }
}
$nom = $outils[$Outil].Nom
$livraison = $livraisons[$Outil]
if (($Livrer -or $Paquet) -and -not $livraison) { throw "Dossier de livraison de $nom absent : le definir dans $projet\construire.local.ps1 (`$livraisons = @{ $Outil = ""chemin"" })." }
if ($Paquet -and $Outil -ne "master") { throw "Le paquet de diffusion n'existe que pour Master plan (-Outil master)." }
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
# Les essais lisent le jeu d'essai du projet par ce chemin.
$env:MPLAN_PROJET = $projet
# Ce qui sort du poste ou va au dossier de livraison passe toujours par le controle des types et les essais.
$sortie = $Livrer -or $Paquet

# Seul src\ est mis au miroir : ce que l'intervenant range ailleurs dans l'atelier (profil d'Edge, captures) reste en place.
robocopy "$projet\source" $dossier /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy source -> atelier : code $LASTEXITCODE" }
robocopy "$projet\source\src" "$dossier\src" /MIR /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy source\src -> atelier\src : code $LASTEXITCODE" }
# Licence et journaux des versions (Master plan, Analyse planning) sont tenus a la racine de app\ (publication) ; chaque page les embarque (A propos) depuis la racine de l'atelier.
Copy-Item "$projet\LICENSE", "$projet\CHANGELOG.md", "$projet\CHANGELOG-analyse.md" $dossier -Force

Push-Location $dossier
try {
    npm install --no-audit --no-fund
    if ($LASTEXITCODE) { throw "npm install : code $LASTEXITCODE" }
    # Le verrou des versions (package-lock.json) fait foi dans source\ ; sans lui, npm ne sait pas relire un node_modules deja installe ("Invalid Version").
    $verrou = "$projet\source\package-lock.json"
    if (-not (Test-Path $verrou) -or (Get-FileHash $verrou).Hash -ne (Get-FileHash "$dossier\package-lock.json").Hash) { Copy-Item "$dossier\package-lock.json" $verrou -Force }
    if ($Essais -and -not $sortie) {
        if ($Essais -eq ".") { npx vitest run } else { npx vitest run $Essais }
        if ($LASTEXITCODE) { throw "essais : code $LASTEXITCODE" }
        return
    }
    if ($Banc -and -not $sortie) {
        $env:MPLAN_BANC = $Banc
        npm run build:banc
        if ($LASTEXITCODE) { throw "construction du banc $Banc : code $LASTEXITCODE" }
        Write-Output "Banc d'essai : $dossier\dist-banc\banc.html"
        return
    }
    if ($sortie -or -not $SansControle) {
        npm run check
        if ($LASTEXITCODE) { throw "controle des types : code $LASTEXITCODE" }
    }
    if ($sortie) {
        npx vitest run
        if ($LASTEXITCODE) { throw "essais : code $LASTEXITCODE" }
    }
    $construction = $outils[$Outil].Construction
    npm run $construction
    if ($LASTEXITCODE) { throw "construction $nom : code $LASTEXITCODE" }
} finally {
    Pop-Location
}

$page = Join-Path $dossier $outils[$Outil].Page
if (-not $sortie) {
    Write-Output "Page d'essai : $page"
    return
}

if ($Livrer) {
    $cible = "$livraison\$nom.html"
    Copy-Item $page $cible -Force
    Write-Output "Page livree : $cible"

    # Le lanceur ouvre la page dans une fenetre d'application, installer-raccourci.ps1 pose son raccourci avec l'icone ; chacun n'est recopie que s'il manque ou s'il a change.
    foreach ($fichier in @("Lancer $nom.vbs", "installer-raccourci.ps1") + $outils[$Outil].Icone) {
        $modele = "$projet\livraison\$fichier"
        $livre = "$livraison\$fichier"
        if ((Test-Path $modele) -and (-not (Test-Path $livre) -or (Get-FileHash $modele).Hash -ne (Get-FileHash $livre).Hash)) {
            Copy-Item $modele $livre -Force
            Write-Output "Livre : $livre"
        }
    }
}

if ($Paquet) {
    # Paquet de diffusion : un dossier autonome a copier sur un autre poste, et son archive datee dans Diffusion\ du dossier de livraison (jamais ecrasee).
    # A la racine, le lanceur et le Lisez-moi seulement ; le reste dans Source\, ou le lanceur cherche la page.
    # Les noms de variables ne distinguent pas la casse : le dossier du paquet ne peut pas s'appeler comme le parametre -Paquet.
    $descripteur = Get-Content "$projet\source\package.json" -Raw | ConvertFrom-Json
    $version = $descripteur.version
    $contenu = "$dossier\paquet\Master plan $version"
    $sources = "$contenu\Source"
    if (Test-Path "$dossier\paquet") { Remove-Item "$dossier\paquet" -Recurse -Force }
    New-Item -ItemType Directory -Force "$sources\Licences\lecteur-mpp-LGPL" | Out-Null
    Copy-Item $page "$sources\Master plan.html"
    Copy-Item "$projet\livraison\Lancer Master plan.vbs" $contenu
    Copy-Item "$projet\livraison\icone.ico" $sources
    # Licence Apache 2.0 de l'outil, sa notice et le journal des versions.
    Copy-Item "$projet\LICENSE", "$projet\NOTICE", "$projet\CHANGELOG.md" $sources

    # Les textes viennent de livraison\ (UTF-8) ; le Lisez-moi recoit la version et la date de construction.
    $utf8 = New-Object Text.UTF8Encoding $true
    $lisezMoi = [IO.File]::ReadAllText("$projet\livraison\Lisez-moi.txt", $utf8).Replace("{VERSION}", $version).Replace("{DATE}", (Get-Date -Format "dd/MM/yyyy"))
    [IO.File]::WriteAllText("$contenu\Lisez-moi.txt", $lisezMoi, $utf8)

    # Licences : l'en-tete, puis la licence de chaque composant embarque, lue dans node_modules de l'atelier ; les sources du lecteur .mpp (LGPL) accompagnent l'outil.
    $licences = New-Object System.Collections.Generic.List[string]
    $licences.Add([IO.File]::ReadAllText("$projet\livraison\Licences-entete.txt", $utf8).Replace("{VERSION}", $version))
    foreach ($composant in $descripteur.dependencies.PSObject.Properties.Name) {
        $licence = Get-ChildItem "$dossier\node_modules\$composant" -File | Where-Object { $_.Name -match '^licen[sc]e' } | Select-Object -First 1
        if (-not $licence) { throw "licence introuvable pour le composant $composant" }
        $versionComposant = (Get-Content "$dossier\node_modules\$composant\package.json" -Raw | ConvertFrom-Json).version
        $licences.Add(("=" * 78))
        $licences.Add("$composant $versionComposant")
        $licences.Add(("=" * 78))
        $licences.Add([IO.File]::ReadAllText($licence.FullName))
    }
    [IO.File]::WriteAllLines("$sources\Licences\Licences.txt", $licences, $utf8)
    robocopy "$projet\source\src\lecture\mpp" "$sources\Licences\lecteur-mpp-LGPL" /E /NFL /NDL /NJH /NJS | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy lecteur .mpp -> paquet : code $LASTEXITCODE" }
    # robocopy rend 1 quand il a copie des fichiers : ce n'est pas un echec du script.
    $global:LASTEXITCODE = 0

    $diffusion = "$livraison\Diffusion"
    New-Item -ItemType Directory -Force $diffusion | Out-Null
    $archive = "$diffusion\Master plan_$version`_$(Get-Date -Format 'yyyyMMdd-HHmm').zip"
    Compress-Archive -Path $contenu -DestinationPath $archive
    # Controle du paquet : la page, le lanceur, la licence, la notice et le journal des versions y sont.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    $entrees = @($zip.Entries | ForEach-Object { $_.FullName.Replace('\', '/') })
    $zip.Dispose()
    $attendus = @("Lancer Master plan.vbs", "Lisez-moi.txt", "Source/Master plan.html", "Source/LICENSE", "Source/NOTICE", "Source/CHANGELOG.md", "Source/Licences/Licences.txt")
    $manquants = @($attendus | Where-Object { $entrees -notcontains "Master plan $version/$_" })
    if ($manquants.Count) { throw "paquet incomplet ($archive) : manquent $($manquants -join ', ')" }
    Write-Output "Paquet controle : $($attendus.Count) fichiers attendus presents"
    Write-Output "Paquet de diffusion : $archive"
    Write-Output "Dossier du paquet : $contenu"
}
