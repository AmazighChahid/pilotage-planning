' ============================================================
'  MASTER PLAN  --  double-cliquez sur ce fichier
' ============================================================
' Ouvre � Master plan.html �, rang� dans le dossier � Source � � c�t� de ce
' lanceur (ou pos� � c�t� de lui), dans une fen�tre d'application Edge, sans
' fen�tre de console. Le profil d'Edge est r�serv� � l'outil
' (%LOCALAPPDATA%\MasterPlan\profil) : documents r�cents, brouillons et
' pr�f�rences y sont gard�s � part du profil habituel d'Edge, qui n'est jamais
' utilis�, et n'est pas synchronis� avec un compte (aucune bo�te de
' synchronisation au premier lancement). La fen�tre s'ouvre agrandie ; les
' �crans tiennent d�s 960 px de large. Aucune option d'acc�s aux fichiers : les
' plannings se d�posent sur la page ou se choisissent par la fen�tre du syst�me.
'
' Au premier lancement depuis un dossier, une seule question : poser un
' raccourci � Master plan � dans le menu D�marrer et sur le Bureau. Le raccourci
' lance Edge directement, sur la page rest�e dans ce dossier : rien n'est
' copi�. Dossier d�plac� : la question revient au lancement suivant.
'
' Le lanceur se situe par son propre dossier : l'outil se d�place et se partage
' avec son dossier.
'
' Essais seulement : MPLAN_ESSAI_PROFIL remplace le profil, MPLAN_ESSAI_PORT
' ouvre un port de d�bogage, sans la question du raccourci.
Option Explicit

Const TITRE = "Master plan"
Const PAGE = "Master plan.html"
Const ICONE = "icone.ico"

Dim fso, sh, dossier, chemin, edge, racine, profil, port, adresse, arguments, commande
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")

' Paquet de diffusion : la page est dans Source\ ; dossier du projet : � c�t� du lanceur.
dossier = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "Source")
If Not fso.FileExists(fso.BuildPath(dossier, PAGE)) Then dossier = fso.GetParentFolderName(WScript.ScriptFullName)
chemin = fso.BuildPath(dossier, PAGE)

If Not fso.FileExists(chemin) Then
    MsgBox "La page de l'outil est introuvable :" & vbCrLf & chemin & vbCrLf & vbCrLf & _
           "Gardez ce lanceur � c�t� du dossier � Source � re�u avec lui.", vbCritical, TITRE
    WScript.Quit 1
End If

edge = TrouverEdge()
If edge = "" Then
    MsgBox "Microsoft Edge est introuvable sur ce poste." & vbCrLf & vbCrLf & _
           "Ouvrez � " & chemin & " � d'un double-clic dans votre navigateur.", vbCritical, TITRE
    WScript.Quit 1
End If

racine = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\MasterPlan"
profil = sh.Environment("Process")("MPLAN_ESSAI_PROFIL")
If profil = "" Then profil = racine & "\profil"
port = sh.Environment("Process")("MPLAN_ESSAI_PORT")

' Adresse file:/// de la page : � % �, espace et � # � s'�crivent encod�s.
adresse   = "file:///" & Replace(Replace(Replace(Replace(chemin, "%", "%25"), "\", "/"), " ", "%20"), "#", "%23")
arguments = "--app=""" & adresse & """ --user-data-dir=""" & profil & """ --start-maximized --no-first-run --no-default-browser-check --disable-sync"

ProposerRaccourci

commande = """" & edge & """ " & arguments
If port <> "" Then commande = commande & " --remote-debugging-port=" & port
sh.Run commande, 1, False


' Une fois par emplacement de la page : le dernier chemin propos� est not� dans %LOCALAPPDATA%\MasterPlan\raccourci.txt.
Sub ProposerRaccourci()
    Dim note, propose, emplacement, raccourci
    If port <> "" Then Exit Sub
    note = racine & "\raccourci.txt"
    propose = ""
    If fso.FileExists(note) Then propose = fso.OpenTextFile(note, 1, False, -1).ReadAll
    If propose = chemin Then Exit Sub

    If Not fso.FolderExists(racine) Then fso.CreateFolder racine
    With fso.CreateTextFile(note, True, True)
        .Write chemin
        .Close
    End With

    If MsgBox("Ajouter Master plan au menu D�marrer et au Bureau ?" & vbCrLf & vbCrLf & _
              "Rien n'est install� : seulement un raccourci vers ce dossier, � supprimer quand vous voulez.", _
              vbYesNo + vbQuestion + vbSystemModal, TITRE) <> vbYes Then Exit Sub

    For Each emplacement In Array(sh.SpecialFolders("Programs"), sh.SpecialFolders("Desktop"))
        Set raccourci = sh.CreateShortcut(fso.BuildPath(emplacement, TITRE & ".lnk"))
        raccourci.TargetPath = edge
        raccourci.Arguments = arguments
        raccourci.IconLocation = fso.BuildPath(dossier, ICONE) & ",0"
        raccourci.WorkingDirectory = dossier
        raccourci.Description = "Planning directeur d'une page"
        raccourci.Save
    Next
End Sub

' Edge : installations habituelles, puis chemin d�clar� au registre (App Paths).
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
