const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const bcrypt=createRequire(path.join(root,'node-red/package.json'))('bcryptjs');
const file=()=>process.env.SMART_HOME_SECURITY_CONFIG?path.resolve(process.env.SMART_HOME_SECURITY_CONFIG):path.join(root,'config/security.json');
function validate(c){
  const valid=x=>x && typeof x.user==='string' && /^[a-zA-Z0-9._-]{1,40}$/.test(x.user) && typeof x.hash==='string' && /^\$2[aby]\$1[0-4]\$[./A-Za-z0-9]{53}$/.test(x.hash);
  if(!c||!valid(c.admin)||!valid(c.user)||c.admin.user===c.user.user||c.admin.hash===c.user.hash)throw Error('Cấu hình bảo mật không hợp lệ; chạy Setup.bat để tạo hai tài khoản riêng.');
  return c;
}
function load(){try{return validate(JSON.parse(fs.readFileSync(file(),'utf8')));}catch(e){throw Error('Không thể nạp cấu hình bảo mật. Chạy Setup.bat. '+e.message);}}
async function create(input){
  if(!input || typeof input.adminPassword!=='string'||typeof input.userPassword!=='string'||input.adminPassword.length<10||input.userPassword.length<10||Buffer.byteLength(input.adminPassword)>72||Buffer.byteLength(input.userPassword)>72||input.adminPassword===input.userPassword)throw Error('Mật khẩu phải khác nhau, dài ít nhất 10 ký tự và tối đa 72 byte UTF-8.');
  const config=validate({admin:{user:input.adminUser,hash:await bcrypt.hash(input.adminPassword,12)},user:{user:input.userUser,hash:await bcrypt.hash(input.userPassword,12)}});
  const target=file();
  fs.mkdirSync(path.dirname(target),{recursive:true});
  const temporary=path.join(path.dirname(target),'.security-'+crypto.randomBytes(16).toString('hex')+'.tmp');
  let descriptor;
  let created=false;
  try{
    descriptor=fs.openSync(temporary,'wx',0o600);
    created=true;
    fs.writeFileSync(descriptor,JSON.stringify(config,null,2)+'\n');
    fs.closeSync(descriptor);descriptor=undefined;
    fs.linkSync(temporary,target); // Xuất bản nguyên vẹn, không ghi đè cấu hình đã có.
  }finally{if(descriptor!==undefined)fs.closeSync(descriptor);if(created)fs.unlinkSync(temporary);}
}
if(require.main===module){
  (async()=>{if(process.argv[2]==='check'){load();console.log('Cấu hình bảo mật hợp lệ.');return;}const mode=process.argv[2];if(mode!=='init'&&mode!=='init-base64')throw Error('Dùng init, init-base64 hoặc check.');let data='';process.stdin.setEncoding('utf8');for await(const chunk of process.stdin){data+=chunk;if(data.length>8192)throw Error('Dữ liệu quá dài.');}let input;try{if(mode==='init-base64'){const encoded=data.trim();if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))throw Error();data=Buffer.from(encoded,'base64').toString('utf8');}input=JSON.parse(data.replace(/^\uFEFF/,''));}catch{throw Error('Không đọc được dữ liệu tài khoản. Vui lòng kiểm tra môi trường PowerShell và thử lại.');}await create(input);console.log('Đã tạo cấu hình bảo mật cục bộ.');})().catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={load,validate,create,file};
