# Fabrique par COM (MS Project) M-1.mpp et M.mpp à partir de M-1.xml et M.xml de ce dossier (fabriquer.mjs) : ouverture du XML, enregistrement au format .mpp.
# Project doit être fermé : WINPROJ est mono-instance, le script s'attacherait à celui de l'utilisateur.
# Une boîte ouverte par une macro à l'ouverture d'un fichier (« Alertes planning » du Global.MPT de ce poste) bloque Project : elle est fermée par son bouton « Non ».
# Dossier : celui du script par défaut ; à passer quand le script est lancé par Start-Job (PSScriptRoot y est vide).
param([string]$Dossier = $PSScriptRoot)
$ErrorActionPreference = "Stop"
if (Get-Process WINPROJ -ErrorAction SilentlyContinue) { throw "MS Project est ouvert : le fermer avant de fabriquer les .mpp." }
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);'
$BM_CLICK = 0x00F5

# Ferme par « Non » les boîtes de dialogue du processus ; rend leur nombre.
function Fermer-Boites([int]$processus) {
    $racine = [Windows.Automation.AutomationElement]::RootElement
    $cond = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ProcessIdProperty, $processus)
    $n = 0
    foreach ($f in $racine.FindAll([Windows.Automation.TreeScope]::Children, $cond)) {
        if ($f.Current.ClassName -ne "#32770") { continue }
        foreach ($b in $f.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)) {
            if ($b.Current.Name -eq "Non") { [void][W.U]::PostMessage([IntPtr]$b.Current.NativeWindowHandle, $BM_CLICK, [IntPtr]::Zero, [IntPtr]::Zero); $n++ }
        }
    }
    $n
}

$p = New-Object -ComObject MSProject.Application
$winproj = (Get-Process WINPROJ).Id
try {
    $p.DisplayAlerts = $false
    foreach ($version in "M-1", "M") {
        $xml = [IO.Path]::Combine($Dossier, "$version.xml")
        $mpp = [IO.Path]::Combine($Dossier, "$version.mpp")
        $null = $p.FileOpenEx($xml)
        # La boîte de la macro apparaît après le retour de FileOpenEx.
        for ($i = 0; $i -lt 20; $i++) { Start-Sleep -Milliseconds 500; if (Fermer-Boites $winproj) { break } }
        Start-Sleep -Seconds 1
        $null = $p.FileSaveAs($mpp)
        $null = $p.FileCloseEx(0)
        "Écrit : $mpp"
    }
} finally {
    try { $p.Quit(0) } catch { Stop-Process -Id $winproj -Force }
}
