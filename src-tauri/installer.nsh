; Include WebView2Loader.dll and handle language-specific configuration
!macro NSIS_HOOK_PREINSTALL
  File "E:\twork\homesmith\src-tauri\target\release\WebView2Loader.dll"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Read selected installer language and write app language config
  ReadRegStr $R7 HKCU "${MANUPRODUCTKEY}" "Installer Language"
  ${If} $R7 == "SimpChinese"
    FileOpen $R8 "$INSTDIR\applang.cfg" w
    FileWrite $R8 "zh"
    FileClose $R8
    ; Start menu shortcut with Chinese name
    !insertmacro MUI_STARTMENU_GETFOLDER Application $R9
    CreateShortcut "$SMPROGRAMS\$R9\房小匠.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\$R9\房小匠.lnk"
    ; Desktop shortcut with Chinese name
    CreateShortcut "$DESKTOP\房小匠.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$DESKTOP\房小匠.lnk"
  ${Else}
    FileOpen $R8 "$INSTDIR\applang.cfg" w
    FileWrite $R8 "en"
    FileClose $R8
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\applang.cfg"
  ; Clean up Chinese-named shortcuts
  !insertmacro MUI_STARTMENU_GETFOLDER Application $R8
  Delete "$SMPROGRAMS\$R8\房小匠.lnk"
  Delete "$DESKTOP\房小匠.lnk"
!macroend
