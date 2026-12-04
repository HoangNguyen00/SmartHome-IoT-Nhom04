const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const fs=require('node:fs');
const local=createRequire(path.resolve(__dirname,'../../node-red/package.json'));
let parse,query,component,register,state;
test.before(async()=>{const load=f=>import(pathToFileURL(path.resolve(__dirname,'../../dashboard/'+f)));({parseIntent:parse,answerQuery:query}=await load('assistant-intents.js'));component=(await load('assistant.js')).Assistant;register=(await load('register.js')).register;state=(await load('state.js')).default;});
function instance(t,home={}){const c={...component.data(),home,$refs:{},$nextTick:fn=>fn()};for(const[k,fn]of Object.entries(component.methods))c[k]=fn.bind(c);for(const[k,fn]of Object.entries(component.computed))Object.defineProperty(c,k,{get:()=>fn.call(c)});t.after(()=>{clearTimeout(c.holdTimer);clearTimeout(c.limitTimer);clearTimeout(c.collapseTimer);clearTimeout(c.waitTimer);});return c;}
test('Phân tích tiếng Việt/AUTO/MANUAL theo toàn câu, không nhầm phủ định hoặc nhiều ý',()=>{
  const cases=[['Bật đèn!',{type:'device',device:'light',command:'ON'}],['mở đèn',{type:'device',device:'light',command:'ON'}],['Tắt điều hòa',{type:'device',device:'ac',command:'OFF'}],['bật máy lạnh',{type:'device',device:'ac',command:'ON'}],['Chuyển sang chế độ AUTO',{type:'mode',mode:'AUTO'}],['chế độ MANUAL',{type:'mode',mode:'MANUAL'}],['Đèn đang bật hay tắt?',{type:'deviceQuery',device:'light'}],['Máy lạnh đang bật hay tắt?',{type:'deviceQuery',device:'ac'}],['Nhiệt độ hiện tại',{type:'sensor',key:'temperature'}],['Độ ẩm hiện tại',{type:'sensor',key:'humidity'}],['Ánh sáng hiện tại',{type:'sensor',key:'ldr'}],['Có phát hiện chuyển động không?',{type:'sensor',key:'pir'}],['Kiểm tra kết nối',{type:'connection'}],['Đang ở chế độ nào?',{type:'modeQuery'}]];
  for(const [text,expected]of cases)assert.deepEqual(parse(text),expected,text);
  for(const text of ['không bật đèn','đừng tắt máy lạnh','bật đèn và tắt máy lạnh','bật và tắt đèn','có nên bật đèn không','đèn có tắt không','bật quạt',''])assert.equal(parse(text).type,'unknown',text);
});
test('Truy vấn phân biệt verified, last_known, unknown',()=>{
  const home={ready:true,connected:true,snapshot:{mode:'AUTO',sensor:{quality:'verified',value:{temperature:0,pir:'LOW'}}},device:()=>({reported:'ON'}),verified:()=>true};assert.match(query({type:'sensor',key:'temperature'},home),/Hiện tại: nhiệt độ 0/);assert.match(query({type:'deviceQuery',device:'light'},home),/hiện đang bật/);home.connected=false;home.verified=()=>false;assert.match(query({type:'sensor',key:'pir'},home),/Lần cập nhật cuối/);assert.match(query({type:'deviceQuery',device:'ac'},home),/chưa xác minh/);assert.match(query({type:'sensor',key:'humidity'},home),/Chưa có dữ liệu/);
});
test('Điều khiển dùng shared state, HTTP 202 không thành công giả, offline không gửi',async t=>{
  let sends=0;const home={ready:true,blocked:()=>false,command:async()=>{sends++;return {accepted:true};},device:()=>({}),visualTargets:{},snapshot:{mode:'AUTO'},locks:{},now:0};const c=instance(t,home);await c.execute('bật đèn');assert.equal(sends,1);assert.match(c.messages.at(-1).text,/Đã gửi yêu cầu/);assert.doesNotMatch(c.messages.at(-1).text,/thành công/);home.blocked=()=>true;await c.execute('tắt đèn');assert.equal(sends,1);assert.match(c.messages.at(-1).text,/chưa sẵn sàng/);
});
test('Chuyển mode đi qua shared state; chỉ mô tả cập nhật khi snapshot khớp',async t=>{
  let calls=0;const home={ready:true,sending:false,locks:{},now:0,snapshot:{mode:'AUTO'},mode:async()=>{calls++;return {accepted:true};}};const c=instance(t,home);await c.execute('chế độ manual');assert.equal(calls,1);assert.equal(c.waitingMode,'MANUAL');assert.match(c.messages.at(-1).text,/Đang chờ/);component.watch['home.snapshot'].call(c,{mode:'MANUAL'});assert.equal(c.waitingMode,null);assert.match(c.messages.at(-1).text,/đã được cập nhật/);
});
test('Một lần nhấn và nhấn giữ tách biệt, mất capture sau thả không hủy phiên',t=>{
  t.mock.timers.enable({apis:['setTimeout']});const c=instance(t);let starts=0,stops=0,cancels=0;c.startVoice=()=>starts++;c.stopVoice=()=>stops++;c.cancelVoice=()=>cancels++;const ev={button:0,pointerId:3,currentTarget:{setPointerCapture(){}}};c.down(ev);t.mock.timers.tick(449);c.up(ev);assert.equal(c.open,true);assert.equal(starts,0);c.down(ev);t.mock.timers.tick(450);c.up(ev);c.pointerCancel({type:'lostpointercapture'});assert.equal(starts,1);assert.equal(stops,1);assert.equal(cancels,0);assert.equal(c.open,true);
});
test('Chỉ xử lý transcript cuối một lần; hủy không xử lý và thả sớm dừng khi onstart',t=>{
  const previous=global.window;const instances=[];class Recognition{constructor(){instances.push(this);}start(){}stop(){this.stopped=true;}abort(){this.aborted=true;}}
  global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=previous;});const c=instance(t);const calls=[];c.execute=text=>calls.push(text);c.startVoice('hold');const r=instances[0];assert.equal(r.lang,'vi-VN');c.stopVoice();r.onstart();assert.equal(r.stopped,true);r.onresult({results:[Object.assign([{transcript:'bật đèn'}],{isFinal:false})]});assert.deepEqual(calls,[]);r.onresult({results:[Object.assign([{transcript:'bật đèn'}],{isFinal:true})]});r.onend();r.onend();assert.deepEqual(calls,['bật đèn']);c.startVoice('hold');const r2=instances[1];c.cancelVoice();assert.equal(r2.aborted,true);r2.onend();assert.equal(calls.length,1);
});
test('Lỗi microphone hiển thị hướng dẫn, timeout và hủy không gửi lệnh',t=>{
  t.mock.timers.enable({apis:['setTimeout']});const prev=global.window,instances=[];class Recognition{constructor(){instances.push(this);}start(){}abort(){this.aborted=true;}}global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=prev;});const c=instance(t);let calls=0;c.execute=()=>calls++;c.startVoice();instances[0].onerror({error:'not-allowed'});instances[0].onend();assert.match(c.messages.at(-1).text,/Microphone bị chặn/);c.startVoice();t.mock.timers.tick(30000);assert.equal(instances[1].aborted,true);instances[1].onend();assert.equal(calls,0);
});
test('Push-to-talk không xử lý nếu nhận diện kết thúc trước khi thả nút',t=>{
  const previous=global.window,instances=[];class Recognition{constructor(){instances.push(this);}start(){}abort(){}}global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=previous;});const c=instance(t),calls=[];c.execute=text=>calls.push(text);c.held=true;c.pointerId=7;c.startVoice('hold');const r=instances[0];r.onresult({results:[Object.assign([{transcript:'bật đèn'}],{isFinal:true})]});r.onend();assert.deepEqual(calls,[]);c.up({pointerId:7});assert.deepEqual(calls,['bật đèn']);
});
test('Microphone chat điền transcript tạm và cuối vào bản nháp, chỉ gửi sau thao tác người dùng',t=>{
  const previous=global.window,instances=[];class Recognition{constructor(){instances.push(this);}start(){}stop(){}abort(){this.aborted=true;}}global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=previous;});const c=instance(t),calls=[];c.execute=text=>calls.push(text);c.draft='Làm ơn';c.startVoice('chat');const r=instances[0];r.onresult({results:[Object.assign([{transcript:'bật đ'}],{isFinal:false})]});assert.equal(c.draft,'Làm ơn bật đ');c.send();assert.deepEqual(calls,[]);r.onresult({results:[Object.assign([{transcript:'bật đèn'}],{isFinal:true})]});r.onend();r.onend();assert.deepEqual(calls,[]);assert.equal(c.draft,'Làm ơn bật đèn');c.draft='bật đèn';c.send();assert.deepEqual(calls,['bật đèn']);assert.equal(c.draft,'');
});
test('Hủy microphone chat giữ chữ đã nhập; transcript tạm không được gửi hoặc giữ lại',t=>{
  const previous=global.window,instances=[];class Recognition{constructor(){instances.push(this);}start(){}abort(){this.aborted=true;}}global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=previous;});const c=instance(t),calls=[];c.execute=text=>calls.push(text);c.draft='bản nháp';c.startVoice('chat');const r=instances[0];r.onresult({results:[Object.assign([{transcript:'bật'}],{isFinal:false})]});c.cancelVoice();r.onend();assert.equal(c.draft,'bản nháp');assert.equal(r.aborted,true);assert.deepEqual(calls,[]);
});
test('Phiên microphone chat và giữ để nói không dừng hay khởi tạo phiên của nhau',t=>{
  const previous=global.window,instances=[];class Recognition{constructor(){instances.push(this);}start(){}abort(){}stop(){this.stopped=true;}}global.window={SpeechRecognition:Recognition,speechSynthesis:{cancel(){}}};t.after(()=>{global.window=previous;});const c=instance(t);c.startVoice('chat');const r=instances[0];c.down({button:0,pointerId:4,currentTarget:{setPointerCapture(){}}});c.up({pointerId:4});assert.equal(instances.length,1);assert.equal(r.stopped,undefined);c.cancelVoice();c.startVoice('hold');c.toggleMicrophone();assert.equal(instances.length,2);assert.equal(instances[1].stopped,undefined);c.cancelVoice();
});
test('Tin mới không tự cuộn khỏi vị trí đang đọc, vẫn theo khi ở gần cuối',t=>{
  const c=instance(t);const log={scrollHeight:1000,scrollTop:100,clientHeight:200};c.$refs.messages=log;c.add('assistant','Tin mới');assert.equal(log.scrollTop,100);log.scrollTop=790;c.add('assistant','Tin tiếp');assert.equal(log.scrollTop,1000);
});
test('Polling khi đang nghe không thay thế trạng thái microphone',t=>{
  const home={ready:true,device:()=>({}),sending:false,visualTargets:{}};const c=instance(t,home);c.waitingDevice='light';c.waitingMode='AUTO';c.recognition={};c.phase='listening';component.watch['home.snapshot'].call(c,{mode:'AUTO'});assert.equal(c.phase,'listening');assert.equal(c.waitingDevice,null);assert.equal(c.waitingMode,null);
});
test('Giao diện chat mở có vùng tin nhắn và điều khiển SVG được biên dịch ở hai theme',async()=>{
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');for(const theme of ['light','dark']){const app=register(createSSRApp({provide:()=>({home:{}}),components:{Assistant:{...component,data(){return {...component.data(),open:true,messages:[{role:'user',text:'a'.repeat(800)}]};}}},template:`<div data-theme="${theme}"><Assistant /></div>`}));const html=await renderToString(app);assert.match(html,/assistant-messages/);assert.match(html,/aria-label="Gửi câu lệnh"/);assert.match(html,/Nhập bằng giọng nói/);assert.match(html,/a{800}/);assert.doesNotMatch(html,/>Mic<|>Gửi<\/button>/);}
});
test('Đọc phản hồi chỉ khi có giọng tiếng Việt, không đọc chồng hoặc trong lúc nghe',t=>{
  const previous=global.window,previousUtterance=global.SpeechSynthesisUtterance,calls=[];global.window={speechSynthesis:{getVoices:()=>[{lang:'en-US'},{lang:'vi-VN'}],cancel:()=>calls.push('cancel'),speak:u=>calls.push(u.lang)}};global.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};t.after(()=>{global.window=previous;global.SpeechSynthesisUtterance=previousUtterance;});const c=instance(t);c.refreshVoices();c.speechEnabled=true;c.reply('Xin chào');assert.deepEqual(calls,['cancel','vi-VN']);c.recognition={};c.reply('Đang nghe');assert.equal(calls.length,2);c.recognition=null;window.speechSynthesis.getVoices=()=>[{lang:'en-US'}];c.refreshVoices();assert.equal(c.speechEnabled,false);
});
test('Assistant có mặt trong shell cả bốn trang, cả hai theme và không mất khi đổi trang',async()=>{
  const {createSSRApp}=local('vue'),{renderToString}=local('@vue/server-renderer');const html=fs.readFileSync(path.resolve(__dirname,'../../dashboard/index.html'),'utf8'),template=html.match(/<div id="app">([\s\S]*)<\/div>\s*<script type="module"/)[1];assert.match(template,/<smart-assistant><\/smart-assistant>/);for(const theme of ['light','dark'])for(const page of ['overview','control','analytics','system']){const out=await renderToString(register(createSSRApp({...state,template,data:()=>({...state.data(),page,theme})})));assert.match(out,/Trợ lý Smart Home/);assert.match(out,/assistant-launcher/);}
});
