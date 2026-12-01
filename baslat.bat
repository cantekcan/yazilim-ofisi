@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Yazilim Ofisi
echo.
echo [1/4] Kod guncelleniyor...
git pull || goto hata
echo.
echo [2/4] Bagimliliklar kuruluyor...
call npm run setup || goto hata
if not exist .env (
  copy .env.example .env >nul
  echo.
  echo .env olusturuldu. Acilan dosyada GROQ_API_KEY= satirina anahtari yazip kaydedin, sonra Notepad'i kapatin.
  notepad .env
)
echo.
echo [3/4] Tarayici aciliyor: http://127.0.0.1:3333
start "" http://127.0.0.1:3333
echo.
echo [4/4] Panel calisiyor. Kapatmak icin bu pencereyi kapatin.
call npm run panel
goto :eof

:hata
echo.
echo HATA olustu. Yukaridaki mesaji kopyalayip gonderin.
pause
