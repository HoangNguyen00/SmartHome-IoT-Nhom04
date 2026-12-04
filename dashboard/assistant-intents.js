// Whitelist nguyên câu: không đoán hành động khi có phủ định hoặc nhiều ý.
export function normalizeSpeech(text){return String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[?!.,;:]+/g,' ').replace(/\s+/g,' ').trim();}
export function parseIntent(text){
  let s=normalizeSpeech(text).replace(/^(?:lam on |hay |vui long |tro ly oi |cho toi )/,'').replace(/(?: nhe| nhe ban| giup toi| di)$/,'').trim();
  const device='(den|may lanh|dieu hoa|dieu hoà)';
  let m=s.match(new RegExp(`^(bat|mo|tat|dong) ${device}$`));
  if(m)return {type:'device',device:m[2]==='den'?'light':'ac',command:['bat','mo'].includes(m[1])?'ON':'OFF'};
  m=s.match(new RegExp(`^(?:${device} (?:dang )?(?:bat hay tat|dang bat hay tat|co bat khong|bat khong|the nao)|trang thai ${device})$`));
  if(m)return {type:'deviceQuery',device:(m[1]||m[2])==='den'?'light':'ac'};
  m=s.match(/^(?:(?:chuyen|chuyen sang|bat|chon) (?:che do )?|che do )(tu dong|thu cong|auto|manual)$/);
  if(m)return {type:'mode',mode:['auto','tu dong'].includes(m[1])?'AUTO':'MANUAL'};
  if(/^(?:nhiet do(?: hien tai| trong phong)?|nhiet do (?:la bao nhieu|bao nhieu))$/.test(s))return {type:'sensor',key:'temperature'};
  if(/^(?:do am(?: hien tai| trong phong)?|do am (?:la bao nhieu|bao nhieu))$/.test(s))return {type:'sensor',key:'humidity'};
  if(/^(?:anh sang(?: hien tai| trong phong)?|anh sang (?:la bao nhieu|bao nhieu))$/.test(s))return {type:'sensor',key:'ldr'};
  if(/^(?:co (?:phat hien )?chuyen dong(?: khong)?|chuyen dong|tinh trang chuyen dong)$/.test(s))return {type:'sensor',key:'pir'};
  if(/^(?:kiem tra ket noi|ket noi (?:the nao|hien tai)|tinh trang ket noi)$/.test(s))return {type:'connection'};
  if(/^(?:dang o che do nao|che do (?:hien tai|nao)|dang (?:o )?che do gi)$/.test(s))return {type:'modeQuery'};
  return {type:'unknown'};
}
export function answerQuery(intent,home){
  if(intent.type==='connection')return home.ready?'Thiết bị đã kết nối và được xác minh.':home.connected?'Website kết nối, thiết bị chưa sẵn sàng.':'Website chưa kết nối với hệ thống.';
  if(intent.type==='modeQuery')return home.ready&&home.snapshot?.mode?`Chế độ hiện tại: ${home.snapshot.mode==='AUTO'?'Tự động':'Thủ công'}.`:'Chưa xác minh được chế độ hiện tại.';
  if(intent.type==='deviceQuery'){const d=home.device(intent.device),name=intent.device==='light'?'Đèn':'Máy lạnh';if(!['ON','OFF'].includes(d.reported))return `${name}: chưa có dữ liệu.`;return `${name}: ${home.verified(intent.device)?'hiện đang':'lần cuối được báo'} ${d.reported==='ON'?'bật':'tắt'}${home.verified(intent.device)?'':', trạng thái hiện tại chưa xác minh'}.`;}
  if(intent.type==='sensor'){const data=home.snapshot?.sensor,v=data?.value?.[intent.key];if(v===undefined||v===null)return 'Chưa có dữ liệu cảm biến.';const prefix=home.connected&&data.quality==='verified'?'Hiện tại':'Lần cập nhật cuối';const descriptions={temperature:`nhiệt độ ${v} độ C`,humidity:`độ ẩm ${v} phần trăm`,ldr:`ánh sáng ${v} ADC`,pir:v==='HIGH'?'có phát hiện chuyển động':'không phát hiện chuyển động'};return `${prefix}: ${descriptions[intent.key]}.`;}
  return 'Mình chưa hiểu hoặc câu lệnh có nhiều ý. Hãy nói một yêu cầu rõ ràng.';
}
