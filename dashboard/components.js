export const icons = {
  home:'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
  devices:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  chart:'M4 3v17h17M8 16v-5m5 5V7m5 9V4',
  system:'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  connection:'M8 9 5 12a4 4 0 0 0 6 6l3-3M16 15l3-3a4 4 0 0 0-6-6l-3 3M8 16l8-8',
  network:'M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 20h.01',
  light:'M9 18h6m-5 3h4M8 13a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3',
  ac:'M3 4h18v9H3zM6 9h12M7 16c-3 2 3 3 0 5m5-5c-3 2 3 3 0 5m5-5c-3 2 3 3 0 5',
  temperature:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M12 8v9',
  humidity:'M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12M8 15c0 3 2 4 4 4',
  sun:'M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1M6 18l1-1M17 7l1-1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  motion:'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 12l4-3 4 2 4-2m-8 2 1 5-4 5m4-5 5 2 2 3',
  moon:'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10',
  arrow:'m9 5 7 7-7 7',
  check:'m5 12 4 4L19 6',
  warning:'m12 3 10 18H2ZM12 9v5m0 3v1',
  menu:'M4 6h16M4 12h16M4 18h16'
};
export const Icon = {props:['name'],computed:{path(){return icons[this.name] || icons.system;}},template:'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="path"/></svg>'};
export const ModeSelector = {inject:['home'],template:`<div class="mode-selector" role="group" aria-label="Chế độ vận hành"><button v-for="m in ['AUTO','MANUAL']" :key="m" :disabled="home.sending || !home.ready || home.now < (home.locks.mode || 0)" :aria-pressed="home.snapshot?.mode === m" @click="home.mode(m)">{{ m === 'AUTO' ? 'Tự động' : 'Thủ công' }}</button></div>`};
export const DeviceCard = {
  inject:['home'],props:{deviceKey:String,compact:Boolean},
  computed:{name(){return this.deviceKey==='light'?'Đèn chiếu sáng':'Máy lạnh';},data(){return this.home.device(this.deviceKey);}},
  template:`<article class="device-card" :class="[deviceKey,{'is-on':home.active(deviceKey),'compact':compact,'is-unknown':home.currentState(deviceKey)==='unknown','is-pending':home.currentState(deviceKey)==='pending'}]">
    <div class="device-top"><span class="device-icon"><app-icon :name="deviceKey"/></span><span class="status-pill" :class="home.active(deviceKey)?'success':'neutral'">{{ home.reported(deviceKey) }}</span></div>
    <div class="device-title"><div><h3>{{ name }}</h3><p>{{ home.deviceMessage(deviceKey) }}</p></div><button class="toggle" :title="home.blocked(deviceKey)?home.deviceMessage(deviceKey):'Bật/tắt thiết bị'" :data-state="home.currentState(deviceKey)" :class="{on:home.active(deviceKey)}" :role="home.currentState(deviceKey)==='unknown'?'button':'switch'" :aria-label="home.currentState(deviceKey)==='unknown' ? name+' chưa xác định trạng thái' : 'Bật/tắt '+name" :aria-checked="home.currentState(deviceKey)==='unknown'?undefined:home.active(deviceKey)" :disabled="home.blocked(deviceKey)" @click="home.toggleDevice(deviceKey)"><span><i v-if="home.currentState(deviceKey)==='pending'" class="spinner"></i><i v-else-if="home.currentState(deviceKey)==='unknown'" class="unknown-mark" aria-hidden="true"></i></span></button></div>
    <details v-if="!compact"><summary>Chi tiết điều khiển</summary><dl class="details-list"><div><dt>Yêu cầu hiện tại</dt><dd>{{ data.desired==='ON'?'Bật':data.desired==='OFF'?'Tắt':'Chưa có' }}</dd></div><div><dt>Lệnh trước</dt><dd>{{ home.resultLabel(data.lastCommand?.result) || 'Chưa có lệnh' }}</dd></div><div><dt>Thời điểm gửi</dt><dd>{{ home.dateTime(data.lastCommand?.issuedAt) }}</dd></div><div><dt>Thời gian phản hồi</dt><dd>{{ home.value(data.lastCommand?.latencyMs,' ms') }}</dd></div><div><dt>Mã lệnh</dt><dd class="mono">{{ data.lastCommand?.commandId || '—' }}</dd></div></dl></details>
  </article>`
};
export const Alerts = {inject:['home'],template:`<section class="panel alerts-panel"><div class="section-heading"><h2>Cần chú ý</h2><span class="count-badge">{{ home.alerts.length }}</span></div><ul v-if="home.alerts.length" class="alert-list"><li v-for="alert in home.alerts" :key="alert.code"><app-icon name="warning"/><div><strong>{{ home.alertText(alert) }}</strong><p v-if="['temperature_high','occupied_dark'].includes(alert.code) && (!home.connected || home.snapshot?.sensor?.quality !== 'verified')" class="stale-label">Theo dữ liệu cuối đã biết, chưa phải điều kiện hiện tại.</p><p>Từ {{ home.dateTime(alert.since) }}</p></div></li></ul><div class="empty-state small" v-else><app-icon :name="home.ready ? 'check' : 'system'"/><p>{{ home.ready && home.snapshot?.sensor?.quality === 'verified' ? 'Mọi thứ đang ổn.' : 'Chưa có đủ dữ liệu để kiểm tra.' }}</p></div></section>`};

