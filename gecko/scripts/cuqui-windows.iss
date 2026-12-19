[Setup]
AppId={{4EF8C539-35F3-4C53-9FAB-3245F0D9AC34}
AppName=Cuqui Browser
AppVersion={#CuquiVersion}
DefaultDirName={localappdata}\Programs\Cuqui Browser
PrivilegesRequired=lowest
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
; Register Cuqui as a browser candidate so Windows Settings > Default apps
; lists it and the in-app "Set default browser" action has a target.
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser"; ValueType: string; ValueName: ""; ValueData: "Cuqui Browser"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\cuqui.exe,0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "Cuqui Browser"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "A quieter place for your tabs."; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: "{app}\cuqui.exe,0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities\URLAssociations"; ValueType: string; ValueName: "http"; ValueData: "CuquiURL"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities\URLAssociations"; ValueType: string; ValueName: "https"; ValueData: "CuquiURL"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities\FileAssociations"; ValueType: string; ValueName: ".html"; ValueData: "CuquiHTML"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities\FileAssociations"; ValueType: string; ValueName: ".htm"; ValueData: "CuquiHTML"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "Cuqui Browser"; ValueData: "Software\Clients\StartMenuInternet\Cuqui Browser\Capabilities"; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\CuquiURL"; ValueType: string; ValueName: ""; ValueData: "Cuqui URL"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiURL"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiURL\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\cuqui.exe,0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiURL\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"" ""%1"""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiHTML"; ValueType: string; ValueName: ""; ValueData: "Cuqui HTML Document"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiHTML\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\cuqui.exe,0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\CuquiHTML\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\cuqui.exe"" ""%1"""; Flags: uninsdeletekey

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
