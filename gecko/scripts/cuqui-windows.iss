[Setup]
AppId={{4EF8C539-35F3-4C53-9FAB-3245F0D9AC34}
AppName=Cuqui Browser
AppVersion={#CuquiVersion}
DefaultDirName={localappdata}\Programs\Cuqui Browser
PrivilegesRequired=lowest
ChangesAssociations=yes
UsePreviousAppDir=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
UninstallDisplayIcon={app}\cuqui.exe
OutputDir={#OutputFolder}
OutputBaseFilename={#AssetName}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#PackageFolder}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Cuqui Browser"; Filename: "{app}\cuqui.exe"

[Registry]
; Register Cuqui as an available choice without changing any selected default.
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui"; ValueType: string; ValueName: ""; ValueData: "Cuqui Browser"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"",0"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "Cuqui Browser"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "Browse the web with Cuqui Browser"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: """{app}\cuqui.exe"",0"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\Startmenu"; ValueType: string; ValueName: "StartMenuInternet"; ValueData: "Cuqui"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\URLAssociations"; ValueType: string; ValueName: "http"; ValueData: "CuquiBrowser.URL"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\URLAssociations"; ValueType: string; ValueName: "https"; ValueData: "CuquiBrowser.URL"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\FileAssociations"; ValueType: string; ValueName: ".htm"; ValueData: "CuquiBrowser.HTML"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\FileAssociations"; ValueType: string; ValueName: ".html"; ValueData: "CuquiBrowser.HTML"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\FileAssociations"; ValueType: string; ValueName: ".shtml"; ValueData: "CuquiBrowser.HTML"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\FileAssociations"; ValueType: string; ValueName: ".xht"; ValueData: "CuquiBrowser.HTML"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui\Capabilities\FileAssociations"; ValueType: string; ValueName: ".xhtml"; ValueData: "CuquiBrowser.HTML"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.URL"; ValueType: string; ValueName: ""; ValueData: "Cuqui URL"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.URL"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.URL\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"",0"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.URL\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"" -osint -url ""%1"""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.HTML"; ValueType: string; ValueName: ""; ValueData: "Cuqui HTML Document"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.HTML\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"",0"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiBrowser.HTML\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"" -osint -url ""%1"""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.htm\OpenWithProgids"; ValueType: string; ValueName: "CuquiBrowser.HTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.html\OpenWithProgids"; ValueType: string; ValueName: "CuquiBrowser.HTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.shtml\OpenWithProgids"; ValueType: string; ValueName: "CuquiBrowser.HTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.xht\OpenWithProgids"; ValueType: string; ValueName: "CuquiBrowser.HTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.xhtml\OpenWithProgids"; ValueType: string; ValueName: "CuquiBrowser.HTML"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "Cuqui Browser"; ValueData: "Software\Clients\StartMenuInternet\Cuqui\Capabilities"; Flags: uninsdeletevalue

[Run]
Filename: "{app}\cuqui.exe"; Parameters: "{code:ProfileArguments}"; Flags: nowait; Check: IsBrowserUpdate
Filename: "{app}\cuqui.exe"; Description: "Launch Cuqui Browser"; Flags: nowait postinstall skipifsilent; Check: not IsBrowserUpdate

[Code]
function OpenProcess(Access: Cardinal; Inherit: Boolean; ProcessId: Cardinal): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(Handle: THandle; Milliseconds: Cardinal): Cardinal;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function IsBrowserUpdate: Boolean;
begin
  Result := StrToIntDef(ExpandConstant('{param:CUQUIUPDATEPID|0}'), 0) > 0;
end;

function ProfileArguments(Param: String): String;
var
  Profile: String;
begin
  Profile := ExpandConstant('{param:CUQUIPROFILE|}');
  Result := '';
  if (Profile <> '') and (Pos('"', Profile) = 0) and DirExists(Profile) then
    Result := '-profile "' + Profile + '"';
end;

function InitializeSetup: Boolean;
var
  Browser: THandle;
  ProcessId: Integer;
begin
  Result := True;
  ProcessId := StrToIntDef(ExpandConstant('{param:CUQUIUPDATEPID|0}'), 0);
  if ProcessId <= 0 then
    Exit;

  { SYNCHRONIZE access is sufficient to wait for the browser to exit. }
  Browser := OpenProcess($00100000, False, ProcessId);
  if Browser = 0 then
    Exit;
  try
    Result := WaitForSingleObject(Browser, 60000) = 0;
  finally
    CloseHandle(Browser);
  end;
  if not Result then
    MsgBox('Cuqui is still running. Close it and try the update again.', mbError, MB_OK);
end;

{ The browser shows download and verification; the real Inno progress window
  remains visible through installation, even after the browser has shut down. }
procedure InitializeWizard;
begin
  if IsBrowserUpdate then
    WizardForm.Caption := 'Updating Cuqui Browser';
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
var
  Percent: Integer;
begin
  if IsBrowserUpdate and (MaxProgress > 0) then
  begin
    Percent := Round(CurProgress * 100.0 / MaxProgress);
    WizardForm.Caption := 'Updating Cuqui Browser (' + IntToStr(Percent) + '%)';
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if IsBrowserUpdate and (CurStep = ssPostInstall) then
    WizardForm.Caption := 'Finishing Cuqui update';
end;
