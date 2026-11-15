' ============================================================
'  ANALYSE PLANNING  --  double-cliquez sur ce fichier
' ============================================================
' Ouvre « Analyse planning.html », posé à côté de ce lanceur, dans une fenêtre
' d'application Edge, sans fenêtre de console. Le profil d'Edge est réservé à
' l'outil (%LOCALAPPDATA%\AnalysePlanning\profil) : études récentes, brouillons
' et préférences y sont gardés à part du profil habituel d'Edge, qui n'est
' jamais utilisé, et n'est pas synchronisé avec un compte (aucune boîte de
' synchronisation au premier lancement). La fenêtre s'ouvre agrandie ; les
' écrans tiennent dès 960 px de large. Aucune option d'accès aux fichiers :
' les plannings se déposent sur la page ou se choisissent par la fenêtre du
' système.
'
' Le lanceur se situe par son propre dossier : l'outil se déplace et se partage
' avec son dossier.
'
' Essais seulement : AP_ESSAI_PROFIL remplace le profil, AP_ESSAI_PORT
' ouvre un port de débogage.
Option Explicit

Const TITRE = "Analyse planning"
Const PAGE = "Analyse planning.html"

Dim fso, sh, dossier, chemin, edge, profil, port, adresse, commande
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")

dossier = fso.GetParentFolderName(WScript.ScriptFullName)
chemin  = fso.BuildPath(dossier, PAGE)

If Not fso.FileExists(chemin) Then
    MsgBox "La page de l'outil est introuvable :" & vbCrLf & chemin & vbCrLf & vbCrLf & _
           "Gardez ce lanceur dans le même dossier que « " & PAGE & " ».", vbCritical, TITRE
    WScript.Quit 1
End If

edge = TrouverEdge()
If edge = "" Then
    MsgBox "Microsoft Edge est introuvable sur ce poste." & vbCrLf & vbCrLf & _
           "Ouvrez « " & PAGE & " » d'un double-clic dans votre navigateur.", vbCritical, TITRE
    WScript.Quit 1
End If

profil = sh.Environment("Process")("AP_ESSAI_PROFIL")
If profil = "" Then profil = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AnalysePlanning\profil"
port = sh.Environment("Process")("AP_ESSAI_PORT")

' Adresse file:/// de la page : « % », espace et « # » s'écrivent encodés.
adresse  = "file:///" & Replace(Replace(Replace(Replace(chemin, "%", "%25"), "\", "/"), " ", "%20"), "#", "%23")
commande = """" & edge & """ --app=""" & adresse & """ --user-data-dir=""" & profil & """ --start-maximized --no-first-run --no-default-browser-check --disable-sync"
If port <> "" Then commande = commande & " --remote-debugging-port=" & port

sh.Run commande, 1, False


' Edge : installations habituelles, puis chemin déclaré au registre (App Paths).
Function TrouverEdge()
    Dim candidats, c, lu
    TrouverEdge = ""
    candidats = Array(sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", _
                      sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe", _
                      sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Microsoft\Edge\Application\msedge.exe")
    For Each c In candidats
        If fso.FileExists(c) Then
            TrouverEdge = c
            Exit Function
        End If
    Next
    On Error Resume Next
    lu = sh.RegRead("HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe\")
    If Err.Number = 0 Then
        If fso.FileExists(lu) Then TrouverEdge = lu
    End If
    Err.Clear
    On Error GoTo 0
End Function
