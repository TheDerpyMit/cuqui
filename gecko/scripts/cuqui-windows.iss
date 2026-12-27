#if Ver < 0x06070100
  #error "Cuqui's installer requires Inno Setup 6.7.1 or newer."
#endif

[Setup]
AppId={{4EF8C539-35F3-4C53-9FAB-3245F0D9AC34}
AppName=Cuqui Browser
AppVersion={#CuquiVersion}
AppPublisher=TheDerpyMit
UninstallDisplayName=Cuqui Browser
DefaultDirName={localappdata}\Programs\Cuqui Browser
PrivilegesRequired=lowest
; Leave SetupMutex unset: multiple welcome wizards may be open together.
ChangesAssociations=yes
UsePreviousAppDir=yes
DisableWelcomePage=no
DisableDirPage=no
DisableProgramGroupPage=yes
DisableReadyPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
UninstallDisplayIcon={app}\cuqui.exe
OutputDir={#OutputFolder}
OutputBaseFilename={#AssetName}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern dark
SetupIconFile={#BrandFolder}\cuqui-setup.ico
WizardImageFile={#BrandFolder}\installer-side.png
WizardSmallImageFile={#BrandFolder}\installer-mark.png

[Files]
; Small UI assets come first so solid compression can extract them immediately.
Source: "{#BrandFolder}\installer-hero.png"; Flags: dontcopy
Source: "{#BrandFolder}\installer-mark.png"; Flags: dontcopy
Source: "{#PackageFolder}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[UninstallDelete]
Type: files; Name: "{app}\browser\.purgecaches"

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
Filename: "{app}\cuqui.exe"; Parameters: "{code:UpdateLaunchArguments}"; Flags: nowait; Check: IsBrowserUpdate
Filename: "{app}\cuqui.exe"; Description: "Launch Cuqui Browser"; Parameters: "-purgecaches"; Flags: nowait postinstall skipifsilent; Check: not IsBrowserUpdate

[Code]
function OpenProcess(Access: Cardinal; Inherit: Boolean; ProcessId: Cardinal): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(Handle: THandle; Milliseconds: Cardinal): Cardinal;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function CreateInstallMutex(Attributes: LongWord; InitialOwner: Boolean; Name: String): THandle;
  external 'CreateMutexW@kernel32.dll stdcall';
function ReleaseInstallMutex(Handle: THandle): Boolean;
  external 'ReleaseMutex@kernel32.dll stdcall';

var
  InstallMutex: THandle;

{ Acquire the lock only before changing files, registry or closing the browser.
  All Cuqui installers in this Windows session share it, including silent updates. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Lock: THandle;
  WaitResult: Cardinal;
begin
  Result := '';
  if InstallMutex <> 0 then
    Exit;
  Lock := CreateInstallMutex(0, False, 'Local\CuquiBrowser.Installation.4EF8C539');
  if Lock = 0 then
  begin
    Result := 'Cuqui could not lock the installation. Please try again.';
    Exit;
  end;
  WaitResult := WaitForSingleObject(Lock, 0);
  if (WaitResult = 0) or (WaitResult = $80) then
    InstallMutex := Lock
  else
  begin
    CloseHandle(Lock);
    if WaitResult = 258 then
      Result := 'Another Cuqui installation is in progress. Finish or close it, then try again.'
    else
      Result := 'Cuqui could not lock the installation. Please try again.';
    Log(Result);
  end;
end;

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

function UpdateLaunchArguments(Param: String): String;
var
  ProfileArgs: String;
begin
  ProfileArgs := ProfileArguments(Param);
  if ProfileArgs <> '' then
    Result := '-purgecaches ' + ProfileArgs
  else
    Result := '-purgecaches';
end;

function CompatibilityMatchesApp(const IniPath, AppDir: String): Boolean;
var
  Lines: TArrayOfString;
  I: Integer;
  Expected: String;
begin
  Result := False;
  if not FileExists(IniPath) then
    Exit;
  if not LoadStringsFromFile(IniPath, Lines) then
    Exit;
  Expected := 'LastPlatformDir=' + RemoveBackslashUnlessRoot(AppDir);
  for I := 0 to GetArrayLength(Lines) - 1 do
  begin
    if CompareText(Trim(Lines[I]), Expected) = 0 then
    begin
      Result := True;
      Exit;
    end;
  end;
end;

function ProfileHasCuquiPrefs(const PrefsPath: String): Boolean;
var
  Lines: TArrayOfString;
  I: Integer;
begin
  Result := False;
  if not FileExists(PrefsPath) then
    Exit;
  if not LoadStringsFromFile(PrefsPath, Lines) then
    Exit;
  for I := 0 to GetArrayLength(Lines) - 1 do
  begin
    if Pos('user_pref("cuqui.', Copy(Lines[I], 1, 32)) > 0 then
    begin
      Result := True;
      Exit;
    end;
  end;
end;

procedure WritePurgeCachesMarker;
var
  BrowserDir: String;
begin
  BrowserDir := AddBackslash(ExpandConstant('{app}')) + 'browser';
  if DirExists(BrowserDir) then
    SaveStringToFile(BrowserDir + '\.purgecaches', '', False);
end;

procedure MarkUpdatedProfileForBinding;
var
  ProfileDir: String;
  Lines: TArrayOfString;
begin
  if not IsBrowserUpdate then
    Exit;
  ProfileDir := ExpandConstant('{param:CUQUIPROFILE|}');
  if (ProfileDir = '') or (Pos('"', ProfileDir) > 0) or not DirExists(ProfileDir) then
    Exit;
  SetArrayLength(Lines, 1);
  Lines[0] := RemoveBackslashUnlessRoot(ExpandConstant('{app}'));
  SaveStringsToUTF8FileWithoutBOM(AddBackslash(ProfileDir) + '.cuqui-bind-install', Lines, False);
end;

procedure PurgeCuquiStartupCaches;
var
  AppDir, RoamingRoot, LocalRoot, ProfileDir, CacheDir: String;
  FindRec: TFindRec;
begin
  AppDir := ExpandConstant('{app}');
  ProfileDir := ExpandConstant('{param:CUQUIPROFILE|}');
  if (ProfileDir <> '') and DirExists(ProfileDir) then
  begin
    CacheDir := AddBackslash(ProfileDir) + 'startupCache';
    if DirExists(CacheDir) then
      DelTree(CacheDir, True, True, True);
  end;

  RoamingRoot := ExpandConstant('{userappdata}\Mozilla\Firefox\Profiles');
  LocalRoot := ExpandConstant('{localappdata}\Mozilla\Firefox\Profiles');
  if not DirExists(RoamingRoot) or not DirExists(LocalRoot) then
    Exit;

  if FindFirst(AddBackslash(RoamingRoot) + '*', FindRec) then
  begin
    try
      repeat
        if ((FindRec.Attributes and FILE_ATTRIBUTE_DIRECTORY) <> 0) and
           (FindRec.Name <> '.') and (FindRec.Name <> '..') then
        begin
          if CompatibilityMatchesApp(
               AddBackslash(RoamingRoot) + FindRec.Name + '\compatibility.ini', AppDir) or
             ProfileHasCuquiPrefs(
               AddBackslash(RoamingRoot) + FindRec.Name + '\prefs.js') or
             ((ProfileDir <> '') and
              (CompareText(RemoveBackslashUnlessRoot(ProfileDir),
                AddBackslash(RoamingRoot) + FindRec.Name) = 0)) then
          begin
            CacheDir := AddBackslash(LocalRoot) + FindRec.Name + '\startupCache';
            if DirExists(CacheDir) then
              DelTree(CacheDir, True, True, True);
          end;
        end;
      until not FindNext(FindRec);
    finally
      FindClose(FindRec);
    end;
  end;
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

{ The installation engine, package, registry handlers, launch behavior and
  silent switches remain Inno Setup's. Only the visible wizard is customized. }
{ Inno Setup 6 runs its wizard in a 32-bit process even in 64-bit install mode. }
function StartUiTimer(hWnd, nIDEvent, uElapse, Callback: LongWord): LongWord;
  external 'SetTimer@user32.dll stdcall';
function StopUiTimer(hWnd, nIDEvent: LongWord): LongWord;
  external 'KillTimer@user32.dll stdcall';
function QueryUiPreference(Action, Param: Cardinal; var Value: Integer; Flags: Cardinal): Boolean;
  external 'SystemParametersInfoW@user32.dll stdcall';

var
  WelcomeHero, FinishHero, InstallMark, AnimatedHero: TBitmapImage;
  PercentLabel: TNewStaticText;
  AnimationTimer, AnimationCallback: LongWord;
  AnimationFrame, HeroDestination, LastInstallPercent: Integer;

function MotionEnabled: Boolean;
var
  Enabled: Integer;
begin
  Enabled := 0;
  { SPI_GETCLIENTAREAANIMATION: respect Windows accessibility preferences. }
  Result := QueryUiPreference($1042, 0, Enabled, 0) and (Enabled <> 0);
end;

procedure EndHeroAnimation(Snap: Boolean);
begin
  if AnimationTimer <> 0 then
    StopUiTimer(0, AnimationTimer);
  AnimationTimer := 0;
  if Snap and (AnimatedHero <> nil) then
    AnimatedHero.Top := HeroDestination;
  AnimatedHero := nil;
end;

procedure HeroAnimationTick(Arg1, Arg2, TimerID, Tick: LongWord);
var
  Remaining: Integer;
begin
  if (TimerID <> AnimationTimer) or (AnimatedHero = nil) then
    Exit;
  Inc(AnimationFrame);
  Remaining := 18 - AnimationFrame;
  if Remaining <= 0 then
    EndHeroAnimation(True)
  else
    AnimatedHero.Top := HeroDestination + (ScaleY(12) * Remaining * Remaining) div 324;
end;

procedure AnimateHero(Image: TBitmapImage);
begin
  EndHeroAnimation(True);
  if WizardSilent or not MotionEnabled then
    Exit;
  AnimatedHero := Image;
  HeroDestination := Image.Top;
  AnimationFrame := 0;
  if AnimationCallback = 0 then
    AnimationCallback := CreateCallback(@HeroAnimationTick);
  Image.Top := HeroDestination + ScaleY(12);
  AnimationTimer := StartUiTimer(0, 0, 16, AnimationCallback);
  if AnimationTimer = 0 then
    EndHeroAnimation(True);
end;

function MakeArt(Parent: TWinControl; const FileName: String): TBitmapImage;
begin
  Result := TBitmapImage.Create(WizardForm);
  Result.Parent := Parent;
  Result.AutoSize := False;
  Result.Stretch := True;
  Result.PngImage.LoadFromFile(ExpandConstant('{tmp}\' + FileName));
end;

procedure PrepareLabel(LabelControl: TNewStaticText; FontSize: Integer; Bold: Boolean);
begin
  LabelControl.AutoSize := False;
  LabelControl.WordWrap := True;
  LabelControl.Alignment := taCenter;
  LabelControl.Font.Size := FontSize;
  if Bold then
    LabelControl.Font.Style := [fsBold]
  else
    LabelControl.Font.Style := [];
end;

procedure LayoutHeroPage(Page: TNewNotebookPage; Hero: TBitmapImage;
  Heading, Body: TNewStaticText; Finished: Boolean);
var
  W, H, ArtW, ArtH, Y, BlockHeight, Pad, LaunchSpace: Integer;
begin
  W := Page.ClientWidth;
  H := Page.ClientHeight;
  Pad := ScaleX(24);
  ArtH := H * 40 div 100;
  if Finished then
    ArtH := H * 34 div 100;
  ArtW := ArtH * 900 div 420;
  if ArtW > W - 2 * Pad then
  begin
    ArtW := W - 2 * Pad;
    ArtH := ArtW * 420 div 900;
  end;
  LaunchSpace := 0;
  if Finished then
    LaunchSpace := ScaleY(38);
  BlockHeight := ArtH + ScaleY(12 + 34 + 47) + LaunchSpace;
  Y := (H - BlockHeight) div 2;
  if Y < ScaleY(4) then
    Y := ScaleY(4);
  Hero.SetBounds((W - ArtW) div 2, Y, ArtW, ArtH);
  PrepareLabel(Heading, 18, True);
  Heading.SetBounds(Pad, Y + ArtH + ScaleY(12), W - 2 * Pad, ScaleY(34));
  PrepareLabel(Body, 10, False);
  Body.SetBounds(Pad, Heading.Top + Heading.Height, W - 2 * Pad, ScaleY(47));
  if Finished then
  begin
    { Keep Inno's real launch checkbox, including its checked state. }
    WizardForm.RunList.SetBounds(W div 4, Body.Top + Body.Height, W div 2,
      H - Body.Top - Body.Height);
  end;
end;

procedure LayoutNavigation;
var
  W, FooterHeight, ButtonHeight, ButtonY: Integer;
begin
  W := WizardForm.ClientWidth;
  FooterHeight := WizardForm.ClientHeight - WizardForm.Bevel.Top;
  ButtonHeight := ScaleY(31);
  ButtonY := WizardForm.Bevel.Top + (FooterHeight - ButtonHeight) div 2;
  WizardForm.NextButton.SetBounds((W - ScaleX(126)) div 2, ButtonY, ScaleX(126), ButtonHeight);
  WizardForm.BackButton.SetBounds(WizardForm.NextButton.Left - ScaleX(86), ButtonY, ScaleX(76), ButtonHeight);
  WizardForm.CancelButton.SetBounds(W - ScaleX(88), ButtonY, ScaleX(76), ButtonHeight);
end;

procedure LayoutInstalling;
var
  W, H, ArtSize, ArtTop, StatusTop, PercentWidth: Integer;
begin
  W := WizardForm.InstallingPage.ClientWidth;
  H := WizardForm.InstallingPage.ClientHeight;
  ArtSize := H * 36 div 100;
  if ArtSize > ScaleX(125) then
    ArtSize := ScaleX(125);
  ArtTop := (H - ArtSize - ScaleY(83)) div 2;
  if ArtTop < ScaleY(3) then
    ArtTop := ScaleY(3);
  InstallMark.SetBounds((W - ArtSize) div 2, ArtTop, ArtSize, ArtSize);
  StatusTop := ArtTop + ArtSize + ScaleY(15);
  PercentWidth := ScaleX(54);

  { The progress gauge and status text are owned and updated by Setup. }
  WizardForm.StatusLabel.SetBounds(0, StatusTop, W - PercentWidth - ScaleX(8), ScaleY(18));
  WizardForm.StatusLabel.Font.Style := [fsBold];
  PercentLabel.SetBounds(W - PercentWidth, StatusTop, PercentWidth, ScaleY(18));
  WizardForm.ProgressGauge.SetBounds(0, StatusTop + ScaleY(23), W, ScaleY(17));
  WizardForm.FilenameLabel.SetBounds(0, StatusTop + ScaleY(48), W, ScaleY(17));
end;

procedure InitializeWizard;
begin
  LastInstallPercent := -1;
  WizardForm.Caption := 'Cuqui Browser';
  if IsBrowserUpdate then
    WizardForm.Caption := 'Updating Cuqui Browser';
  ExtractTemporaryFile('installer-hero.png');
  ExtractTemporaryFile('installer-mark.png');
  WelcomeHero := MakeArt(WizardForm.WelcomePage, 'installer-hero.png');
  FinishHero := MakeArt(WizardForm.FinishedPage, 'installer-hero.png');
  FinishHero.Visible := False;
  InstallMark := MakeArt(WizardForm.InstallingPage, 'installer-mark.png');
  PercentLabel := TNewStaticText.Create(WizardForm);
  PercentLabel.Parent := WizardForm.InstallingPage;
  PercentLabel.AutoSize := False;
  PercentLabel.Alignment := taRightJustify;
  PercentLabel.Font.Style := [fsBold];
  PercentLabel.Font.Color := $3C88EE; { Cuqui orange, BGR }
  PercentLabel.Caption := '0%';

  WizardForm.WizardBitmapImage.Visible := False;
  WizardForm.WelcomeLabel1.Caption := 'Install Cuqui Browser';
#ifdef CuquiAlpha
  WizardForm.WelcomeLabel2.Caption := 'Alpha development build. Install for your Windows account.';
#else
  WizardForm.WelcomeLabel2.Caption := 'Install for your Windows account. No administrator access is required.';
#endif
  LayoutHeroPage(WizardForm.WelcomePage, WelcomeHero, WizardForm.WelcomeLabel1,
    WizardForm.WelcomeLabel2, False);
  LayoutInstalling;
  Log('Cuqui wizard initialized');
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  EndHeroAnimation(True);
  LayoutNavigation;
  case CurPageID of
    wpWelcome:
      begin
        WizardForm.NextButton.Caption := 'Continue';
        LayoutHeroPage(WizardForm.WelcomePage, WelcomeHero, WizardForm.WelcomeLabel1,
          WizardForm.WelcomeLabel2, False);
        AnimateHero(WelcomeHero);
      end;
    wpSelectDir:
      begin
        WizardForm.PageNameLabel.Caption := 'Choose where to install Cuqui';
        WizardForm.PageDescriptionLabel.Caption := 'Keep the default folder or choose a different location.';
        WizardForm.SelectDirLabel.Caption := 'Cuqui will be installed for your Windows account.';
        WizardForm.NextButton.Caption := 'Install Cuqui';
      end;
    wpInstalling:
      begin
        if IsBrowserUpdate then
          WizardForm.PageNameLabel.Caption := 'Updating Cuqui Browser'
        else
          WizardForm.PageNameLabel.Caption := 'Installing Cuqui Browser';
        WizardForm.PageDescriptionLabel.Caption := 'Please wait while Cuqui is installed.';
        LayoutInstalling;
        AnimateHero(InstallMark);
      end;
    wpFinished:
      begin
        { Preserve Setup's native reboot confirmation and error text when needed. }
        if not WizardForm.YesRadio.Visible and not WizardForm.NoRadio.Visible then
        begin
          WizardForm.WizardBitmapImage2.Visible := False;
          FinishHero.Visible := True;
          WizardForm.FinishedHeadingLabel.Caption := 'Ready to browse';
          WizardForm.FinishedLabel.Caption := 'Cuqui is installed. Launch it to complete your browser setup.';
          LayoutHeroPage(WizardForm.FinishedPage, FinishHero, WizardForm.FinishedHeadingLabel,
            WizardForm.FinishedLabel, True);
          WizardForm.NextButton.Caption := 'Done';
          AnimateHero(FinishHero);
        end;
      end;
  end;
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
var
  Percent: Integer;
  Action: String;
begin
  if (MaxProgress <= 0) or (PercentLabel = nil) then
    Exit;
  Percent := Round(CurProgress * 100.0 / MaxProgress);
  if Percent < 0 then Percent := 0;
  if Percent > 100 then Percent := 100;
  if Percent = LastInstallPercent then Exit;
  LastInstallPercent := Percent;
  PercentLabel.Caption := IntToStr(Percent) + '%';
  if IsBrowserUpdate then Action := 'Updating' else Action := 'Installing';
  WizardForm.Caption := Action + ' Cuqui Browser (' + IntToStr(Percent) + '%)';
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
  begin
    WizardForm.Caption := 'Finishing Cuqui installation';
    WizardForm.StatusLabel.Caption := 'Finalizing installation...';
    WritePurgeCachesMarker;
    MarkUpdatedProfileForBinding;
    PurgeCuquiStartupCaches;
  end;
end;

procedure DeinitializeSetup;
begin
  { May run even if InitializeWizard was never reached. }
  EndHeroAnimation(False);
  if InstallMutex <> 0 then
  begin
    ReleaseInstallMutex(InstallMutex);
    CloseHandle(InstallMutex);
    InstallMutex := 0;
  end;
end;
