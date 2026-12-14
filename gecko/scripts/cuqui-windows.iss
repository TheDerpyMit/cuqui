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
