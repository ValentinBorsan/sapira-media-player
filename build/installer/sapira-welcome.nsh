; Keep the native Electron Builder wizard and add its standard Welcome page.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Safe per-user HKCU registration for .spb (Sapira Books Project).
; Respects modern Windows UserChoice defaults: registers ProgID + OpenWithProgids
; without requesting elevation, modifying UserChoice, or touching other apps.
!macro customInstall
  WriteRegStr HKCU "Software\Classes\Sapira.Books.Project" "" "Sapira Books Project"
  WriteRegStr HKCU "Software\Classes\Sapira.Books.Project" "FriendlyTypeName" "Sapira Books Project"
  WriteRegStr HKCU "Software\Classes\Sapira.Books.Project\DefaultIcon" "" '"$INSTDIR\resources\spb-document.ico",0'
  WriteRegStr HKCU "Software\Classes\Sapira.Books.Project\shell\open\command" "" '"$INSTDIR\Sapira Media Player.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.spb\OpenWithProgids" "Sapira.Books.Project" ""
  WriteRegStr HKCU "Software\Classes\.spb" "Content Type" "application/vnd.sapiraplayer.spb"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro customUnInstall
  DeleteRegValue HKCU "Software\Classes\.spb\OpenWithProgids" "Sapira.Books.Project"
  DeleteRegKey HKCU "Software\Classes\Sapira.Books.Project"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
