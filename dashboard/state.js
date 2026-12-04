import {getJson,postJson,historyQuery} from './api.js';
export default {
  provide() { return {home:this}; },
  data() {
    return { snapshot: null, connected: false, syncing: true, notice: '', noticeTone:'info', theme: 'light', now: Date.now(), locks: {}, visualTargets:{}, generation: 0, sending:false, sendingDevice:null, sendingCommand:null, fetching:false, stopped:false,
      historyPage:null,detailRecord:null,detailReturnFocus:null,activityDevice:'all',quickSelected:null,quickPending:null,pendingFilters:null,page:'overview',analyticsTab:'statistics',lastLive:undefined,menuOpen:false,stats:null,sensorHistory:[],deviceHistory:[],systemHistory:[],filteredHistory:[],extrasAt:0,extrasError:'',historyError:'',historyLoading:false,filters:{group:'important',from:'',to:'',limit:100},appliedFilters:{group:'important',from:'',to:'',limit:100},filterVersion:0,historyDue:true };
  },
  computed: {
    ready() { return this.connected && !this.syncing && this.snapshot?.broker === true && this.snapshot?.device?.verified === true; },
    sensors() { return this.snapshot?.sensor?.value || {}; },
    quality() { return !this.connected || this.syncing ? `Chưa kết nối · ${this.snapshot?.sensor?.value ? 'Lần cập nhật cuối' : 'Chưa có dữ liệu'}` : ({verified:'Dữ liệu hiện tại',last_known:'Lần cập nhật cuối · Chưa có dữ liệu mới',unknown:'Chưa có dữ liệu'}[this.snapshot?.sensor?.quality] || 'Chưa có dữ liệu'); },
    alerts() { return this.snapshot?.alerts || []; }
    ,pageTitle(){return {overview:'Tổng quan',control:'Điều khiển',analytics:'Thống kê & lịch sử',system:'Hệ thống'}[this.page];},
    sensorCards(){return [{key:'temperature',icon:'temperature',label:'Nhiệt độ',value:this.value(this.sensors.temperature),unit:'°C',caption:'Trong phòng'},{key:'humidity',icon:'humidity',label:'Độ ẩm',value:this.value(this.sensors.humidity),unit:'%',caption:'Độ ẩm không khí'},{key:'ldr',icon:'sun',label:'Ánh sáng',value:this.value(this.sensors.ldr),unit:'ADC',caption:'Mức đo từ cảm biến'},{key:'pir',icon:'motion',label:'Chuyển động',value:this.sensors.pir==='HIGH'?'Phát hiện':this.sensors.pir==='LOW'?'Không phát hiện':'—',unit:'',caption:'Trong lần đo gần nhất'}];},
    metrics(){return [{label:'Số lần điều khiển',icon:'devices',tone:'brand',value:this.value(this.stats?.commands),caption:'Trong phiên hoạt động này'},{label:'Đã thực hiện',icon:'check',tone:'success',value:this.value(this.stats?.confirmed),caption:'Thiết bị phản hồi đúng hạn'},{label:'Tỷ lệ thành công',icon:'chart',tone:'brand',value:this.stats?.confirmationRate == null?'—':(this.stats.confirmationRate*100).toFixed(1)+'%',caption:'Xác nhận đúng hạn / tổng yêu cầu'},{label:'Thời gian phản hồi',icon:'system',tone:'blue',value:this.stats?.latencyMs?.average==null?'—':Math.round(this.stats.latencyMs.average)+' ms',caption:'Trung bình các lần xác nhận, gồm phản hồi muộn'},{label:'Thời gian bật đèn',icon:'light',tone:'amber',value:this.duration(this.stats?.devices?.light?.onMs),caption:'Chỉ tính lúc kết nối được xác minh'},{label:'Thời gian bật máy lạnh',icon:'ac',tone:'blue',value:this.duration(this.stats?.devices?.ac?.onMs),caption:'Chỉ tính lúc kết nối được xác minh'}];},
    outcomes(){return [['confirmed','Đã xác nhận','success'],['timeout','Không phản hồi đúng hạn','warning'],['rejected','Bị từ chối','danger'],['superseded','Được thay thế','neutral'],['lateAck','Phản hồi muộn','info']].map(([key,label,tone])=>({label,tone,count:this.stats?.[key] || 0,percent:Math.min(100,(this.stats?.[key] || 0)/(this.stats?.commands || 1)*100)}));},
    recentEvents(){return [...this.systemHistory,...this.deviceHistory].sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp)||b.sequence-a.sequence).slice(0,3);},
    activityEvents(){return ['light','ac'].flatMap(key=>this.activityDevice==='all'||this.activityDevice===key?this.timeline(key).map(row=>({...row,deviceKey:key})):[]).sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp)).slice(0,6);},
    appConnection(){return this.connected?'online':this.fetching?'syncing':this.snapshot?'offline':'unknown';},
    deviceConnection(){return this.ready?'online':!this.connected?(this.fetching?'syncing':this.snapshot?'offline':'unknown'):this.snapshot?.broker===false?'offline':'unknown';},
    connectionCards(){return [{label:'Ứng dụng',state:this.appConnection,icon:'connection',value:this.connected?'Đã kết nối':this.fetching?'Đang đồng bộ…':'Chưa kết nối',tone:this.connected?'success':'neutral',description:this.connected?'Thông tin đang được đồng bộ.':'Tự kết nối lại khi hệ thống sẵn sàng.'},{label:'Đường truyền thiết bị',state:!this.connected?'unknown':this.snapshot?.broker===true?'online':this.snapshot?.broker===false?'offline':'unknown',icon:'network',value:!this.connected?'Chưa kiểm tra':this.snapshot?.broker===true?'Đã kết nối':this.snapshot?.broker===false?'Mất kết nối':'Chưa có dữ liệu',tone:this.connected&&this.snapshot?.broker===true?'success':'neutral',description:'Truyền dữ liệu và yêu cầu điều khiển.'},{label:'Bộ điều khiển trong nhà',state:this.deviceConnection,icon:'devices',value:this.ready?'Sẵn sàng':'Chưa sẵn sàng',tone:this.ready?'success':'neutral',description:this.ready?'Thiết bị đã kết nối và được xác minh.':'Chưa thể điều khiển. Đang chờ thiết bị phản hồi.'}];}
  },
  methods: {
    notify(text,tone='info'){if(this.notice===text && this.noticeTone===tone)return;clearTimeout(this.noticeTimer);this.notice=text;this.noticeTone=tone;this.noticeTimer=setTimeout(()=>{this.notice='';},tone==='error'?8000:tone==='warning'?6000:3500);},
    connectionNotice(live){if(this.lastLive===live)return;const previous=this.lastLive;this.lastLive=live;if(live)this.notify(previous===undefined?'Thiết bị đã kết nối.':'Thiết bị đã kết nối lại.','success');else this.notify(!this.connected?'Chưa kết nối được hệ thống. Dữ liệu hiện có là lần cập nhật cuối.':'Thiết bị chưa sẵn sàng. Kiểm tra kết nối Wokwi.','warning');},
    selectTab(tab){if(!['statistics','devices','history'].includes(tab))return;this.analyticsTab=tab;this.extrasAt=0;},
    openHistory(group='important'){this.analyticsTab='history';this.page='analytics';this.filters={...this.filters,group};window.location.hash='analytics';this.applyFilters();},
    currentState(key){if(!this.verified(key))return 'unknown';if(this.device(key).pending || this.sendingDevice===key || (this.now<(this.locks[key]||0) && this.visualTargets[key]))return 'pending';return this.device(key).reported==='ON'?'on':this.device(key).reported==='OFF'?'off':'unknown';},
    deviceMessage(key){const d=this.device(key);if(!this.verified(key))return d.reported ? `Lần cuối: ${d.reported==='ON'?'bật':'tắt'} · ${this.dateTime(this.snapshot?.device?.statusAt)}`:'Kết nối thiết bị để bắt đầu';if(this.currentState(key)==='pending')return (d.pending?.command || this.sendingCommand || this.visualTargets[key])==='ON'?'Đang bật…':'Đang tắt…';return key==='light'?'Chiếu sáng không gian của bạn':'Giữ căn phòng dễ chịu';},
    value(value, suffix = '') { return typeof value === 'number' && Number.isFinite(value) ? `${value}${suffix}` : '—'; },
    time(value) { return value ? new Date(value).toLocaleTimeString('vi-VN') : 'Chưa cập nhật'; },
    dateTime(value) { return value === null || value === undefined || value === '' ? 'Chưa có dữ liệu' : new Date(value).toLocaleString('vi-VN'); },
    duration(ms){if(typeof ms!=='number'||!Number.isFinite(ms))return '—';const seconds=Math.floor(ms/1000);return seconds>=3600?`${Math.floor(seconds/3600)} giờ ${Math.floor(seconds%3600/60)} phút`:seconds>=60?`${Math.floor(seconds/60)} phút ${seconds%60} giây`:`${seconds} giây`;},
    navigate(){const key=window.location.hash.slice(1);this.page=['overview','control','analytics','system'].includes(key)?key:'overview';this.extrasAt=0;this.menuOpen=false;window.scrollTo(0,0);},
    focusMain(){document.getElementById('main-content')?.focus();},
    toggleDevice(key){if(!this.blocked(key))return this.command(key,this.device(key).reported==='ON'?'OFF':'ON');},
    groupName(key){return {sensor:'Cảm biến',device:'Thiết bị',command:'Điều khiển',system:'Hệ thống'}[key] || key;},
    eventName(key){return {telemetry:'Cập nhật cảm biến',mqtt_connected:'Kết nối MQTT',mqtt_disconnected:'Mất kết nối MQTT',mode_changed:'Chuyển chế độ',alert_activated:'Kích hoạt cảnh báo',alert_resolved:'Kết thúc cảnh báo',device_state_reported:'Thiết bị cập nhật trạng thái',device_state_changed:'Thiết bị đổi trạng thái',command_created:'Phát lệnh điều khiển',command_confirmed:'Xác nhận lệnh',pending_timeout:'Thiết bị không phản hồi đúng hạn',command_rejected:'Từ chối lệnh',command_superseded:'Thay thế lệnh',pending_recovered:'Phản hồi muộn'}[key] || key || 'Sự kiện';},
    recordDetail(r){if(r.group==='sensor')return `${r.temperature} °C · ${r.humidity} % · ${r.ldr} ADC · PIR ${r.pir}`;if(r.code)return this.alertText({code:r.code});if(r.mode)return r.mode==='AUTO'?'Tự động':'Thủ công';if(r.device)return `${r.device==='light'?'Đèn':'Máy lạnh'} · ${r.command || r.to || '—'}${r.result?' · '+this.resultLabel(r.result):''}`;if(r.light||r.ac)return `Đèn ${r.light || '—'} · Máy lạnh ${r.ac || '—'}`;return '—';},
    resultLabel(result){return {created:'Đang chờ thiết bị',pending:'Đang chờ thiết bị',confirmed:'Đã xác nhận',timeout:'Thiết bị không phản hồi đúng hạn',rejected:'Bị từ chối',superseded:'Được thay thế',late_ack:'Phản hồi muộn'}[result] || result;},
    timeline(key){const rows=this.deviceHistory.filter(r=>r[key] || r.device===key).map(r=>({...r,state:r[key] || r.to || '—'})).sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp));const out=[];let previous;for(const row of rows){const gap=previous && (previous.sessionId!==row.sessionId || this.systemHistory.some(e=>(e.event==='mqtt_disconnected' || e.event==='alert_activated' && ['telemetry_lost','device_unverified'].includes(e.code)) && Date.parse(e.timestamp)>Date.parse(previous.timestamp) && Date.parse(e.timestamp)<=Date.parse(row.timestamp)));if(!previous || previous.state!==row.state || gap){if(gap)out.push({sequence:'gap-'+row.sequence,timestamp:row.timestamp,state:'unknown'});out.push(row);}previous=row;}return out.slice(-10);},
    applyFilters(quick=null){if(typeof quick!=='number')quick=null;try {historyQuery(this.filters);}catch(e){this.historyError=e.message;return;}this.pendingFilters={...this.filters};this.quickPending=quick;this.filterVersion++;this.historyDue=true;this.historyLoading=true;if(!this.fetching)this.sync();},
    resetFilters(){this.filters={group:'important',from:'',to:'',limit:100};this.applyFilters();},
    clearQuick(){this.quickSelected=null;this.quickPending=null;},
    quickRange(hours){const end=new Date(),start=new Date(end.getTime()-hours*3600000);const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);this.filters={...this.filters,from:local(start),to:local(end)};this.applyFilters(hours);},
    openDetail(row,event){this.detailReturnFocus=event?.currentTarget||null;this.detailRecord=JSON.parse(JSON.stringify(row));},
    closeDetail(){this.detailRecord=null;const target=this.detailReturnFocus;this.detailReturnFocus=null;queueMicrotask(()=>target?.isConnected&&target.focus());},
    device(key) { return this.snapshot?.devices?.[key] || {}; },
    verified(key) { return this.ready && this.device(key).quality === 'verified'; },
    reported(key) { const d = this.device(key); return this.verified(key) ? (d.reported === 'ON' ? 'Đang bật' : d.reported === 'OFF' ? 'Đang tắt' : 'Chưa rõ trạng thái') : 'Chưa rõ trạng thái'; },
    active(key) { return this.verified(key) && this.device(key).reported === 'ON'; },
    blocked(key) { return this.sending || !this.ready || !this.verified(key) || !!this.device(key).pending || this.now < (this.locks[key] || 0); },
    result(key) {
      const d = this.device(key);
      if (d.pending) return 'Đang chờ thiết bị';
      const r = d.lastCommand?.result;
      return ({confirmed:'Đã xác nhận',applied:'Đã thực hiện',timeout:'Thiết bị không phản hồi đúng hạn',rejected:'Lệnh bị từ chối',superseded:'Lệnh đã được thay thế',late_ack:'Phản hồi muộn'}[r] || r || 'Chưa có lệnh');
    },
    command(device, command) {
      if (!['light','ac'].includes(device) || !['ON','OFF'].includes(command) || this.blocked(device)) return;
      this.locks[device] = Date.now() + 1500;
      this.visualTargets[device]=command;
      return this.submit('device',{device,command});
    },
    mode(mode) {
      if (this.sending || !this.ready || !['AUTO','MANUAL'].includes(mode) || this.now < (this.locks.mode || 0)) return;
      this.locks.mode = Date.now() + 1000;
      return this.submit('mode',{mode});
    },
    async submit(kind,payload) {
      this.sending = true;
      this.sendingDevice=kind==='device'?payload.device:null;this.sendingCommand=payload.command || null;
      this.notify(kind==='device'?`${payload.command==='ON'?'Đang bật':'Đang tắt'} ${payload.device==='light'?'đèn':'máy lạnh'}… Chuyển sang Thủ công.`:'Đang chuyển chế độ…','pending');
      try {
        const {status,body:result} = await postJson(kind,payload);
        if(status===202 && result.accepted){this.notify(kind==='device'?'Đã gửi yêu cầu. Chờ thiết bị phản hồi…':'Đã gửi yêu cầu chuyển chế độ.','pending');return {accepted:true};}
        else {if(payload.device){this.locks[payload.device]=0;delete this.visualTargets[payload.device];}this.notify(({409:'Thiết bị chưa sẵn sàng hoặc đang xử lý. Vui lòng thử lại sau.',403:'Không thể gửi yêu cầu từ địa chỉ này.',400:'Yêu cầu chưa hợp lệ. Vui lòng tải lại trang.'})[status] || 'Không thể điều khiển lúc này. Vui lòng thử lại sau.','error');return {accepted:false};}
      } catch (_) {
        this.notify('Chưa nhận được phản hồi. Không tự gửi lại; hãy kiểm tra trạng thái thiết bị.','error');
        this.connected = false;
        if(payload.device){this.locks[payload.device]=0;delete this.visualTargets[payload.device];}
        return {accepted:false,uncertain:true};
      } finally { this.sending = false;this.sendingDevice=null;this.sendingCommand=null; }
    },
    accept(snapshot) {
      if (!snapshot || typeof snapshot !== 'object' || !snapshot.sensor || !snapshot.devices || !snapshot.device || !Number.isFinite(Date.parse(snapshot.timestamp))) return;
      if (this.snapshot && Date.parse(snapshot.timestamp) < Date.parse(this.snapshot.timestamp)) return;
      for(const key of ['light','ac']){const d=snapshot.devices[key],before=this.device(key).lastCommand;if(d?.pending || (d?.lastCommand && (d.lastCommand.commandId!==before?.commandId || d.lastCommand.result!==before?.result))){this.locks[key]=0;delete this.visualTargets[key];}}
      if(this.snapshot){
        const live=snapshot.broker===true && snapshot.device.verified===true;
        if(this.lastLive!==undefined || this.ready && !live)this.connectionNotice(live);
        if(this.snapshot.mode!==snapshot.mode && ['AUTO','MANUAL'].includes(snapshot.mode))this.notify(snapshot.mode==='AUTO'?'Hệ thống đang hoạt động tự động.':'Đã chuyển sang chế độ Thủ công.','info');
        for(const key of ['light','ac']){const before=this.device(key).lastCommand,after=snapshot.devices[key]?.lastCommand;if(!after || after.result==='pending' || (before?.commandId===after.commandId && before?.result===after.result))continue;const name=key==='light'?'đèn':'máy lạnh';if(['confirmed','late_ack'].includes(after.result) && live && snapshot.devices[key].quality==='verified')this.notify(`Đã ${after.command==='ON'?'bật':'tắt'} ${name} thành công${after.result==='late_ack'?' (phản hồi muộn)':''}.`,'success');else if(['timeout','rejected'].includes(after.result))this.notify(`${key==='light'?'Đèn':'Máy lạnh'} chưa thực hiện được yêu cầu. ${after.result==='timeout'?'Thiết bị chưa phản hồi.':'Yêu cầu bị từ chối.'}`,'error');}
      }
      this.snapshot = snapshot;
      return true;
    },
    async sync() {
      if (this.fetching || this.stopped) return;
      clearTimeout(this.timer);
      this.fetching = true;
      const generation = this.generation;
      try {
        const snapshot = await getJson('snapshot');
        if (generation !== this.generation) return;
        if (!this.accept(snapshot)) throw new Error('snapshot');
        this.connected = true;
        this.syncing = false;
        this.connectionNotice(this.ready);
        if(Date.now()-this.extrasAt>=10000 || this.historyDue)await this.loadExtras(generation);
      } catch (_) {
        if (generation === this.generation) {this.connected = false; this.syncing = false;this.connectionNotice(false);}
      } finally {
        this.fetching = false;
        this.now = Date.now();
        if (!this.stopped) this.timer = setTimeout(()=>this.sync(),2000);
      }
    },
    async loadExtras(generation){
      this.historyLoading=true;
      const version=this.filterVersion;
      const view=this.page+':'+this.analyticsTab;
      const alive=()=>generation===this.generation && !this.stopped;
      const current=()=>alive() && view===this.page+':'+this.analyticsTab;
      try {
        const analytics=this.page==='analytics',tab=this.analyticsTab;
        if(analytics && tab!=='history'){const stats=await getJson('statistics');if(!current())return;this.stats=stats;}
        const requests=analytics?(tab==='statistics'?[['sensorHistory','history?group=sensor&limit=500'],['systemHistory','history?group=system&limit=500']]:tab==='devices'?[['deviceHistory','history?group=device&limit=500'],['systemHistory','history?group=system&limit=500']]:[]):this.page==='overview'?[['deviceHistory','history?group=device&limit=5'],['systemHistory','history?group=system&limit=5']]:this.page==='system'?[['systemHistory','history?group=system&limit=5']]:[];
        for(const [field,path] of requests){const rows=await getJson(path);if(!current())return;if(!Array.isArray(rows))throw Error('history');if(JSON.stringify(rows)!==JSON.stringify(this[field]))this[field]=rows;}
        this.extrasAt=Date.now();this.extrasError='';
        if(!analytics || tab!=='history'){this.historyDue=false;return;}
        try {const filters=this.pendingFilters||this.appliedFilters;let rows;if(filters.group==='important'){rows=[];for(const group of ['device','command','system']){const part=await getJson(historyQuery({...filters,group}));if(!Array.isArray(part))throw Error('history');rows.push(...part);}rows.sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp)||b.sequence-a.sequence);rows=rows.slice(0,Number(filters.limit));}else rows=await getJson(historyQuery(filters));if(current() && version===this.filterVersion){if(!Array.isArray(rows))throw Error('history');const from=filters.from?new Date(filters.from).getTime():-Infinity,to=filters.to?new Date(filters.to).getTime():Infinity;if(rows.some(row=>!Number.isFinite(Date.parse(row.timestamp))||Date.parse(row.timestamp)<from||Date.parse(row.timestamp)>to))throw Error('history range');if(JSON.stringify(rows)!==JSON.stringify(this.filteredHistory))this.filteredHistory=rows;if(this.pendingFilters){this.appliedFilters={...filters};this.quickSelected=this.quickPending;this.pendingFilters=null;this.quickPending=null;}this.historyError='';this.historyDue=false;}}
        catch(_){if(current() && version===this.filterVersion){this.historyError='Không thể tải dữ liệu hợp lệ theo bộ lọc. Bộ lọc trước vẫn được giữ.';this.pendingFilters=null;this.quickPending=null;this.historyDue=false;}}
      }catch(_){if(current())this.extrasError='Chưa cập nhật được thống kê/lịch sử.';}
      finally{if(alive())this.historyLoading=!!(this.historyDue && this.pendingFilters);}
    },
    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('smart-home-theme',this.theme); } catch (_) { /* Storage có thể bị vô hiệu hóa. */ }
    },
    alertText(alert) {
      if (alert.code.startsWith('command_timeout:')) return `Lệnh ${alert.code.endsWith('light') ? 'đèn' : 'máy lạnh'} hết hạn chờ ACK`;
      return ({mqtt_disconnected:'Đường truyền thiết bị bị gián đoạn',device_unverified:'Thiết bị chưa sẵn sàng',telemetry_lost:'Chưa nhận được dữ liệu mới',invalid_telemetry:'Dữ liệu cảm biến cần được kiểm tra',temperature_high:'Nhiệt độ trong phòng đang cao',occupied_dark:'Phát hiện chuyển động khi thiếu sáng'}[alert.code] || alert.code);
    }
  },
  mounted() {
    try { this.theme = localStorage.getItem('smart-home-theme') === 'dark' ? 'dark' : 'light'; } catch (_) { /* Dùng mặc định sáng. */ }
    this.onNavigate=()=>this.navigate();this.navigate();window.addEventListener('hashchange',this.onNavigate);
    this.onEscape=event=>{if(event.key==='Escape')this.menuOpen=false;};window.addEventListener('keydown',this.onEscape);
    this.sync();
  },
  unmounted() {
    ++this.generation;
    this.stopped = true;
    clearTimeout(this.timer);
    clearTimeout(this.noticeTimer);
    if(this.onNavigate)window.removeEventListener('hashchange',this.onNavigate);
    if(this.onEscape)window.removeEventListener('keydown',this.onEscape);
  }
};
