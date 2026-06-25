Set WshShell = CreateObject("WScript.Shell")
' Executa o arquivo .bat em modo oculto (sem a janela preta do prompt)
WshShell.Run "cmd.exe /c Iniciar_Separador.bat", 0, False
Set WshShell = Nothing
