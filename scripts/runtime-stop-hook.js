// Node-RED chính thức hỗ trợ thông điệp IPC 'shutdown', gọi RED.stop().
// Chỉ runtime do Start.bat quản lý được truyền đường dẫn tín hiệu riêng.
const fs=require('node:fs');
const path=require('node:path');
const signal=process.env.SMART_HOME_STOP_FILE;
if(signal){
  const target=path.resolve(signal);
  const timer=setInterval(()=>{
    if(!fs.existsSync(target))return;
    clearInterval(timer);
    try{fs.unlinkSync(target);}catch(_){/* Dấu hiệu tạm sẽ không làm thay đổi dữ liệu. */}
    process.emit('message','shutdown');
  },500);
  timer.unref();
}
