const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {pathToFileURL} = require('node:url');
const {handle} = require('../../node-red/lib/control-api');
const localRequire = createRequire(path.resolve(__dirname,'../../node-red/package.json'));
let component,register;
test.before(async()=>{
  component=(await import(pathToFileURL(path.resolve(__dirname,'../../dashboard/state.js')))).default;
  register=(await import(pathToFileURL(path.resolve(__dirname,'../../dashboard/register.js')))).register;
});
function snapshot() {
  return {timestamp:'2026-12-04T06:00:00Z',mode:'AUTO',broker:true,device:{verified:true},sensor:{value:{temperature:31,humidity:40,ldr:2771,pir:'HIGH'},quality:'verified'},devices:{light:{quality:'verified',reported:'OFF',desired:'ON',pending:null},ac:{quality:'verified',reported:'ON',pending:null}},alerts:[]};
}
function instance(t) {
  const c = {...component.data(),snapshot:snapshot(),connected:true,syncing:false,extrasAt:Date.now(),historyDue:false};
  for (const [key,fn] of Object.entries(component.methods)) c[key]=fn.bind(c);
  for (const [key,fn] of Object.entries(component.computed)) Object.defineProperty(c,key,{get:()=>fn.call(c)});
  t.after(()=>component.unmounted.call(c));
  return c;
}
function request(payload,kind='device',headers={}) {
  return {payload,req:{route:{path:`/smart-home/control/${kind}`},headers:{host:'127.0.0.1:1880','content-type':'application/json',...headers}},res:{}};
}
test('HTTP API: hợp lệ trả 202 chưa confirmed và chỉ chuyển đến coordinator',()=>{
  const out=handle(request({device:'light',command:'ON'}),snapshot());
  assert.deepEqual(out[0],{payload:{device:'light',command:'ON'}});assert.equal(out[1],null);
  assert.equal(out[2].statusCode,202);assert.equal(out[2].payload.confirmed,false);
  assert.deepEqual(handle(request({mode:'MANUAL'},'mode'),snapshot())[1],{topic:'control/mode',payload:'MANUAL'});
});
test('HTTP API: từ chối payload thiếu/sai/thừa trường, không có output điều khiển',()=>{
  for(const body of [null,[],{},'ON',{device:'fan',command:'ON'},{device:'ac',command:'on'},{device:'ac',command:'ON',commandId:'injected'}]) {
    const out=handle(request(body),snapshot());assert.equal(out[2].statusCode,400);assert.equal(out[0],null);assert.equal(out[1],null);
  }
  assert.equal(handle(request({mode:'invalid'},'mode'),snapshot())[2].statusCode,400);
});
test('HTTP API: host ngoài loopback, origin khác và cross-site bị chặn',()=>{
  for(const headers of [{host:'evil.test:1880'},{origin:'http://evil.test'},{'sec-fetch-site':'cross-site'}])
    assert.equal(handle(request({device:'light',command:'ON'},'device',headers),snapshot())[2].statusCode,403);
  assert.equal(handle(request({mode:'AUTO'},'mode',{'content-type':'text/plain'}),snapshot())[2].statusCode,415);
});
test('HTTP API: mất broker, chưa xác minh, last_known và pending trả 409',()=>{
  for(const change of [s=>s.broker=false,s=>s.device.verified=false,s=>s.devices.light.quality='last_known',s=>s.devices.light.pending={command:'ON'}]) {
    const s=snapshot();change(s);const out=handle(request({device:'light',command:'ON'}),s);assert.equal(out[2].statusCode,409);assert.equal(out[0],null);
  }
});
test('Dashboard: startup không bịa số 0, reported không theo desired',t=>{
  const c=instance(t);assert.equal(c.reported('light'),'Đang tắt');assert.equal(c.active('ac'),true);
  c.snapshot=null;assert.equal(c.value(null),'—');assert.equal(c.value(0),'0');assert.equal(c.ready,false);assert.equal(c.reported('light'),'Chưa rõ trạng thái');assert.equal(c.currentState('light'),'unknown');
});
test('Dashboard: last_known và mất backend không bật mô hình phòng',t=>{
  const c=instance(t);c.snapshot.device.verified=false;c.snapshot.sensor.quality='last_known';assert.equal(c.active('ac'),false);assert.equal(c.reported('ac'),'Chưa rõ trạng thái');assert.match(c.deviceMessage('ac'),/Lần cuối: bật/);
  c.connected=false;assert.equal(c.blocked('light'),true);assert.match(c.quality,/Chưa kết nối/);assert.doesNotMatch(c.quality,/Dữ liệu hiện tại/);
});
test('Dashboard: HTTP 202 chỉ tiếp nhận, không sửa reported/mode; chặn bấm nhanh',async t=>{
  const c=instance(t);const calls=[];const before=structuredClone(c.snapshot);
  t.mock.method(global,'fetch',async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return {status:202,json:async()=>({accepted:true})};});
  const first=c.command('light','ON');c.command('light','OFF');await first;
  assert.equal(calls.length,1);assert.deepEqual(calls[0],{url:'/smart-home/control/device',body:{device:'light',command:'ON'}});assert.deepEqual(c.snapshot,before);assert.match(c.notice,/Chờ/);
});
test('Dashboard: chuyển mode qua HTTP, không optimistic và hiển thị lỗi 409',async t=>{
  const c=instance(t);const calls=[];
  t.mock.method(global,'fetch',async(url,options)=>{calls.push({url,payload:JSON.parse(options.body)});return {status:409,json:async()=>({message:'Thiết bị chưa sẵn sàng'})};});
  await c.mode('MANUAL');assert.deepEqual(calls,[{url:'/smart-home/control/mode',payload:{mode:'MANUAL'}}]);assert.equal(c.snapshot.mode,'AUTO');assert.match(c.notice,/chưa sẵn sàng/);
});
test('Dashboard: fake clock polling chỉ bắt đầu sau 2 giây kể từ phản hồi',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const c=instance(t);let calls=0;
  t.mock.method(global,'fetch',async()=>{calls++;return {ok:true,json:async()=>snapshot()};});
  await c.sync();assert.equal(calls,1);t.mock.timers.tick(1999);assert.equal(calls,1);t.mock.timers.tick(1);assert.equal(calls,2);
  await Promise.resolve();await Promise.resolve();
});
test('Dashboard: lỗi POST không được retry khi polling phục hồi',async t=>{
  const c=instance(t);let posts=0;
  t.mock.method(global,'fetch',async(url)=>{if(url.includes('/control/')){posts++;throw Error('network');}return {ok:true,json:async()=>snapshot()};});
  await c.command('light','ON');assert.equal(c.connected,false);assert.match(c.notice,/Không tự gửi lại/);
  await c.sync();assert.equal(c.connected,true);assert.equal(posts,1);
});
test('Dashboard: chỉ một snapshot request đang chạy, lỗi và phục hồi tự động',async t=>{
  const c=instance(t);let complete;let calls=0;
  t.mock.method(global,'fetch',()=>{calls++;return new Promise(resolve=>{complete=resolve;});});
  const first=c.sync();await c.sync();assert.equal(calls,1);
  complete({ok:false});await first;assert.equal(c.ready,false);
  const next=c.sync();complete({ok:true,json:async()=>snapshot()});await next;assert.equal(c.ready,true);
});
test('Dashboard: unmount bỏ phản hồi HTTP cũ và không tạo thêm timer',async t=>{
  const c=instance(t);let complete;
  t.mock.method(global,'fetch',()=>new Promise(resolve=>{complete=resolve;}));
  const pending=c.sync();component.unmounted.call(c);const before=c.snapshot;
  complete({ok:true,json:async()=>({...snapshot(),mode:'MANUAL'})});await pending;
  assert.equal(c.snapshot,before);assert.equal(c.stopped,true);
});
test('Dashboard: pending, timeout, rejected và ACK muộn có nhãn riêng',t=>{
  const c=instance(t);
  for(const [result,label] of [['confirmed','Đã xác nhận'],['timeout','Thiết bị không phản hồi đúng hạn'],['rejected','Lệnh bị từ chối'],['late_ack','Phản hồi muộn']]) {
    c.snapshot.devices.light.lastCommand={result};assert.equal(c.result('light'),label);
  }
  c.snapshot.devices.light.pending={command:'ON'};assert.equal(c.result('light'),'Đang chờ thiết bị');
});
test('Dashboard: sáng/tối lưu cục bộ, lỗi storage không làm hỏng giao diện',t=>{
  const c=instance(t);const old=global.localStorage;
  try {global.localStorage={setItem:()=>{throw Error('disabled');}};assert.doesNotThrow(()=>c.toggleTheme());assert.equal(c.theme,'dark');}finally{global.localStorage=old;}
});
test('Dashboard: render cả bốn trang với unknown và verified, không dùng ui-template',async()=>{
  const {createSSRApp}=localRequire('vue');const {renderToString}=localRequire('@vue/server-renderer');
  const html=fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8');
  const template=html.match(/<div id="app">([\s\S]*)<\/div>\s*<script type="module"/)[1];
  for(const state of [null,snapshot()]) for(const page of ['overview','control','analytics','system']) {
    const app=register(createSSRApp({...component,template,data:()=>({...component.data(),snapshot:state,connected:true,syncing:false,page})}));
    const rendered=await renderToString(app);assert.match(rendered,/<main/);assert.doesNotMatch(rendered,/NaN|undefined|Sắp triển khai|\/dashboard\/control/);
    const expected={overview:/Phòng khách/,control:/Ngôi nhà tự chăm sóc không gian/,analytics:/Lịch sử/,system:/Sự kiện gần đây/};assert.match(rendered,expected[page]);
    if(page==='overview'){assert.match(rendered,/class="(?=[^"]*\bcompact\b)(?=[^"]*\bdevice-card\b)[^"]*"/);assert.doesNotMatch(rendered,/Chi tiết điều khiển/);}
    if(page==='control')assert.match(rendered,/Chi tiết điều khiển/);
  }
  const flow=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../node-red/flows.json'),'utf8'));
  assert.equal(flow.some(n=>n.id.startsWith('03b1')),false);
  assert.deepEqual(flow.find(n=>n.id==='03b2000000000003').wires,[['08a1000000000001'],['d651594936826369'],['03b2000000000004']]);
});
test('Dashboard: render Analytics với dữ liệu thật theo hợp đồng, có ba trục riêng và bảng sự kiện',async()=>{
  const {createSSRApp}=localRequire('vue'),{renderToString}=localRequire('@vue/server-renderer');
  const html=fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8');
  const template=html.match(/<div id="app">([\s\S]*)<\/div>\s*<script type="module"/)[1];
  const row={group:'sensor',sequence:1,timestamp:'2026-12-04T06:00:00Z',temperature:31,humidity:40,ldr:2001,pir:'HIGH'};
  const stats={since:row.timestamp,commands:1,confirmed:1,confirmationRate:1,latencyMs:{average:200},devices:{light:{onMs:60000},ac:{onMs:0}}};
  const app=register(createSSRApp({...component,template,data:()=>({...component.data(),page:'analytics',snapshot:snapshot(),connected:true,syncing:false,stats,sensorHistory:[row],filteredHistory:[row],deviceHistory:[{sequence:2,timestamp:row.timestamp,light:'ON',ac:'OFF'}]})}));
  const rendered=await renderToString(app);
  assert.equal((rendered.match(/viewBox="0 0 380 180"/g)||[]).length,3);assert.match(rendered,/đơn vị ADC/);assert.match(rendered,/đơn vị °C/);assert.match(rendered,/2001/);assert.match(rendered,/31/);assert.match(rendered,/100.0%/);assert.doesNotMatch(rendered,/Hoạt động thiết bị<\/h2>/);assert.doesNotMatch(rendered,/NaN|undefined/);
});
