Unicode true
Name "PDF Animator"
VIProductVersion "0.7.1.0"
VIAddVersionKey "ProductName" "PDF Animator"
VIAddVersionKey "ProductVersion" "0.7.1"
VIAddVersionKey "FileDescription" "PDF Animator Installer"
VIAddVersionKey "FileVersion" "0.7.1"
VIAddVersionKey "LegalCopyright" "Copyright 2026 YeaBrave and contributors"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\PDF Animator"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
  SetOutPath "$INSTDIR"
  ; Remove only known legacy files from previous per-user installations.
  Delete "$INSTDIR\PDF-Animator.exe"
  Delete "$INSTDIR\ffmpeg.exe"
  Delete "$INSTDIR\ffprobe.exe"
  Delete "$INSTDIR\pdfium.dll"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\PDF Animator\PDF Animator.lnk"
  File /r "${APP}\*"
  CreateDirectory "$SMPROGRAMS\PDF Animator"
  CreateShortcut "$SMPROGRAMS\PDF Animator\文献动效工作台.lnk" "$INSTDIR\文献动效工作台.exe"
  WriteUninstaller "$INSTDIR\runtime\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator" "DisplayName" "PDF Animator"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator" "DisplayVersion" "0.7.1"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator" "UninstallString" '"$INSTDIR\runtime\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator" "InstallLocation" "$INSTDIR"
SectionEnd
Function un.onInit
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator" "InstallLocation"
  StrCmp $0 "" 0 +2
  Abort
  StrCpy $INSTDIR $0
FunctionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\PDF Animator\文献动效工作台.lnk"
  RMDir "$SMPROGRAMS\PDF Animator"
  Delete "$INSTDIR\文献动效工作台.exe"
  Delete "$INSTDIR\runtime\ffmpeg.exe"
  Delete "$INSTDIR\runtime\pdfium.dll"
  Delete "$INSTDIR\runtime\SourceHanSansSC-Regular.otf"
  Delete "$INSTDIR\runtime\Uninstall.exe"
  RMDir "$INSTDIR\runtime"
  Delete "$INSTDIR\ffmpeg.exe"
  Delete "$INSTDIR\ffprobe.exe"
  Delete "$INSTDIR\pdfium.dll"
  Delete "$INSTDIR\README.txt"
  RMDir /r "$INSTDIR\Licenses"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFAnimator"
SectionEnd
