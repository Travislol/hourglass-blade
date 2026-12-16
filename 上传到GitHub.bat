@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在把游戏上传到 GitHub ...
echo.
powershell -NoProfile -Command "$f=(Resolve-Path sw.js).Path; $t=[IO.File]::ReadAllText($f); $t=$t -replace 'const VER = ''.*?''', ('const VER = ''hb-'+(Get-Date -Format 'yyyyMMdd-HHmm')+''''); [IO.File]::WriteAllText($f,$t,(New-Object Text.UTF8Encoding $false))"
git add -A
for /f "tokens=*" %%i in ('powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm'"') do set NOW=%%i
git diff --cached --quiet || git commit -q -m "更新游戏 %NOW%"
git pull -q --rebase origin main
git push origin main
if errorlevel 1 (
  echo.
  echo 上传失败，请把上面的错误信息发给 Claude。
) else (
  echo.
  echo 上传完成！1～2 分钟后在手机上刷新网页即可看到新版本。
)
echo.
pause
