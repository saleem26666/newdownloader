; All Downloader all-in-one installer (Inno Setup 6) — portable / reinstall-safe
#define MyAppName "All Downloader"
#define MyAppVersion "1.7.1"
#define MyAppPublisher "All Downloader"
#define MyAppURL "http://127.0.0.1:9460"
#define MyAppExeName "START.bat"
#define NodeMsi "node-v24.18.0-x64.msi"

[Setup]
AppId={{A7C3E9F1-4B2D-4E8A-9C11-ALLDL1710}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
DefaultDirName={autopf}\AllDownloader
DefaultGroupName=All Downloader
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=AllDownloader-Setup
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
UninstallDisplayName=All Downloader
UninstallDisplayIcon={app}\app.ico
SetupIconFile=app.ico
SetupLogging=yes
CloseApplications=force
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
UsedUserAreasWarning=no
InfoBeforeFile=..\USER-GUIDE.txt
VersionInfoVersion=1.7.1.0
VersionInfoProductName=All Downloader
VersionInfoCompany=All Downloader
VersionInfoDescription=All Downloader Setup
VersionInfoCopyright=All Downloader
AppMutex=AllDownloaderSetup

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
WelcomeLabel2=This will install All Downloader on your PC.%n%n- Node.js (auto if missing)%n- ffmpeg / yt-dlp pre-bundled%n- First setup asks for your DOWNLOAD folder (Downloads\AllDownloader — not hidden AppData)%n- Extension for Chrome/Edge/Opera%n- One EXE for any Windows PC
InfoBeforeLabel=Please read the All Downloader User Guide before continuing:

[Tasks]
Name: "desktopicon"; Description: "Create desktop shortcuts"; GroupDescription: "Additional icons:"; Flags: checkedonce

[Files]
Source: "redistrib\{#NodeMsi}"; DestDir: "{tmp}"; Flags: deleteafterinstall
Source: "app.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\USER-GUIDE.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\USER-GUIDE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\bin\yt-dlp.exe"; DestDir: "{app}\bin"; Flags: ignoreversion
Source: "..\bin\ffmpeg.exe"; DestDir: "{app}\bin"; Flags: ignoreversion
Source: "..\extension\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; \
  Excludes: "dist\*,installer\*,downloads\*,.git\*,node_modules\*,extension\*,bin\ffmpeg.exe,bin\yt-dlp.exe,bin\ffmpeg.zip,bin\ffmpeg-tmp\*,data\*,*.log,*.msi"

[Icons]
Name: "{group}\All Downloader"; Filename: "{app}\START.bat"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"
Name: "{group}\Load Browser Extension"; Filename: "{app}\LOAD-EXTENSION.bat"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"
Name: "{group}\User Guide (English)"; Filename: "{app}\USER-GUIDE.html"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"
Name: "{group}\Uninstall All Downloader"; Filename: "{uninstallexe}"; IconFilename: "{app}\app.ico"
Name: "{autodesktop}\All Downloader"; Filename: "{app}\START.bat"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; Tasks: desktopicon
Name: "{autodesktop}\Load All Downloader Extension"; Filename: "{app}\LOAD-EXTENSION.bat"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; Tasks: desktopicon

[Run]
; Always prepare engine + extension folders (safe on reinstall)
Filename: "{app}\SETUP.bat"; Parameters: "/silent"; StatusMsg: "Preparing engine (pre-bundled)..."; Flags: runascurrentuser waituntilterminated
Filename: "powershell.exe"; Parameters: "-NoProfile -STA -ExecutionPolicy Bypass -File ""{app}\scripts\first-run-setup.ps1"" -AppRoot ""{app}"""; StatusMsg: "Choose download folder (first setup)..."; Flags: runascurrentuser waituntilterminated
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\install-browsers.ps1"" -InstallDir ""{app}"" -LaunchBrowsers"; StatusMsg: "Preparing browser extension folders..."; Flags: runascurrentuser waituntilterminated
Filename: "{app}\LOAD-EXTENSION.bat"; Description: "Open Load Extension helper (recommended)"; Flags: nowait postinstall skipifsilent runascurrentuser
Filename: "{app}\USER-GUIDE.html"; Description: "Open User Guide (English)"; Flags: nowait postinstall skipifsilent shellexec
Filename: "{app}\START.bat"; Description: "Start All Downloader now"; Flags: nowait postinstall skipifsilent runascurrentuser

[UninstallDelete]
Type: filesandordirs; Name: "{app}\node_modules"
Type: filesandordirs; Name: "{app}\bin"
Type: filesandordirs; Name: "{app}\data"
Type: filesandordirs; Name: "{localappdata}\AllDownloader"
Type: filesandordirs; Name: "{userdesktop}\SELECT-THIS-AllDownloader-Extension"
Type: files; Name: "{userdesktop}\All Downloader Extension Folder.lnk"
Type: files; Name: "{userdesktop}\Load All Downloader Extension.lnk"
Type: files; Name: "{userdesktop}\All Downloader.lnk"
Type: files; Name: "{userdesktop}\All Downloader User Guide.lnk"

[Code]
var
  ResultCode: Integer;

function NodeExePath(): String;
begin
  if FileExists(ExpandConstant('{pf}\nodejs\node.exe')) then
    Result := ExpandConstant('{pf}\nodejs\node.exe')
  else if FileExists(ExpandConstant('{pf32}\nodejs\node.exe')) then
    Result := ExpandConstant('{pf32}\nodejs\node.exe')
  else if FileExists(ExpandConstant('{localappdata}\Programs\node\node.exe')) then
    Result := ExpandConstant('{localappdata}\Programs\node\node.exe')
  else
    Result := '';
end;

function NodeInstalled(): Boolean;
begin
  Result :=
    (NodeExePath() <> '') or
    RegKeyExists(HKLM, 'SOFTWARE\Node.js') or
    RegKeyExists(HKCU, 'SOFTWARE\Node.js') or
    RegKeyExists(HKLM64, 'SOFTWARE\Node.js');
end;

function InstallNodeJs(): Boolean;
var
  MsiPath: String;
begin
  MsiPath := ExpandConstant('{tmp}\{#NodeMsi}');
  if not FileExists(MsiPath) then
  begin
    MsgBox('Node.js installer missing from setup package.', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  WizardForm.StatusLabel.Caption := 'Installing Node.js (one-time)...';
  WizardForm.ProgressGauge.Style := npbstMarquee;

  if not Exec('msiexec.exe',
    '/i "' + MsiPath + '" /qn /norestart ACCEPTLICENSE=yes',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    MsgBox('Could not start Node.js installer.', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  WizardForm.ProgressGauge.Style := npbstNormal;

  if (ResultCode <> 0) and (ResultCode <> 3010) then
  begin
    MsgBox('Node.js install failed (code ' + IntToStr(ResultCode) + ').' + #13#10 +
      'Try installing Node.js LTS manually, then run AllDownloader-Setup again.',
      mbError, MB_OK);
    Result := False;
    Exit;
  end;

  Result := NodeInstalled();
  if not Result then
    MsgBox('Node.js was installed but node.exe was not found yet. Restart Windows, then run All Downloader from the Start Menu.', mbInformation, MB_OK);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  NeedsRestart := False;
  Result := '';
  if not NodeInstalled() then
  begin
    if not InstallNodeJs() then
      Result := 'Node.js is required and could not be installed automatically.';
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    ForceDirectories(ExpandConstant('{localappdata}\AllDownloader'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DeskExt: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DeskExt := ExpandConstant('{userdesktop}\SELECT-THIS-AllDownloader-Extension');
    if DirExists(DeskExt) then
      DelTree(DeskExt, True, True, True);
    DeleteFile(ExpandConstant('{userdesktop}\All Downloader Extension Folder.lnk'));
    DeleteFile(ExpandConstant('{userdesktop}\Load All Downloader Extension.lnk'));
  end;
end;
