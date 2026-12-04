const test=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const {createRequire}=require('node:module');
const local=createRequire(path.resolve(__dirname,'../../node-red/package.json'));
let state,ui,register;
test.before(async()=>{const load=f=>import(pathToFileURL(path.resolve(__dirname,'../../dashboard/'+f)));state=(await load('state.js')).default;ui=await load('components.js');register=(await load('register.js')).register;});
function instance(t){const c=state.data();for(const[k,fn]of Object.entries(state.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(state.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});t.after(()=>state.unmounted.call(c));return c;}
test('Polish: toast thành công 3.5s, polling không gia hạn; lỗi 8s',t=>{
  t.mock.timers.enable({apis:['setTimeout']});const c=instance(t);c.notify('Đã bật đèn','success');t.mock.timers.tick(3000);c.notify('Đã bật đèn','success');t.mock.timers.tick(499);assert.equal(c.notice,'Đã bật đèn');t.mock.timers.tick(1);assert.equal(c.notice,'');c.notify('Thiết bị chưa phản hồi','error');t.mock.timers.tick(7999);assert.notEqual(c.notice,'');t.mock.timers.tick(1);assert.equal(c.notice,'');
});
test('Polish: kết nối lần đầu/phục hồi chỉ một lần, cảnh báo backend không bị xóa',t=>{
  t.mock.timers.enable({apis:['setTimeout']});const c=instance(t);c.snapshot={alerts:[{code:'telemetry_lost'}]};c.connectionNotice(true);assert.equal(c.noticeTone,'success');t.mock.timers.tick(3500);c.connectionNotice(true);assert.equal(c.notice,'');c.connectionNotice(false);assert.equal(c.noticeTone,'warning');t.mock.timers.tick(6000);c.connectionNotice(false);assert.equal(c.notice,'');assert.equal(c.alerts.length,1);c.connectionNotice(true);assert.match(c.notice,/kết nối lại/);
});
test('Polish: chỉ tải dữ liệu cần cho trang/tab, một request tại một thời điểm',async t=>{
  const c=instance(t);let calls=[];t.mock.method(global,'fetch',async url=>{calls.push(url);return {ok:true,json:async()=>url.endsWith('statistics')?{}:[]};});
  c.page='control';await c.loadExtras(0);assert.equal(calls.length,0);
  c.page='analytics';c.analyticsTab='statistics';await c.loadExtras(0);assert.equal(calls.length,3);assert.ok(calls.some(s=>s.includes('group=sensor')));assert.ok(!calls.some(s=>s.includes('group=device')));
  calls=[];c.analyticsTab='devices';await c.loadExtras(0);assert.equal(calls.length,3);assert.ok(!calls.some(s=>s.includes('group=sensor')));
  calls=[];c.analyticsTab='history';await c.loadExtras(0);assert.equal(calls.length,3);assert.ok(calls.every(s=>!s.includes('group=sensor')&&!s.endsWith('statistics')));
});
test('Polish: chart không ngắt chỉ vì Wokwi chạy chậm; ngắt tại dữ liệu sai/đổi phiên/watchdog',()=>{
  const rows=[0,12000,24000].map(ms=>({timestamp:new Date(ms).toISOString(),temperature:31,sessionId:'s'}));assert.deepEqual(ui.chartSegments(rows,'temperature').map(g=>g.length),[3]);
  const bad={timestamp:new Date(18000).toISOString(),temperature:null};assert.deepEqual(ui.chartSegments([...rows,bad],'temperature').map(g=>g.length),[2,1]);
  assert.deepEqual(ui.chartSegments(rows,'temperature',[{event:'alert_activated',code:'telemetry_lost',timestamp:new Date(18000).toISOString()}]).map(g=>g.length),[2,1]);
});
test('Polish: vùng plot chọn mẫu gần nhất, không cần trỏ trúng dot',()=>{
  const points=[{x:44,value:26},{x:200,value:30},{x:356,value:31}];assert.equal(ui.nearestPoint(points,190).value,30);assert.equal(ui.nearestPoint(points,-5).value,26);assert.equal(ui.nearestPoint([],100),null);const c={points};ui.TrendChart.methods.inspect.call(c,{clientX:190,currentTarget:{ownerSVGElement:{getBoundingClientRect:()=>({left:0,width:380})}}});assert.equal(c.selected.value,30);assert.match(ui.TrendChart.template,/@pointerdown="inspect"/);assert.match(ui.TrendChart.template,/chart-crosshair/);
});
test('Polish: tooltip theo lại tọa độ khi có mẫu mới, bỏ lựa chọn đã ra khỏi lịch sử',()=>{
  const c={selected:{time:10,x:356},points:[{time:10,x:200},{time:20,x:356}]};ui.TrendChart.watch.records.call(c);assert.equal(c.selected.x,200);c.points=[{time:20,x:356}];ui.TrendChart.watch.records.call(c);assert.equal(c.selected,null);
});
test('Polish: chuyển tab khi request cũ đang chạy không nạp tiếp nhóm bị ẩn',async t=>{
  const c=instance(t);c.page='analytics';let resolve,calls=0; t.mock.method(global,'fetch',async()=>{calls++;return new Promise(r=>{resolve=r;});});
  const loading=c.loadExtras(0);c.selectTab('history');resolve({ok:true,json:async()=>({commands:1})});await loading;assert.equal(c.stats,null);assert.equal(c.extrasAt,0);assert.equal(calls,1);assert.equal(c.historyLoading,false);
});
test('Polish: lịch sử giữ trang/snapshot khi đổi tab, filter mới không dùng trang cũ',()=>{
  const home={};const c={home,scopeKey:2,page:3,pageSize:10,frozen:[{sequence:1}],hasUpdates:true};ui.HistoryTable.beforeUnmount.call(c);assert.equal(ui.HistoryTable.data.call({home,scopeKey:2}).page,3);assert.equal(ui.HistoryTable.data.call({home,scopeKey:3}).page,1);
});
test('Polish: mỗi tab chỉ render nội dung riêng trên cả hai theme',async()=>{
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');const html=fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8');const template=html.match(/<div id="app">([\s\S]*)<\/div>\s*<script type="module"/)[1];
  for(const theme of ['light','dark'])for(const tab of ['statistics','devices','history']){const app=register(createSSRApp({...state,template,data:()=>({...state.data(),page:'analytics',analyticsTab:tab,theme})}));const rendered=await renderToString(app);assert.match(rendered,new RegExp('id="panel-'+tab+'"'));for(const other of ['statistics','devices','history'].filter(x=>x!==tab))assert.doesNotMatch(rendered,new RegExp('id="panel-'+other+'"'));}
});
test('Polish: System chỉ năm sự kiện; mô hình giữ node animation ổn định và reduced motion',async()=>{
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');const c=state.data();for(const[k,fn]of Object.entries(state.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(state.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});c.systemHistory=Array.from({length:20},(_,i)=>({sequence:i,event:'mqtt_connected',timestamp:new Date(i*1000).toISOString()}));
  const rendered=await renderToString(register(createSSRApp({provide:()=>({home:c}),template:'<system-page></system-page>'})));assert.equal((rendered.match(/<li>/g)||[]).length,5);assert.doesNotMatch(rendered,/<table/);assert.match(rendered,/Xem tất cả/);
  const css=fs.readFileSync(path.resolve(__dirname,'../../dashboard/styles.css'),'utf8');assert.match(css,/prefers-reduced-motion/);assert.match(css,/\.command-notice\{position:fixed/);
});
