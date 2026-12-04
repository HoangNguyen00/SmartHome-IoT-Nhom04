const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const local=createRequire(path.resolve(__dirname,'../../node-red/package.json'));
let state,ui,register;
test.before(async()=>{const load=f=>import(pathToFileURL(path.resolve(__dirname,'../../dashboard/'+f)));state=(await load('state.js')).default;ui=await load('components.js');register=(await load('register.js')).register;});
function instance(t){const c=state.data();for(const[k,fn]of Object.entries(state.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(state.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});t.after(()=>state.unmounted.call(c));return c;}
test('Hoạt động: tối đa sáu mốc, phân biệt hai thiết bị và không suy diễn khoảng gián đoạn',t=>{
  const c=instance(t);c.deviceHistory=Array.from({length:24},(_,i)=>({sequence:i,timestamp:new Date(i*1000).toISOString(),sessionId:'s',light:i%2?'ON':'OFF',ac:i%2?'OFF':'ON'}));c.systemHistory=[{event:'mqtt_disconnected',timestamp:new Date(20500).toISOString()}];
  assert.equal(c.activityEvents.length,6);assert.deepEqual(new Set(c.activityEvents.map(r=>r.deviceKey)),new Set(['light','ac']));assert.ok(c.activityEvents.some(r=>r.state==='unknown'));c.activityDevice='ac';assert.ok(c.activityEvents.every(r=>r.deviceKey==='ac'));
});
test('Chi tiết: snapshot độc lập với polling, đóng trả focus; Escape và vòng Tab được hỗ trợ',async t=>{
  const c=instance(t);let focused=0;const button={isConnected:true,focus(){focused++;}};const row={event:'command_confirmed',commandId:'id-1',nested:{revision:4}};c.openDetail(row,{currentTarget:button});row.nested.revision=9;assert.equal(c.detailRecord.nested.revision,4);assert.equal(c.detailRecord.commandId,'id-1');c.closeDetail();await Promise.resolve();assert.equal(c.detailRecord,null);assert.equal(focused,1);assert.match(ui.HistoryDetail.template,/@keydown\.esc\.stop\.prevent/);assert.match(ui.HistoryDetail.template,/@keydown\.tab="trap"/);assert.doesNotMatch(ui.HistoryTable.template,/<details/);
});
test('Lọc nhanh: chỉ đánh dấu sau khi kết quả hợp lệ, kiểm tra biên và giữ lựa chọn khi polling',async t=>{
  const c=instance(t);c.page='analytics';c.analyticsTab='history';c.filters.group='device';c.fetching=true;c.quickRange(1);const start=Date.parse(c.pendingFilters.from),end=Date.parse(c.pendingFilters.to);assert.equal(end-start,3600000);assert.equal(c.quickSelected,null);assert.equal(c.quickPending,1);
  let response=[{timestamp:new Date(start).toISOString(),group:'device',sequence:1},{timestamp:new Date(end).toISOString(),group:'device',sequence:2}];t.mock.method(global,'fetch',async()=>({ok:true,json:async()=>response}));await c.loadExtras(0);assert.equal(c.quickSelected,1);assert.equal(c.appliedFilters.from,c.filters.from);assert.equal(c.filteredHistory.length,2);await c.loadExtras(0);assert.equal(c.quickSelected,1);c.clearQuick();assert.equal(c.quickSelected,null);c.quickRange(24);assert.equal(Date.parse(c.pendingFilters.to)-Date.parse(c.pendingFilters.from),24*3600000);
});
test('Lọc nhanh: lỗi hoặc dữ liệu ngoài khoảng không xác nhận; phản hồi cũ không ghi đè',async t=>{
  const c=instance(t);c.page='analytics';c.analyticsTab='history';c.filters.group='device';c.fetching=true;c.quickRange(1);const prior={...c.appliedFilters};let resolve; t.mock.method(global,'fetch',()=>new Promise(r=>{resolve=r;}));const request=c.loadExtras(0);c.quickRange(24);resolve({ok:true,json:async()=>[{timestamp:new Date().toISOString()}]});await request;assert.deepEqual(c.appliedFilters,prior);assert.equal(c.quickSelected,null);assert.equal(c.quickPending,24);
  const next=c.loadExtras(0);resolve({ok:true,json:async()=>[{timestamp:'2000-01-01T00:00:00.000Z'}]});await next;assert.deepEqual(c.appliedFilters,prior);assert.equal(c.quickSelected,null);assert.match(c.historyError,/Không thể tải/);
});
test('Chỉ báo phản ánh kết nối thật và tôn trọng reduced-motion',t=>{
  const c=instance(t);assert.equal(c.appConnection,'unknown');c.fetching=true;assert.equal(c.appConnection,'syncing');c.fetching=false;c.snapshot={broker:true,device:{verified:false}};assert.equal(c.appConnection,'offline');c.connected=true;assert.equal(c.appConnection,'online');assert.equal(c.deviceConnection,'unknown');c.snapshot.broker=false;assert.equal(c.deviceConnection,'offline');c.snapshot.broker=true;c.snapshot.device.verified=true;c.syncing=false;assert.equal(c.deviceConnection,'online');
  const css=fs.readFileSync(path.resolve(__dirname,'../../dashboard/styles.css'),'utf8');assert.match(css,/prefers-reduced-motion[\s\S]*status-dot\.online/);assert.doesNotMatch(css,/\.device-timeline ol\{display:flex/);
});
test('Render hoạt động và chi tiết ở sáng/tối, không đặt chi tiết bên trong hàng bảng',async t=>{
  const c=instance(t);c.deviceHistory=[{sequence:1,timestamp:'2026-12-04T00:00:00Z',sessionId:'a',light:'ON',ac:'OFF'}];const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');
  for(const theme of ['light','dark']){c.theme=theme;c.analyticsTab='devices';const app=register(createSSRApp({provide:()=>({home:c}),template:'<analytics-page></analytics-page>'}));const html=await renderToString(app);assert.match(html,/Đèn · Bật/);assert.match(html,/Máy lạnh · Tắt/);assert.match(html,/Xem tất cả/);assert.doesNotMatch(html,/device-timeline/);}
  const row={group:'command',event:'command_confirmed',commandId:'123',timestamp:'2026-12-04T00:00:00Z'};const table=register(createSSRApp({provide:()=>({home:c}),data:()=>({rows:[row]}),template:'<history-table :records="rows" :busy="false" scope-key="x"></history-table>'}));const html=await renderToString(table);assert.match(html,/Chi tiết/);assert.doesNotMatch(html,/<details/);assert.doesNotMatch(html,/>123</);
});
