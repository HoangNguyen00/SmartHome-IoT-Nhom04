// Adapter HTTP: không quyết định AUTO hoặc tự quản lý command/ACK.
function handle(msg, state) {
  const reply = (status, body) => [null,null,{...msg,statusCode:status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},payload:body}];
  const headers = msg.req?.headers || {};
  const host = headers.host || '';
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) || (headers.origin && headers.origin !== `http://${host}`) || headers['sec-fetch-site'] === 'cross-site')
    return reply(403,{accepted:false,message:'Chỉ chấp nhận yêu cầu cùng nguồn trên localhost.'});
  if ((headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415,{accepted:false,message:'Yêu cầu phải là JSON.'});
  const body = msg.payload;
  const deviceRequest = msg.req?.route?.path === '/smart-home/control/device';
  const modeRequest = msg.req?.route?.path === '/smart-home/control/mode';
  const object = body && typeof body === 'object' && !Array.isArray(body);
  const valid = object && (deviceRequest ? Object.keys(body).length === 2 && ['light','ac'].includes(body.device) && ['ON','OFF'].includes(body.command) : modeRequest && Object.keys(body).length === 1 && ['AUTO','MANUAL'].includes(body.mode));
  if (!valid) return reply(400,{accepted:false,message:'Thiết bị, lệnh hoặc chế độ không hợp lệ.'});
  if (state.broker !== true || state.device?.verified !== true) return reply(409,{accepted:false,message:'ESP32 chưa sẵn sàng hoặc kết nối chưa được xác minh.'});
  if (deviceRequest && (state.devices?.[body.device]?.quality !== 'verified' || state.devices[body.device].pending)) return reply(409,{accepted:false,message:'Trạng thái thiết bị chưa xác minh hoặc đang chờ ACK.'});
  const output = reply(202,{accepted:true,confirmed:false,message:'Yêu cầu được tiếp nhận. Kết quả thực thi xem trong snapshot/ACK.'});
  if (deviceRequest) output[0] = {payload:{device:body.device,command:body.command}};
  else output[1] = {topic:'control/mode',payload:body.mode};
  return output;
}
module.exports = {handle};
