param([Parameter(Mandatory=$true)][ValidateSet('setup','start','stop')][string]$Action)
$ErrorActionPreference = 'Stop'
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $OutputEncoding
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$nodeRedDir = Join-Path $projectRoot 'node-red'
$runtimeDir = Join-Path $nodeRedDir '.runtime'
$recordPath = Join-Path $runtimeDir 'managed-process.json'
$securityPath = Join-Path $projectRoot 'config\security.json'
$mqttPath = Join-Path $projectRoot 'config\mqtt.json'
$settingsPath = Join-Path $nodeRedDir 'settings.js'
$firmwareDir = Join-Path $projectRoot 'firmware\esp32'
$listenPort = 1880
if($env:SMART_HOME_PORT){$parsed=0;if(-not [int]::TryParse($env:SMART_HOME_PORT,[ref]$parsed) -or $parsed -lt 1 -or $parsed -gt 65535){throw 'SMART_HOME_PORT không hợp lệ.'};$listenPort=$parsed}
function Get-Program([string]$Name) { $found=Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1; if($found){return $found.Source}; return $null }
function Get-PlatformIO {
  $found=Get-Program 'pio.exe'; if($found){return $found}
  $candidate=Join-Path $env:USERPROFILE '.platformio\penv\Scripts\platformio.exe'; if(Test-Path -LiteralPath $candidate){return $candidate}; return $null
}
function Invoke-Node([string[]]$Arguments) { & $script:nodeExe @Arguments; if($LASTEXITCODE -ne 0){throw 'Kiểm tra hoặc lệnh Node.js thất bại.'} }
function Require-Programs {
  $script:nodeExe=Get-Program 'node.exe'; $script:npmExe=Get-Program 'npm.cmd'
  if(-not $script:nodeExe -or -not $script:npmExe){throw 'Thiếu Node.js/npm. Cài bản LTS từ https://nodejs.org/ rồi chạy lại Setup.bat.'}
  & $script:nodeExe -e "const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||(major===22&&minor<9))process.exit(1)"
  if($LASTEXITCODE -ne 0){throw 'Node.js quá cũ. Cài Node.js LTS từ https://nodejs.org/ rồi chạy lại Setup.bat.'}
}
function Get-Password([string]$Prompt) {
  $secure=Read-Host $Prompt -AsSecureString
  $ptr=[System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try{return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}finally{[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secure.Dispose()}
}
function Read-AccountName([string]$Prompt, [string]$OtherName) {
  while($true) {
    $name=[string](Read-Host $Prompt)
    if($name -cnotmatch '^[a-zA-Z0-9._-]{1,40}$'){Write-Host 'Tên phải có 1–40 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.';continue}
    if($OtherName -and $name -ceq $OtherName){Write-Host 'Tên hai tài khoản phải khác nhau.';continue}
    return $name
  }
}
function Read-AccountPassword([string]$Label, [string]$OtherPassword) {
  while($true) {
    $password=[string](Get-Password "Mật khẩu $Label (ít nhất 10 ký tự, tối đa 72 byte UTF-8)")
    if($password.Length -lt 10 -or [Text.Encoding]::UTF8.GetByteCount($password) -gt 72){Write-Host 'Mật khẩu phải có ít nhất 10 ký tự và không quá 72 byte UTF-8. Vui lòng nhập lại.';continue}
    if($OtherPassword -and $password -ceq $OtherPassword){Write-Host 'Mật khẩu hai tài khoản phải khác nhau. Vui lòng nhập lại.';continue}
    $confirmation=[string](Get-Password "Nhập lại mật khẩu $Label")
    if($password -cne $confirmation){Write-Host 'Mật khẩu nhập lại không khớp. Vui lòng nhập lại.';continue}
    return $password
  }
}
function Check-Extensions {
  $code=Get-Program 'code.cmd';if(-not $code){Write-Host 'Chưa tìm thấy VS Code: https://code.visualstudio.com/';return}
  $extensions=@(& $code --list-extensions 2>$null)
  foreach($id in @('platformio.platformio-ide','wokwi.wokwi-vscode')){if($extensions -notcontains $id){
    Write-Host "Thiếu extension $id."
    if((Read-Host "Cài $id bằng VS Code? (y/N)") -match '^[yY]$'){& $code --install-extension $id;if($LASTEXITCODE -ne 0){Write-Host "Không cài được $id; mở Extensions trong VS Code để cài thủ công."}}
    else{Write-Host "Mở Extensions trong VS Code và cài $id trước khi sử dụng."}
  }}
}
function Test-Dependencies {
  $lock=Join-Path $nodeRedDir 'package-lock.json';$stamp=Join-Path $runtimeDir 'dependency-lock.sha256';$red=Join-Path $nodeRedDir 'node_modules\node-red\red.js'
  if(-not (Test-Path -LiteralPath $red) -or -not (Test-Path -LiteralPath $stamp)){return $false}
  return ((Get-Content -Raw -LiteralPath $stamp).Trim() -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $lock).Hash)
}
function Test-Firmware {
  & $script:nodeExe (Join-Path $projectRoot 'scripts\mqtt-config.js') check | Out-Host
  if($LASTEXITCODE -ne 0){return $false}
  $build=Join-Path $firmwareDir '.pio\build\esp32dev';$binary=Join-Path $build 'firmware.bin';$elf=Join-Path $build 'firmware.elf'
  if(-not (Test-Path -LiteralPath $elf) -or -not (Test-Path -LiteralPath $binary)){return $false}
  $built=(Get-Item -LiteralPath $binary).LastWriteTimeUtc
  $inputs=@(Get-ChildItem -LiteralPath (Join-Path $firmwareDir 'src'),(Join-Path $firmwareDir 'include') -File -Recurse);$inputs+=Get-Item -LiteralPath (Join-Path $firmwareDir 'platformio.ini'),(Join-Path $projectRoot 'scripts\platformio_config.py')
  return (@($inputs | Where-Object {$_.LastWriteTimeUtc -gt $built}).Count -eq 0)
}
function Setup-Project {
  Require-Programs
  Write-Host 'Đang kiểm tra Node.js, npm, VS Code và các extension...'
  & $nodeExe --version; & $npmExe --version; Check-Extensions
  $pio=Get-PlatformIO
  if(-not $pio){throw 'Thiếu PlatformIO. Cài PlatformIO IDE trong VS Code: https://platformio.org/install/ide?install=vscode rồi chạy lại Setup.bat.'}
  $drive=Get-PSDrive -Name ([System.IO.Path]::GetPathRoot($projectRoot).Substring(0,1));if($drive.Free -lt 1GB){throw 'Cần ít nhất 1 GB dung lượng trống để cài và build.'}
  if(-not (Test-Dependencies)) {
    Write-Host 'Đang kiểm tra kết nối registry và cài thư viện Node-RED (npm ci)...'
    try{$null=Invoke-WebRequest -UseBasicParsing -Uri 'https://registry.npmjs.org/' -TimeoutSec 15}catch{throw 'Không kết nối được registry npm. Kiểm tra Internet rồi chạy lại Setup.bat.'}
    Push-Location $nodeRedDir; try{& $npmExe ci; if($LASTEXITCODE -ne 0){throw 'npm ci thất bại; kiểm tra mạng rồi chạy lại Setup.bat.'}}finally{Pop-Location}
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $nodeRedDir 'package-lock.json')).Hash | Set-Content -Encoding ascii -LiteralPath (Join-Path $runtimeDir 'dependency-lock.sha256')
  } else {Write-Host 'Thư viện đã sẵn sàng; không cài lại.'}
  if(-not (Test-Path -LiteralPath $mqttPath)){Invoke-Node -Arguments @((Join-Path $projectRoot 'scripts\mqtt-config.js'),'init')}else{Write-Host 'Giữ nguyên cấu hình MQTT đã có.'}
  if(-not (Test-Path -LiteralPath $securityPath)) {
    Write-Host 'Tạo hai tài khoản riêng: quản trị Node-RED và sử dụng Smart Home. Không dùng mật khẩu giống nhau.'
    $adminUser=Read-AccountName 'Tên quản trị' ''
    $adminPassword=Read-AccountPassword 'quản trị' ''
    $userUser=Read-AccountName 'Tên người dùng Smart Home' $adminUser
    $userPassword=Read-AccountPassword 'Smart Home' $adminPassword
    $payload=@{adminUser=$adminUser;adminPassword=$adminPassword;userUser=$userUser;userPassword=$userPassword}|ConvertTo-Json -Compress
    # Chỉ truyền ASCII qua pipe Windows; Node giải mã UTF-8 trước khi đọc JSON.
    $encodedPayload=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($payload))
    try{$encodedPayload | & $nodeExe (Join-Path $projectRoot 'scripts\security-config.js') init-base64;if($LASTEXITCODE -ne 0){throw 'Không tạo được cấu hình bảo mật; kiểm tra lỗi phía trên.'}}finally{$encodedPayload=$null;$payload=$null;$adminPassword=$null;$userPassword=$null}
  } else {Write-Host 'Giữ nguyên cấu hình đăng nhập đã có.'}
  Invoke-Node -Arguments @((Join-Path $projectRoot 'scripts\security-config.js'),'check')
  if(-not (Test-Firmware)){Write-Host 'Đang build firmware...';& $pio run -d $firmwareDir;if($LASTEXITCODE -ne 0){throw 'Build thất bại. Kiểm tra Internet và PlatformIO rồi chạy lại Setup.bat.'};if(-not (Test-Firmware)){throw 'Firmware chưa khớp cấu hình hoặc thiếu artifact.'}}
  Write-Host 'Setup hoàn tất. Mở Start.bat để chạy hệ thống.'
}
function Read-Managed {
  if(-not (Test-Path -LiteralPath $recordPath)){return $null}
  try{$record=Get-Content -Raw -Encoding UTF8 -LiteralPath $recordPath | ConvertFrom-Json;$proc=Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$record.pid)" -ErrorAction SilentlyContinue
    if(-not $proc){return $null}
    if($proc.ExecutablePath -ine $record.exe -or $proc.CreationDate.ToUniversalTime().ToString('o') -ne $record.created -or -not $proc.CommandLine.Contains($settingsPath) -or -not $proc.CommandLine.Contains($runtimeDir)){return $null}
    return $proc
  }catch{return $null}
}
function Start-Project {
  Require-Programs; if(-not (Test-Dependencies)){throw 'Thư viện chưa sẵn sàng hoặc lockfile đã đổi. Chạy Setup.bat.'}
  Invoke-Node -Arguments @((Join-Path $projectRoot 'scripts\security-config.js'),'check');if(-not (Test-Firmware)){throw 'Firmware chưa khớp cấu hình hoặc thiếu artifact. Chạy Setup.bat.'}
  $managed=Read-Managed;$listener=Get-NetTCPConnection -LocalPort $listenPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if($listener -and (-not $managed -or $listener.OwningProcess -ne $managed.ProcessId)){throw "Cổng $listenPort đang được tiến trình khác sử dụng. Không tự tắt tiến trình đó; hãy kiểm tra và dừng đúng ứng dụng nếu cần."}
  if(-not $managed){
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    $stamp=[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-ffff');$out=Join-Path $runtimeDir "start-$stamp.log";$err=Join-Path $runtimeDir "error-$stamp.log"
    $red=Join-Path $nodeRedDir 'node_modules\node-red\red.js';$hook=Join-Path $projectRoot 'scripts\runtime-stop-hook.js';$stopFile=Join-Path $runtimeDir ('stop-'+[guid]::NewGuid().ToString('N')+'.signal');$launchArguments=@('--require',('"{0}"' -f $hook),('"{0}"' -f $red),'--userDir',('"{0}"' -f $runtimeDir),'--settings',('"{0}"' -f $settingsPath))
    $previousStop=$env:SMART_HOME_STOP_FILE;$previousPort=$env:PORT;$env:SMART_HOME_STOP_FILE=$stopFile;$env:PORT=[string]$listenPort
    try{$started=Start-Process -FilePath $nodeExe -ArgumentList $launchArguments -WorkingDirectory $nodeRedDir -WindowStyle Hidden -PassThru -RedirectStandardOutput $out -RedirectStandardError $err}finally{$env:SMART_HOME_STOP_FILE=$previousStop;$env:PORT=$previousPort}
    $proc=$null;for($i=0;$i -lt 30 -and -not $proc;$i++){Start-Sleep -Milliseconds 100;$proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($started.Id)" -ErrorAction SilentlyContinue}
    if(-not $proc){throw 'Node-RED không khởi động. Xem log trong node-red\.runtime.'}
    @{pid=$proc.ProcessId;exe=$proc.ExecutablePath;created=$proc.CreationDate.ToUniversalTime().ToString('o');stopFile=$stopFile} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $recordPath
    $managed=Read-Managed;if(-not $managed){throw 'Không xác minh được tiến trình; không coi runtime đã sẵn sàng.'}
  }
  $ready=$false
  for($i=0;$i -lt 100 -and -not $ready;$i++){try{$response=Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$listenPort/smart-home/" -TimeoutSec 2;if($response.StatusCode -eq 401){$ready=$true}}catch{if($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401){$ready=$true}};if(-not $ready){Start-Sleep -Milliseconds 200}}
  $owner=Get-NetTCPConnection -LocalPort $listenPort -State Listen -ErrorAction SilentlyContinue | Where-Object {$_.OwningProcess -eq $managed.ProcessId} | Select-Object -First 1
  if(-not $ready -or -not $owner){throw 'Runtime chưa sẵn sàng hoặc không sở hữu cổng mong đợi. Xem log trong node-red\.runtime; không mở website.'}
  Write-Host 'Runtime đã phản hồi yêu cầu đăng nhập. MQTT và ESP32: chưa kiểm tra; xem trạng thái sau khi đăng nhập.'
  Start-Process "http://localhost:$listenPort/smart-home/"
  if((Read-Host 'Mở VS Code để chạy Wokwi? (y/N)') -match '^[yY]$'){$code=Get-Program 'code.cmd';if($code){& $code $projectRoot}else{Write-Host 'Không tìm thấy VS Code. Mở workspace dự án thủ công.'}}
  Write-Host 'Trong VS Code: Wokwi: Select Config File → firmware/esp32/wokwi.toml, sau đó Wokwi: Start Simulator.'
}
function Stop-Project {
  $proc=Read-Managed;if(-not $proc){Write-Host 'Không có tiến trình được công cụ xác minh; không dừng tiến trình nào.'}else{
    $record=Get-Content -Raw -Encoding UTF8 -LiteralPath $recordPath | ConvertFrom-Json;$signal=[System.IO.Path]::GetFullPath($record.stopFile)
    if([System.IO.Path]::GetDirectoryName($signal) -ine $runtimeDir -or [System.IO.Path]::GetFileName($signal) -notmatch '^stop-[0-9a-f]{32}\.signal$'){throw 'Đường dẫn tín hiệu dừng không hợp lệ; không dừng tiến trình.'}
    New-Item -ItemType File -Path $signal -ErrorAction Stop | Out-Null
    for($i=0;$i -lt 150 -and (Read-Managed);$i++){Start-Sleep -Milliseconds 100}
    if(Read-Managed){throw 'Node-RED chưa dừng an toàn trong thời gian chờ; không ép tắt.'}
    Write-Host 'Node-RED đã hoàn tất dừng an toàn.'
  }
  Write-Host 'Dừng Wokwi thủ công bằng nút Stop trong Wokwi Simulator.'
}
try{switch($Action){setup{Setup-Project}start{Start-Project}stop{Stop-Project}}}catch{Write-Host ('Lỗi: '+$_.Exception.Message) -ForegroundColor Red;exit 1}
