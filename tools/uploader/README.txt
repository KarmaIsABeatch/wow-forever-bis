MINUIT BIS UPLOADER
===================
Sends your in-game export to the Minuit website by itself, a few minutes after you log out of WoW.
It also installs (or updates) the MinuitBisExport addon.

Install (once)
1. Unzip this folder anywhere (your Desktop is fine).
2. Double-click Install.bat. If Windows asks whether to run it, click "Run"
   (or "More info" then "Run anyway").
3. Follow the 4 steps in the window. GitHub opens in your browser to make the key:
   - Repository access: "Only select repositories", then wow-forever-bis
   - Permissions: Contents = "Read and write"
   - click "Generate token", copy the key, paste it in the window.
Done. You can delete this folder afterwards.

What it does
- Every 15 minutes, with no window, it looks at WTF\Account\...\SavedVariables\MinuitBisExport.lua.
- When the file holds something new (new loot, new stats), it sends that file, and only that file,
  to the website's GitHub repository. The site rebuilds a few minutes later.
- The key can only write to wow-forever-bis. It is stored encrypted by Windows
  (only your Windows user can read it) in %LOCALAPPDATA%\MinuitBisUploader.
- Log: %LOCALAPPDATA%\MinuitBisUploader\log.txt
- Remove it: Uninstall.bat. The key expires after a year (GitHub e-mails you before):
  make a new one and run Install.bat again.


ENVOI AUTOMATIQUE MINUIT BIS
============================
Envoie tout seul votre export en jeu au site Minuit, quelques minutes après votre déconnexion de WoW.
Il installe aussi (ou met à jour) l'addon MinuitBisExport.

Installation (une seule fois)
1. Décompressez ce dossier où vous voulez (le Bureau, par exemple).
2. Double-cliquez sur Install.bat. Si Windows demande s'il faut l'exécuter, cliquez sur "Exécuter"
   (ou "Informations complémentaires" puis "Exécuter quand même").
3. Suivez les 4 étapes dans la fenêtre. GitHub s'ouvre dans votre navigateur pour créer la clé :
   - Repository access : "Only select repositories", puis wow-forever-bis
   - Permissions : Contents = "Read and write"
   - cliquez sur "Generate token", copiez la clé, collez-la dans la fenêtre.
C'est tout. Vous pouvez ensuite supprimer ce dossier.

Ce qu'il fait
- Toutes les 15 minutes, sans fenêtre, il regarde WTF\Account\...\SavedVariables\MinuitBisExport.lua.
- Quand le fichier contient du nouveau (nouveau butin, nouvelles stats), il envoie ce fichier, et
  seulement lui, au dépôt GitHub du site. Le site se reconstruit quelques minutes après.
- La clé ne peut écrire que dans wow-forever-bis. Elle est chiffrée par Windows (seul votre
  utilisateur Windows peut la lire) dans %LOCALAPPDATA%\MinuitBisUploader.
- Journal : %LOCALAPPDATA%\MinuitBisUploader\log.txt
- Pour le retirer : Uninstall.bat. La clé expire au bout d'un an (GitHub vous prévient par e-mail) :
  créez-en une nouvelle et relancez Install.bat.
