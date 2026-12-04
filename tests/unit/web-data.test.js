const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
let state,api,charts,room;
test.before(async()=>{
  const load=file=>import(pathToFileURL(path.resolve(__dirname,'../../dashboard/'+file)));
  state=(await load('state.js')).default;api=await load('api.js');charts=await load('components.js');room=await load('room.js');
});
function instance(t){
  const c=state.data();for(const [key,fn]of Object.entries(state.methods))c[key]=fn.bind(c);
  for(const [key,fn]of Object.entries(state.computed))Object.defineProperty(c,key,{get:()=>fn.call(c)});
  t.after(()=>state.unmounted.call(c));return c;
}
test('Web: bộ lọc datetime chuyển ISO chính xác và từ chối khoảng thời gian đảo ngược',()=>{
  const url=api.historyQuery({group:'sensor',from:'2026-12-04T08:00',to:'2026-12-04T09:00',limit:50});
  const params=new URLSearchParams(url.split('?')[1]);
  assert.equal(params.get('from'),new Date('2026-12-04T08:00').toISOString());assert.equal(params.get('to'),new Date('2026-12-04T09:00').toISOString());assert.equal(params.get('group'),'sensor');assert.equal(params.get('limit'),'50');
  assert.throws(()=>api.historyQuery({from:'2026-12-05',to:'2026-12-04'}));assert.throws(()=>api.historyQuery({from:'invalid'}));
});
test('Web: API lịch sử/thống kê được đọc tuần tự, không có request đồng thời',async t=>{
  const c=instance(t);c.page='analytics';c.analyticsTab='statistics';let active=0,max=0;const calls=[];
  t.mock.method(global,'fetch',async url=>{active++;max=Math.max(max,active);calls.push(url);await Promise.resolve();active--;return {ok:true,json:async()=>url.endsWith('statistics')?{commands:3}:[]};});
  await c.loadExtras(c.generation);
  assert.equal(max,1);assert.equal(calls.length,3);assert.equal(c.stats.commands,3);assert.equal(c.historyDue,false);assert.equal(c.historyLoading,false);
});
test('Web: đổi filter trong lúc đọc lịch sử không cho dữ liệu cũ ghi đè',{timeout:2000},async t=>{
  const c=instance(t);c.page='analytics';c.analyticsTab='history';c.appliedFilters.group='';let resolveHistory,signalReady;
  const atHistory=new Promise(resolve=>{signalReady=resolve;});
  t.mock.method(global,'fetch',async url=>{
    if(url.includes('history?limit=100'))return new Promise(resolve=>{resolveHistory=resolve;signalReady();});
    return {ok:true,json:async()=>url.endsWith('statistics')?{}:[]};
  });
  const loading=c.loadExtras(c.generation);
  await atHistory;
  assert.equal(typeof resolveHistory,'function');c.filterVersion++;c.appliedFilters.group='system';
  resolveHistory({ok:true,json:async()=>[{sequence:999,group:'sensor'}]});await loading;
  assert.deepEqual(c.filteredHistory,[]);assert.equal(c.historyDue,true);
});
test('Web: lỗi API phụ không đánh dấu backend snapshot là mất kết nối',async t=>{
  const c=instance(t);c.page='analytics';c.connected=true;t.mock.method(global,'fetch',async()=>({ok:false}));
  await c.loadExtras(c.generation);assert.equal(c.connected,true);assert.match(c.extrasError,/Chưa cập nhật/);assert.equal(c.stats,null);assert.equal(c.metrics[0].value,'—');
});
test('Web: apply filter không phát thêm vòng polling và invalid filter không thay đổi bộ lọc đã áp dụng',t=>{
  const c=instance(t);c.fetching=true;let syncs=0;c.sync=()=>{syncs++;};c.filters={group:'command',from:'',to:'',limit:50};c.applyFilters();
  assert.equal(syncs,0);assert.equal(c.pendingFilters.group,'command');assert.equal(c.appliedFilters.group,'important');assert.equal(c.historyDue,true);
  c.filters.from='invalid';c.applyFilters();assert.equal(c.appliedFilters.from,'');assert.match(c.historyError,/không hợp lệ/);
});
test('Web: chuỗi biểu đồ giữ số 0 và đơn vị riêng, bỏ dữ liệu sai và sắp xếp theo thời gian',()=>{
  const rows=[{timestamp:'2026-12-04T00:00:02Z',temperature:31,humidity:50},{timestamp:'invalid',temperature:3},{timestamp:'2026-12-04T00:00:01Z',temperature:0,humidity:0},{timestamp:'2026-12-04T00:00:03Z',temperature:null}];
  assert.deepEqual(charts.chartSeries(rows,'temperature').map(s=>s.value),[0,31]);assert.deepEqual(charts.chartSeries(rows,'humidity').map(s=>s.value),[0,50]);assert.deepEqual(charts.chartSeries([],'ldr'),[]);
});
test('Web: toàn bộ hình học phòng dùng chung phép chiếu tuyến tính, mọi góc tường/sàn trong viewport',()=>{
  const p=room.project;const origin=p(0,0),x=p(10,0),y=p(0,10),both=p(10,10);
  assert.ok(Math.abs((x[0]-origin[0])+(y[0]-origin[0])-(both[0]-origin[0]))<1e-9);
  for(const point of [[0,0],[340,0],[0,300],[340,300],[0,0,155],[340,0,155],[0,300,155]]){const [x,y]=p(...point);assert.ok(x>=0&&x<=640&&y>=0&&y<=440);}
  assert.match(room.Room.template,/@keydown.enter.prevent/);assert.match(room.Room.template,/@keydown.space.prevent/);
});
test('Web: mô hình và công tắc gọi cùng command; unknown/pending không được gửi',t=>{
  const c=instance(t);let called=[];c.command=(...args)=>called.push(args);c.connected=true;c.syncing=false;c.snapshot={broker:true,device:{verified:true},devices:{light:{quality:'verified',reported:'OFF'}}};
  c.toggleDevice('light');assert.deepEqual(called,[['light','ON']]);c.snapshot.devices.light.pending={command:'ON'};c.toggleDevice('light');assert.equal(called.length,1);c.snapshot.device.verified=false;c.toggleDevice('light');assert.equal(called.length,1);
});
test('Web: thông báo ACK/timeout chỉ lấy kết quả mới của SystemState, không suy ra từ HTTP',t=>{
  const c=instance(t);c.connected=true;c.syncing=false;const base={timestamp:'2026-12-04T00:00:00Z',broker:true,sensor:{},device:{verified:true},devices:{light:{quality:'verified',lastCommand:{commandId:'one',result:'pending'}},ac:{}}};
  c.accept(base);assert.equal(c.notice,'');c.accept({...base,timestamp:'2026-12-04T00:00:01Z',devices:{...base.devices,light:{quality:'verified',lastCommand:{commandId:'one',command:'ON',result:'confirmed'}}}});assert.match(c.notice,/Đã bật đèn thành công/);assert.equal(c.noticeTone,'success');
  c.notice='';c.accept(c.snapshot);assert.equal(c.notice,'');
});
test('Web: timestamp cũ không ghi đè snapshot mới trên các trang',t=>{
  const c=instance(t);const s={timestamp:'2026-12-04T00:00:01Z',sensor:{},device:{},devices:{}};c.accept(s);c.page='control';c.accept({...s,timestamp:'2026-12-04T00:00:00Z'});assert.equal(c.snapshot,s);
});
test('Web: đổi trang giữ nguyên shared state và không thêm timer/listener; unmount gỡ sạch',t=>{
  const c=instance(t),previousWindow=global.window,handlers={};let syncs=0;
  global.window={location:{hash:'#control'},scrollTo:()=>{},addEventListener:(key,fn)=>{handlers[key]=fn;},removeEventListener:(key,fn)=>{assert.equal(handlers[key],fn);delete handlers[key];}};
  try {
    const snapshot={mode:'MANUAL'};c.snapshot=snapshot;c.sync=()=>{syncs++;};state.mounted.call(c);assert.equal(c.page,'control');assert.equal(syncs,1);
    global.window.location.hash='#analytics';handlers.hashchange();assert.equal(c.page,'analytics');assert.equal(c.snapshot,snapshot);assert.equal(syncs,1);
    c.menuOpen=true;handlers.keydown({key:'Escape'});assert.equal(c.menuOpen,false);
    state.unmounted.call(c);assert.deepEqual(handlers,{});c.onNavigate=null;c.onEscape=null;
  } finally {global.window=previousWindow;}
});