export function chartSeries(records, field) {
  return records.filter(r=>r.quality!=='invalid' && Number.isFinite(r[field]) && Number.isFinite(Date.parse(r.timestamp))).map(r=>({time:Date.parse(r.timestamp),value:r[field],sessionId:r.sessionId})).sort((a,b)=>a.time-b.time);
}
export function chartSegments(records,field,events=[]) {
  const invalid=records.filter(r=>!Number.isFinite(r[field]) || r.quality==='invalid').map(r=>Date.parse(r.timestamp));
  const breaks=invalid.concat(events.filter(e=>e.event==='mqtt_disconnected' || (e.event==='alert_activated' && ['telemetry_lost','device_unverified'].includes(e.code))).map(e=>Date.parse(e.timestamp)));
  const groups=[];let previous;
  for(const sample of chartSeries(records,field)){if(!previous || sample.sessionId!==previous.sessionId || breaks.some(t=>t>previous.time && t<=sample.time))groups.push([]);groups.at(-1).push(sample);previous=sample;}
  return groups;
}
export const TrendChart = {
  data(){return {selected:null};},
  props:['records','field','label','unit','events'],
  watch:{records(){if(this.selected)this.selected=this.points.find(p=>p.time===this.selected.time)||null;}},
  computed:{
    samples(){return chartSeries(this.records || [],this.field);},
    min(){return this.samples.length ? Math.floor(Math.min(...this.samples.map(s=>s.value))-1) : 0;},
    max(){return this.samples.length ? Math.ceil(Math.max(...this.samples.map(s=>s.value))+1) : 1;},
    points(){const all=this.samples,start=all[0]?.time || 0,span=(all.at(-1)?.time-start)||1;return all.map(s=>({x:44+(s.time-start)/span*312,y:142-(s.value-this.min)/(this.max-this.min)*112,...s}));},
    line(){return this.points.map(p=>`${p.x},${p.y}`).join(' ');}
    ,segments(){const all=this.samples,start=all[0]?.time||0,span=(all.at(-1)?.time-start)||1;return chartSegments(this.records||[],this.field,this.events||[]).map(group=>group.map(s=>`${44+(s.time-start)/span*312},${142-(s.value-this.min)/(this.max-this.min)*112}`).join(' '));},
    markers(){return this.selected ? [this.selected] : [];}
  },
  methods:{time(v){return new Date(v).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});},
    inspect(event){const svg=event.currentTarget.ownerSVGElement,box=svg.getBoundingClientRect();let x=(event.clientX-box.left)/box.width*380;const matrix=svg.getScreenCTM?.();if(matrix && svg.createSVGPoint){const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;x=point.matrixTransform(matrix.inverse()).x;}this.selected=nearestPoint(this.points,x);},
    step(delta){const index=this.selected?this.points.findIndex(p=>p.time===this.selected.time):0;this.selected=this.points[Math.max(0,Math.min(this.points.length-1,index+delta))];}
  },
  template:`<section class="panel chart-panel" :class="field"><div class="section-heading"><h3>{{ label }}</h3><span class="muted">{{ unit }}</span></div><div class="empty-state" v-if="!samples.length">Chưa có dữ liệu trong khoảng này.</div><svg v-else viewBox="0 0 380 180" class="trend-chart" role="img" :aria-label="label+' theo thời gian, đơn vị '+unit"><g v-for="n in [0,1,2]" :key="n"><line x1="44" x2="356" :y1="30+n*56" :y2="30+n*56" class="chart-grid"/><text x="2" :y="34+n*56">{{ Math.round(max-(max-min)*n/2) }}</text></g><polyline v-for="(line,i) in segments" :key="i" :points="line" fill="none" class="chart-line"/><line v-if="selected" :x1="selected.x" :x2="selected.x" y1="30" y2="142" class="chart-crosshair"/><circle v-for="(p,i) in markers" :key="p.time+'-'+i" :cx="p.x" :cy="p.y" r="3" tabindex="0" @mouseenter="selected=p" @focus="selected=p" @click="selected=p" @mouseleave="selected=null" @blur="selected=null"><title>{{ time(p.time) }} · {{ p.value }} {{ unit }}</title></circle><rect x="44" y="25" width="312" height="122" fill="transparent" class="chart-hit" tabindex="0" aria-label="Dùng phím trái phải hoặc chạm để xem mẫu" @pointermove="inspect" @pointerdown="inspect" @pointerleave="selected=null" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)" @blur="selected=null"/><text x="44" y="172">{{ time(samples[0].time) }}</text><text x="356" y="172" text-anchor="end">{{ time(samples.at(-1).time) }}</text></svg><p class="chart-tooltip" v-if="samples.length" role="status">{{ selected ? time(selected.time)+' · '+selected.value+' '+unit : samples.length+' mẫu · Rê chuột hoặc chạm để xem' }}</p></section>`
};
export const HistoryTable = {
  inject:['home'],props:['records','busy','error','scopeKey'],
  data(){return this.home?.historyPage && this.home.historyPage.scopeKey===this.scopeKey ? {...this.home.historyPage} : {page:1,pageSize:10,frozen:null,hasUpdates:false};},
  beforeUnmount(){if(this.home)this.home.historyPage={page:this.page,pageSize:this.pageSize,frozen:this.frozen,hasUpdates:this.hasUpdates,scopeKey:this.scopeKey};},
  computed:{
    ordered(){return [...(this.frozen || this.records || [])].sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp)||b.sequence-a.sequence);},
    totalPages(){return Math.max(1,Math.ceil(this.ordered.length/this.pageSize));},
    rows(){return this.ordered.slice((this.page-1)*this.pageSize,this.page*this.pageSize);}
  },
  watch:{scopeKey(){this.refresh();},records(){if(this.frozen)this.hasUpdates=true;}},
  methods:{refresh(){this.page=1;this.frozen=null;this.hasUpdates=false;},turn(delta){if(!this.frozen)this.frozen=[...(this.records||[])];this.page=Math.max(1,Math.min(this.totalPages,this.page+delta));}},
  template:`<div class="history-view"><p v-if="busy && !records?.length" class="inline-message" role="status">Đang tải lịch sử…</p><p v-if="error" class="inline-message error" role="alert">{{ error }} Dữ liệu bên dưới có thể đã cũ.</p><div class="empty-state" v-if="!busy && !error && !ordered.length"><app-icon name="chart"/><p>Không có hoạt động phù hợp với bộ lọc.</p></div><div class="history-updates" v-if="hasUpdates"><span>Có hoạt động mới. Trang bạn đang xem được giữ nguyên.</span><button @click="refresh">Xem mới nhất</button></div><div v-if="ordered.length" class="table-scroll" tabindex="0" aria-label="Lịch sử hoạt động"><table><thead><tr><th>Thời điểm</th><th>Nhóm</th><th>Hoạt động</th><th>Thông tin</th></tr></thead><tbody><tr v-for="row in rows" :key="row.timestamp+'-'+row.sequence"><td class="nowrap">{{ home.dateTime(row.timestamp) }}</td><td><span class="event-tag" :class="row.group">{{ home.groupName(row.group) }}</span></td><td>{{ home.eventName(row.event || (row.group === 'sensor' ? 'telemetry' : '')) }}</td><td>{{ home.recordDetail(row) }}<button class="detail-button" type="button" title="Xem chi tiết sự kiện" @click="home.openDetail(row,$event)">Chi tiết</button></td></tr></tbody></table></div><nav v-if="ordered.length" class="pagination" aria-label="Phân trang lịch sử"><label>Số dòng <select v-model.number="pageSize" @change="refresh"><option :value="10">10</option><option :value="20">20</option><option :value="50">50</option></select></label><span>{{ (page-1)*pageSize+1 }}–{{ Math.min(page*pageSize,ordered.length) }} / {{ ordered.length }} bản ghi đã tải</span><div><button @click="turn(-1)" :disabled="page===1">Trước</button><span>{{ page }} / {{ totalPages }}</span><button @click="turn(1)" :disabled="page>=totalPages">Sau</button></div></nav></div>`
};
export function nearestPoint(points,x){return points.reduce((best,p)=>!best || Math.abs(p.x-x)<Math.abs(best.x-x)?p:best,null);}
export const HistoryDetail = {
  inject:['home'],
  mounted(){this.$refs.close.focus();},
  methods:{
    trap(event){const items=[...this.$refs.dialog.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled);if(!items.length){event.preventDefault();return;}const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  },
  template:`<div class="detail-overlay" @click.self="home.closeDetail()"><section class="detail-dialog" role="dialog" aria-modal="true" aria-labelledby="detail-title" ref="dialog" @keydown.esc.stop.prevent="home.closeDetail()" @keydown.tab="trap"><div class="section-heading"><h2 id="detail-title">Chi tiết hoạt động</h2><button type="button" ref="close" aria-label="Đóng chi tiết" @click="home.closeDetail()">Đóng</button></div><h3>Thông tin sự kiện</h3><dl class="details-list"><div><dt>Thời điểm</dt><dd>{{ home.dateTime(home.detailRecord.timestamp) }}</dd></div><div><dt>Nhóm</dt><dd>{{ home.groupName(home.detailRecord.group) }}</dd></div><div><dt>Hoạt động</dt><dd>{{ home.eventName(home.detailRecord.event || (home.detailRecord.group==='sensor'?'telemetry':'')) }}</dd></div><div><dt>Nội dung</dt><dd>{{ home.recordDetail(home.detailRecord) }}</dd></div></dl><details><summary>Thông tin kỹ thuật</summary><dl class="details-list"><div v-for="(value,key) in home.detailRecord" :key="key"><dt>{{ key }}</dt><dd class="mono">{{ typeof value==='object' ? JSON.stringify(value) : value }}</dd></div></dl></details></section></div>`
};
