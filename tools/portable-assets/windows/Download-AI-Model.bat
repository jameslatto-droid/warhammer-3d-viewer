@echo off
setlocal
title Warhammer Workbench - Optional Local AI Setup

echo Warhammer Workbench optional local AI setup
echo This script uses an existing, running Ollama service.
echo It does not install Ollama, start or stop it, or terminate any process.
echo Model downloads require an internet connection and several gigabytes of disk space.
echo.

where ollama.exe >nul 2>&1
if errorlevel 1 (
    echo Ollama was not found in PATH.
    echo Install it from https://ollama.com/download/windows, start it yourself,
    echo then run this script again.
    pause
    exit /b 1
)

ollama.exe list >nul 2>&1
if errorlevel 1 (
    echo The existing Ollama service is not responding.
    echo Start Ollama yourself, then run this script again.
    pause
    exit /b 1
)

echo This will download llama3.2 and one vision model to your Ollama storage.
choice /C YN /M "Continue with the optional model downloads"
if errorlevel 2 exit /b 0

ollama.exe pull llama3.2
if errorlevel 1 (
    echo Text model download failed. No service was stopped or changed.
    pause
    exit /b 1
)

echo.
echo Choose the vision model. Gemma 3 4B has stronger image analysis;
echo Moondream is smaller for computers with limited memory.
choice /C GM /M "Choose Gemma 3 4B or Moondream"
if errorlevel 2 (
    set "VISION_MODEL=moondream"
) else (
    set "VISION_MODEL=gemma3:4b"
)

ollama.exe pull %VISION_MODEL%
if errorlevel 1 (
    echo Vision model download failed. No service was stopped or changed.
    pause
    exit /b 1
)

if not exist "%~dp0ollama" mkdir "%~dp0ollama"
if errorlevel 1 (
    echo Could not create the configuration directory.
    pause
    exit /b 1
)
>"%~dp0ollama\model-config.txt" echo text=llama3.2
if errorlevel 1 (
    echo Could not write the model configuration.
    pause
    exit /b 1
)
>>"%~dp0ollama\model-config.txt" echo vision=%VISION_MODEL%
if errorlevel 1 (
    echo Could not write the vision model configuration.
    pause
    exit /b 1
)
echo.
echo Models are ready. In Warhammer Workbench Settings, check the AI status.
pause
