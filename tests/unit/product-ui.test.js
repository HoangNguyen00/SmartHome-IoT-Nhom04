const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const local=createRequire(path.resolve(__dirname,'../../node-red/package.json'));
const parse5=local('parse5');
let state,register,ui;
test.before(async()=>{const load=file=>import(pathToFileURL(path.resolve(__dirname,'../../dashboard/'+file)));state=(await load('state.js')).default;register=(await load('register.js')).register;ui=await load('components.js');});
function descendants(node,predicate){const rows=[];function walk(n){if(predicate(n))rows.push(n);for(const c of n.childNodes||[])walk(c);}walk(node);return rows;}
function attr(n,name){return n.attrs?.find(a=>a.name===name)?.value;}
function text(n){return n.nodeName==='#text'?n.value:(n.childNodes||[]).map(text).join('');}
function instance(t){const c=state.data();for(const[k,fn]of Object.entries(state.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(state.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});t.after(()=>state.unmounted.call(c));return c;}
function snapshot(){return {timestamp:'2026-12-04T12:00:00Z',broker:true,mode:'AUTO',device:{verified:true,statusAt:'2026-12-04T12:00:00Z'},sensor:{quality:'verified',value:{temperature:31,humidity:40,ldr:2001,pir:'HIGH'}},devices:{light:{quality:'verified',reported:'OFF',pending:null,lastCommand:{commandId:'old',result:'confirmed',command:'OFF'}},ac:{quality:'verified',reported:'ON',pending:null}},alerts:[]};}
test('DOM: tái hiện nguyên nhân mất chữ do custom element tự đóng, index hiện tại không còn lỗi',()=>{
  const broken=parse5.parseFragment('<button><app-icon/><span>Nhãn bị nuốt</span></button>');
  assert.equal(descendants(broken,n=>n.tagName==='app-icon')[0].childNodes[0].tagName,'span');
  const html=fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8');
  assert.doesNotMatch(html,/<(?:app-icon|component)\b[^>]*\/>/);
  const fixed=parse5.parse(html);for(const icon of descendants(fixed,n=>n.tagName==='app-icon'))assert.equal(icon.childNodes.length,0);
});
test('DOM: qua HTML parser rồi Vue render, mọi trang/theme giữ nhãn menu, theme và nội dung thông báo',async()=>{
  const html=parse5.parse(fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8'));
  const root=descendants(html,n=>attr(n,'id')==='app')[0];const template=parse5.serialize(root);
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');
  for(const theme of ['light','dark'])for(const page of ['overview','control','analytics','system']){
    const app=register(createSSRApp({...state,template,data:()=>({...state.data(),page,theme,snapshot:snapshot(),connected:false,notice:'Thông báo kiểm thử có chữ',noticeTone:'warning'})}));
    const rendered=parse5.parseFragment(await renderToString(app));
    const sidebar=descendants(rendered,n=>n.tagName==='aside')[0];const labels=descendants(sidebar,n=>n.tagName==='nav')[0];assert.match(text(labels),/Tổng quan.*Điều khiển.*Thống kê.*Hệ thống/);
    const themeButton=descendants(sidebar,n=>(attr(n,'class')||'').includes('theme-button'))[0];assert.match(text(themeButton),theme==='dark'?/Giao diện sáng/:/Giao diện tối/);
    const notice=descendants(rendered,n=>(attr(n,'class')||'').includes('command-notice'))[0];assert.match(text(notice),/Thông báo kiểm thử có chữ/);
    assert.equal(descendants(rendered,n=>(attr(n,'class')||'').includes('connection-banner')).length,0);const health=descendants(rendered,n=>(attr(n,'class')||'').includes('header-health'))[0];assert.match(text(health),/Mất kết nối/);
  }
});
test('UI: công tắc unknown không giả OFF; main card không trộn ACK cũ với trạng thái hiện tại',async()=>{
  const c=state.data();for(const[k,fn]of Object.entries(state.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(state.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});
  c.snapshot=snapshot();c.snapshot.device.verified=false;c.connected=true;c.syncing=false;
  assert.equal(c.currentState('light'),'unknown');assert.equal(c.active('light'),false);assert.match(c.deviceMessage('light'),/Lần cuối: tắt/);
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');
  const rendered=parse5.parseFragment(await renderToString(register(createSSRApp({provide:()=>({home:c}),template:'<device-card device-key="light" compact></device-card>'}))));
  const toggle=descendants(rendered,n=>(attr(n,'class')||'').split(' ').includes('toggle'))[0];assert.equal(attr(toggle,'data-state'),'unknown');assert.equal(attr(toggle,'role'),'button');assert.equal(attr(toggle,'aria-checked'),undefined);assert.doesNotMatch(text(toggle),/\?/);assert.equal(descendants(toggle,n=>(attr(n,'class')||'').includes('unknown-mark')).length,1);assert.notEqual(attr(toggle,'disabled'),undefined);assert.doesNotMatch(text(rendered),/Đã xác nhận/);
});
test('UI: success chỉ từ ACK hợp lệ, không lặp theo polling hoặc khi snapshot chưa xác minh',t=>{
  const c=instance(t);c.connected=true;c.syncing=false;c.accept(snapshot());
  c.accept({...snapshot(),timestamp:'2026-12-04T12:00:01Z',devices:{...snapshot().devices,light:{quality:'verified',reported:'ON',lastCommand:{commandId:'new',command:'ON',result:'confirmed'}}}});assert.match(c.notice,/Đã bật đèn thành công/);
  c.notice='';c.accept(c.snapshot);assert.equal(c.notice,'');
  c.accept({...c.snapshot,timestamp:'2026-12-04T12:00:02Z',device:{verified:false},devices:{...c.snapshot.devices,light:{quality:'last_known',reported:'ON',lastCommand:{commandId:'later',command:'ON',result:'confirmed'}}}});assert.equal(c.noticeTone,'warning');assert.doesNotMatch(c.notice,/thành công/);
});
test('UI: charts tách khoảng mất dữ liệu, đổi phiên và sự kiện mất kết nối',()=>{
  const rows=[0,3000,20000,23000].map((ms,i)=>({timestamp:new Date(ms).toISOString(),temperature:30,sessionId:i===3?'two':'one'}));
  assert.deepEqual(ui.chartSegments(rows,'temperature').map(s=>s.length),[3,1]);
  assert.deepEqual(ui.chartSegments(rows.slice(0,2),'temperature',[{event:'mqtt_disconnected',timestamp:new Date(1000).toISOString()}]).map(s=>s.length),[1,1]);
});
test('UI: phân trang 10 dòng giữ trang cũ khi cập nhật, đổi bộ lọc mới reset',()=>{
  const c={...ui.HistoryTable.data.call({}),records:Array.from({length:40},(_,i)=>({sequence:i,timestamp:new Date(i*1000).toISOString()}))};
  for(const[k,fn]of Object.entries(ui.HistoryTable.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(ui.HistoryTable.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});
  assert.equal(c.rows.length,10);c.turn(1);const before=c.rows.map(r=>r.sequence);c.records=[{sequence:41,timestamp:new Date(41000).toISOString()},...c.records];ui.HistoryTable.watch.records.call(c);
  assert.equal(c.page,2);assert.deepEqual(c.rows.map(r=>r.sequence),before);assert.equal(c.hasUpdates,true);ui.HistoryTable.watch.scopeKey.call(c);assert.equal(c.page,1);assert.equal(c.frozen,null);assert.equal(c.rows[0].sequence,41);
});
test('UI: timeline gộp báo cáo không đổi nhưng giữ khoảng gián đoạn/phiên mới',t=>{
  const c=instance(t);c.deviceHistory=[0,10000,20000,30000,40000,100000].map((ms,i)=>({sequence:i,timestamp:new Date(ms).toISOString(),sessionId:'one',light:'ON'}));
  c.systemHistory=[{event:'mqtt_disconnected',timestamp:new Date(50000).toISOString()}];const rows=c.timeline('light');assert.equal(rows.length,3);assert.equal(rows[1].state,'unknown');
});
test('UI: tokens light/dark có tương phản văn bản tối thiểu 4.5:1',()=>{
  const css=fs.readFileSync(path.resolve(__dirname,'../../dashboard/styles.css'),'utf8');
  const blocks=[css.match(/\.app-shell\{([^}]+)\}/)[1],css.match(/\.app-shell\[data-theme=dark\]\{([^}]+)\}/)[1]];
  const luminance=hex=>{if(hex.length===4)hex='#'+hex.slice(1).split('').map(c=>c+c).join('');const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
  for(const block of blocks){const tokens=Object.fromEntries([...block.matchAll(/--([\w-]+):(#[\da-f]{3,6})(?=;|$)/g)].map(m=>[m[1],m[2]]));for(const [fg,bg]of [['text','surface'],['muted','surface'],['brand','brand-soft'],['blue','blue-soft'],['orange','orange-soft'],['amber','amber-soft'],['purple','purple-soft'],['success','success-soft'],['danger','danger-soft']]){const a=luminance(tokens[fg]),b=luminance(tokens[bg]);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,`${fg}/${bg}`);}}
});
test('UI: stylesheet hợp lệ, không ẩn chữ sidebar/theme/thông báo bằng display none',()=>{
  const css=fs.readFileSync(path.resolve(__dirname,'../../dashboard/styles.css'),'utf8');
  const result=local('@vue/compiler-sfc').compileStyle({source:css,filename:'styles.css',id:'product-ui'});assert.deepEqual(result.errors,[]);
  result.rawResult.root.walkRules(rule=>{if(/(?:sidebar[^,{}]*span|theme-button[^,{}]*span|command-notice[^,{}]*span)/.test(rule.selector))rule.walkDecls('display',decl=>assert.notEqual(decl.value,'none'));});
});
