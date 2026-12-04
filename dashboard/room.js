// Một hệ axonometric duy nhất cho sàn, tường và mọi vật thể: p(x,y,z).
export function project(x,y,z=0) { return [320+(x-y)*.78,160+(x+y)*.33-z]; }
function polygon(points){return points.map(p=>project(...p).join(',')).join(' ');}
export const Room = {
  inject:['home'],methods:{poly:polygon,p:project},
  computed:{ambient(){return this.home.ready && this.home.snapshot?.sensor?.quality==='verified' && Number.isFinite(this.home.sensors.ldr)?Math.max(0,Math.min(1,(4095-this.home.sensors.ldr)/4095)):.35;}},
  template:`<section class="panel room-panel"><div class="section-heading"><div><h2>Phòng khách</h2></div><span class="status-pill" :class="home.ready?'success':'neutral'">{{ home.ready ? 'Đã kết nối' : 'Dữ liệu chưa xác minh' }}</span></div>
  <div class="room-stage" :style="{'--ambient':ambient}" :class="{'room-lit':home.active('light'),'room-unverified':!home.ready}">
  <svg viewBox="55 -5 550 400" aria-label="Phòng khách có đèn và máy lạnh tương tác" role="group">
    <polygon :points="poly([[0,0],[340,0],[340,300],[0,300]])" class="room-floor"/>
    <polygon :points="poly([[0,0],[0,300],[0,300,155],[0,0,155]])" class="room-wall-left"/>
    <polygon :points="poly([[0,0],[340,0],[340,0,155],[0,0,155]])" class="room-wall-right"/>
    <polygon :points="poly([[0,0,155],[340,0,155],[340,-5,158],[0,-5,158]])" class="wall-trim"/>
    <polygon :points="poly([[0,0,155],[0,300,155],[-5,300,158],[-5,0,158]])" class="wall-trim"/>
    <g class="floor-lines"><line v-for="x in [85,170,255]" :key="x" :x1="p(x,0)[0]" :y1="p(x,0)[1]" :x2="p(x,300)[0]" :y2="p(x,300)[1]"/><line v-for="y in [75,150,225]" :key="y" :x1="p(0,y)[0]" :y1="p(0,y)[1]" :x2="p(340,y)[0]" :y2="p(340,y)[1]"/></g>
    <polygon :points="poly([[0,55,60],[0,180,60],[0,180,130],[0,55,130]])" class="room-window"/>
    <line :x1="p(0,117,60)[0]" :y1="p(0,117,60)[1]" :x2="p(0,117,130)[0]" :y2="p(0,117,130)[1]" class="window-frame"/>
    <polygon :points="poly([[0,62,65],[0,80,65],[0,135,125],[0,117,125]])" class="window-sheen"/>
    <polygon :points="poly([[6,65,1],[6,175,1],[175,250,1],[175,145,1]])" class="room-sunlight"/>
    <polygon :points="poly([[85,125,1],[285,125,1],[285,265,1],[85,265,1]])" class="room-rug"/>
    <polygon :points="poly([[90,130,2],[280,130,2],[280,255,2],[90,255,2]])" class="rug-edge"/>
    <polygon :points="poly([[80,70,2],[290,70,2],[290,265,2],[80,265,2]])" class="light-pool" :class="{on:home.active('light')}"/>
    <polygon :points="poly([[18,63,1],[86,63,1],[92,245,1],[18,250,1]])" class="furniture-shadow"/>
    <polygon :points="poly([[140,135,2],[245,135,2],[245,230,2],[140,230,2]])" class="furniture-shadow"/>
    <g><line v-for="corner in [[25,75],[75,75],[25,228],[75,228]]" :key="corner.join()" :x1="p(...corner,0)[0]" :y1="p(...corner,0)[1]" :x2="p(...corner,8)[0]" :y2="p(...corner,8)[1]" class="table-leg"/></g>
    <g class="sofa"><polygon :points="poly([[20,65,28],[80,65,28],[80,238,28],[20,238,28]])" class="sofa-top"/><polygon :points="poly([[80,65,28],[80,238,28],[80,238,8],[80,65,8]])" class="sofa-front"/><polygon :points="poly([[20,238,28],[80,238,28],[80,238,8],[20,238,8]])" class="sofa-side"/><polygon :points="poly([[20,65,28],[20,238,28],[20,238,62],[20,65,62]])" class="sofa-back"/><polygon :points="poly([[20,65,28],[80,65,28],[80,65,46],[20,65,46]])" class="sofa-top"/><polygon :points="poly([[20,238,28],[80,238,28],[80,238,46],[20,238,46]])" class="sofa-side"/><line :x1="p(25,150,29)[0]" :y1="p(25,150,29)[1]" :x2="p(77,150,29)[0]" :y2="p(77,150,29)[1]" class="sofa-seam"/></g>
    <polygon :points="poly([[28,85,32],[28,115,32],[31,115,52],[31,85,52]])" class="sofa-cushion"/>
    <polygon :points="poly([[28,185,32],[28,215,32],[31,215,52],[31,185,52]])" class="sofa-cushion"/>
    <g class="room-table"><line v-for="corner in [[145,140],[225,140],[225,210],[145,210]]" :key="corner.join()" :x1="p(...corner,2)[0]" :y1="p(...corner,2)[1]" :x2="p(...corner,32)[0]" :y2="p(...corner,32)[1]" class="table-leg"/><polygon :points="poly([[135,130,33],[235,130,33],[235,220,33],[135,220,33]])" class="table-top"/><polygon :points="poly([[235,130,33],[235,220,33],[235,220,28],[235,130,28]])" class="table-edge"/><polygon :points="poly([[135,220,33],[235,220,33],[235,220,28],[135,220,28]])" class="table-edge"/></g>
    <polygon :points="poly([[160,150,35],[200,150,35],[200,175,35],[160,175,35]])" class="room-book"/>
    <g role="button" tabindex="0" class="room-control" :class="{'is-disabled':home.blocked('ac')}" :aria-disabled="home.blocked('ac')" :aria-label="'Bật/tắt máy lạnh. '+home.reported('ac')" @click="home.toggleDevice('ac')" @keydown.enter.prevent="home.toggleDevice('ac')" @keydown.space.prevent="home.toggleDevice('ac')"><title>Máy lạnh · {{ home.reported('ac') }} · Nhấn để điều khiển</title><polygon :points="poly([[175,0,88],[300,0,88],[300,0,119],[175,0,119]])" class="room-ac"/><polygon :points="poly([[175,0,88],[300,0,88],[300,12,88],[175,12,88]])" class="ac-bottom"/><line :x1="p(188,1,95)[0]" :y1="p(188,1,95)[1]" :x2="p(285,1,95)[0]" :y2="p(285,1,95)[1]" class="ac-grille"/><circle :cx="p(287,1,111)[0]" :cy="p(287,1,111)[1]" r="3" :fill="home.active('ac')?'#32aa86':'#849398'"/>
    <polygon :points="poly([[185,10,87],[290,10,87],[290,20,83],[185,20,83]])" class="ac-flap" :class="{open:home.active('ac')}"/>
    <g class="ac-wind" :class="{active:home.active('ac')}"><path v-for="x in [200,235,270]" :key="x" :d="'M'+p(x,25,75).join(',')+' q-14,25 -6,46'"/></g><circle v-if="home.currentState('ac')==='pending'" :cx="p(235,0,125)[0]" :cy="p(235,0,125)[1]" r="9" class="room-wait"/></g>
    <g role="button" tabindex="0" class="room-control" :class="{'is-disabled':home.blocked('light')}" :aria-disabled="home.blocked('light')" :aria-label="'Bật/tắt đèn. '+home.reported('light')" @click="home.toggleDevice('light')" @keydown.enter.prevent="home.toggleDevice('light')" @keydown.space.prevent="home.toggleDevice('light')"><title>Đèn · {{ home.reported('light') }} · Nhấn để điều khiển</title><line :x1="p(180,135,170)[0]" :y1="p(180,135,170)[1]" :x2="p(180,135,130)[0]" :y2="p(180,135,130)[1]" class="lamp-cord"/><path :d="'M'+p(180,135,135).join(',')+'l-28,26q28,12 56,0Z'" class="lamp-shade" :class="{'on':home.active('light')}"/><ellipse :cx="p(180,135,109)[0]" :cy="p(180,135,109)[1]" rx="26" ry="7" :fill="home.active('light')?'#ffde84':'#d4d7d2'"/></g>
    <ellipse :cx="p(180,135,108)[0]" :cy="p(180,135,108)[1]" rx="34" ry="12" class="lamp-glow" :class="{on:home.active('light')}"/>
    <circle v-if="home.currentState('light')==='pending'" :cx="p(180,135,145)[0]" :cy="p(180,135,145)[1]" r="9" class="room-wait"/>
    <g class="motion-indicator" :class="{detected:home.ready && home.snapshot?.sensor?.quality==='verified' && home.sensors.pir==='HIGH'}" :transform="'translate('+p(285,250,7).join(',')+')'"><circle r="19" class="motion-ring"/><circle r="12"/><path d="M0-8v1m-5 4 5-2 5 2M0-5v8l-4 5m4-5 4 5"/><title>Phát hiện chuyển động</title></g>
  </svg></div><div class="room-legend"><span><i :class="{'on':home.active('light')}"></i>Đèn · {{ home.reported('light') }}</span><span><i :class="{'on':home.active('ac')}"></i>Máy lạnh · {{ home.reported('ac') }}</span></div><p class="muted room-hint">Chạm vào đèn hoặc máy lạnh để điều khiển.</p></section>`
};
