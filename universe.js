(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const tags={
    lock:['锁定','只听一个分支，保留音乐内部变化'],
    drift:['漂移','从当前分支逐渐走向相近的声音'],
    explore:['探索','每轮遍历 14 个不同分支'],
    journey:['旅程','从 Deep 起步，冲向高峰后回落'],
    fusion:['融合','点击卡片增减分支，拖动滑杆调整占比']
  };
  const hues={detroit:'#88cdff',minimal:'#d6dadc',dub:'#54e7ca',hypnotic:'#c2abff',deep:'#7c9cff',melodic:'#ff99ca',acid:'#d2f85c',
    industrial:'#e79c73',hard:'#ff635b',raw:'#d0b399',peak:'#ffcf6b',schranz:'#fb7284',psy:'#ad82ff',ambient:'#8bdcee'};

  // Fourteen small, deterministic line prints. Generated once at startup.
  function print(c,id){
    const g=c.getContext('2d'), {PI,sin,cos}=Math;
    c.width=304;c.height=168;
    g.scale(2,2);g.translate(108,42);
    g.strokeStyle=g.fillStyle=hues[id];
    const path=(fn,n,alpha=.8,lw=.8)=>{
      g.globalAlpha=alpha;g.lineWidth=lw;g.beginPath();
      for(let i=0;i<=n;i++)g.lineTo(...fn(i/n));
      g.stroke();
    };
    const many=(n,fn)=>{for(let i=0;i<n;i++)fn(i,i/n)};
    const ring=(x,y,a,b,angle,width=.75,alpha=.8)=>{
      g.globalAlpha=alpha;g.lineWidth=width;g.beginPath();
      g.ellipse(x,y,a,b,angle,0,2*PI);g.stroke();
    };
    switch(id){
      case 'detroit':
        g.rotate(-.12);many(26,(i,f)=>{
          const h=10+30*Math.abs(sin(i*7.7))+20*sin(i*.3);
          g.globalAlpha=.32+.62*f;
          g.fillRect(i*4-50,28-h,2.6,h);
          g.fillRect(i*4-50,32,2.6,h*.3);
        });break;
      case 'minimal':
        many(12,i=>ring(2,0,6+i*3.5,6+i*3.5,0,.65,.65));
        g.clearRect(-42,-3,88,6);g.fillRect(-5,-1,57,2);break;
      case 'dub':
        many(22,i=>ring(0,25-i*2.6,30+8*cos(i*.34),7,.2,.9,.69));break;
      case 'hypnotic':
        many(32,(i,f)=>ring(cos(6*f)*6,sin(6*f)*6,39,10+17*f,PI*f,.75,.76));break;
      case 'deep':
        many(24,i=>path(t=>[t*113-63,i*2.5-26+10*cos(t*9+i*.23)+11*sin(t*6-i*.08)],66,.83));break;
      case 'melodic':
        many(24,(i,f)=>path(t=>[53*sin(t*6.28),26*sin(t*12.56+f*1.5)+16*f-7],120,.6));break;
      case 'acid':
        many(42,(i,f)=>{
          const x=f*112-63,k=Math.sin(x*.23);
          path(t=>[x+4*Math.sin(t*PI)+t*6,(t-.5)*(16+48*k*k)+8*Math.cos(x*.09)],14,.88,1.2);
        });break;
      case 'industrial':
        g.rotate(-.45);
        many(12,i=>{
          g.globalAlpha=i%4===2?.98:.48;
          g.fillRect(-36+i*7,-39,4,37+5*cos(i));
          g.fillRect(-35+i*7,6,4,42);
        });break;
      case 'hard':
        many(14,(i,f)=>path(t=>[t*116-62,23-i*3+26*(Math.abs(((t*3)%1)-.5)*2-.5)],90,.48+f*.52,1.5));break;
      case 'raw':
        many(21,i=>path(t=>[t*106-58,i*3-27+7*sin(t*11)+4*cos(t*36+i*.4)+3*cos(t*343+i*32)],90,.72));break;
      case 'peak':
        many(20,i=>path(t=>[t*112-55,27+i*2-57*Math.pow(1-Math.abs(t-.55)*1.9,3)],92,.78));break;
      case 'schranz':
        many(42,i=>{g.rotate(.15);path(t=>[9+cos(i)*6+t*33,t*12],1,.92,1.6)});break;
      case 'psy':
        many(20,(i,f)=>path(t=>{
          const a=t*PI*2,rad=16+f*17+8*cos(a*5+i*.16);
          return [rad*cos(a),rad*sin(a)];
        },158,.79));break;
      case 'ambient':
        many(17,i=>ring(3,0,4+i*2.4,3+i*2.4,-.38,.58,.58));
        many(7,i=>ring(1,0,47+i,9+i,-.38,1,.73));break;
    }
  }
  function shares(weights){
    const entries=Object.entries(weights).filter(([id,v])=>v>0&&hues[id]);
    const total=entries.reduce((z,[,v])=>z+v,0);
    const raw=entries.map(([id,v])=>[id,100*v/total]);
    const values=Object.fromEntries(raw.map(([id,v])=>[id,Math.floor(v)]));
    let rest=100-Object.values(values).reduce((a,b)=>a+b,0);
    for(const [id] of raw.sort((a,b)=>(b[1]%1)-(a[1]%1)))if(rest-->0)values[id]++;
    return values;
  }
  function bindUniverse({engine:e,settings:s,notify,checkpoint,sync,switchTo}){
    const profiles=TechnoSound.profiles, cards={},modes={};
    const editTarget=()=>e.mix&&e.target?.style==='techno'?e.target:s;
    const config=()=>editTarget().techno;
    const frame=(track=editTarget())=>Techno.at(track,e.current.bar,Math.max(0,e.current.step));
    let hover=null,signature='';
    const title=id=>Techno.find(id)?.name||'Techno';
    function setText(el,txt){if(el.textContent!==txt)el.textContent=txt}
    function commit(change,kind='route',save=true){
      const target=editTarget();
      const prev=config(),now=frame();
      const p=structuredClone(prev);
      const bar=e.current.bar;
      const entry=Techno.entryBar(e);
      p.enabled=true;
      delete p.bridge;
      if(kind==='route')p.start=entry;
      change(p,now,entry);
      if(kind==='next'&&now?.next)p.start=entry-(Math.max(0,bar-prev.start)+now.remaining);
      if(kind==='next'||kind==='route')Techno.bridge(e,target,p,entry);
      if(target.style!=='techno'){
        const next={...s,style:'techno',techno:p,bpm:132};
        if(p.follow)next.bpm=Math.round(Techno.tempo(next,entry));
        switchTo(next);draw();return;
      }
      if(save)checkpoint();
      if(e.target&&target===s)e.cancelMix();
      target.techno=p;
      if(p.enabled&&p.follow)target.bpm=Math.round(Techno.tempo(target,entry));
      if(!p.enabled)target.bpm=132;
      if(!e.playing)e.clockBpm=target.bpm;
      e.invalidate();
      // Don't rebuild the sliders during a pointer drag.
      if(kind==='weight'){updateShares();draw();if(!e.playing)$('bpm').value=s.bpm;return}
      sync();
    }
    function select(id){
      const cfg=config();
      if(cfg.enabled&&cfg.mode==='journey'){
        const segment=TechnoPath.stations(editTarget()).find(p=>p.id===id);
        if(segment){jump(segment);return}
      }
      if(cfg.enabled&&cfg.mode==='fusion'){
        const weights={...cfg.weights};
        if(weights[id])delete weights[id];else weights[id]=24;
        if(!Object.values(weights).some(n=>n>0)){
          notify('融合至少保留一个分支');return;
        }
        commit(p=>p.weights=weights,'amounts');
      }else{
        commit(p=>{
          if(!p.enabled||cfg.mode==='journey'||!cfg.enabled)p.mode='lock';
          p.id=id;
        });
      }
    }
    for(const [id,[label,hint]] of Object.entries(tags)){
      const b=document.createElement('button');
      b.dataset.route=id;b.title=hint;
      b.innerHTML=label+'<small>'+id.toUpperCase()+'</small>';
      b.onclick=()=>commit((p,point)=>{
        if(point)p.id=point.id;
        p.mode=id;
      });
      modes[id]=b;$('u-modes').append(b);
    }
    function jump(segment){
      if(e.loop!==null){notify('请先在现场页解除冻结');return}
      commit((p,now,entry)=>{p.start=entry-segment.start;p.id=segment.id});
    }
    let itineraryKey='', stations=[];
    function itinerary(target,state){
      const cfg=target.techno;
      const el=$('u-itinerary');
      el.hidden=!cfg.enabled||cfg.mode!=='journey';
      if(el.hidden)return;
      const key=[cfg.follow,cfg.minutes,target.bpm].join('/');
      if(key!==itineraryKey){
        itineraryKey=key;
        stations=TechnoPath.stations(target);
        el.replaceChildren();
        for(const item of stations){
          const button=document.createElement('button');
          const mins=Math.floor(item.seconds/60),secs=String(item.seconds%60).padStart(2,'0');
          button.innerHTML='<small>'+String(mins).padStart(2,'0')+':'+secs+'</small>'+title(item.id);
          button.style.setProperty('--ink',hues[item.id]);
          button.dataset.stop=item.id;
          button.title='跳到 '+title(item.id)+' · '+(cfg.follow?item.target:target.bpm)+' BPM';
          button.onclick=()=>jump(item);
          el.append(button);
        }
      }
      const pos=stations.findIndex(item=>item.id===state?.id);
      [...el.children].forEach((b,i)=>{
        b.setAttribute('aria-current',i===pos);
        b.style.setProperty('--p',(i<pos?100:i===pos?Math.max(2,state.progress*100):0)+'%');
      });
    }
    for(const p of profiles){
      const b=document.createElement('button');
      b.className='u-card';b.dataset.profile=p.id;b.style.setProperty('--ink',hues[p.id]);
      b.title=p.cn+' · '+p.description;
      const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');print(canvas,p.id);
      b.innerHTML='<strong>'+p.name+'</strong><small>'+p.bpm+' BPM</small><em></em>';
      b.prepend(canvas);
      b.onclick=()=>select(p.id);
      b.onpointerenter=ev=>{if(ev.pointerType==='mouse'){hover=p.id;draw()}};
      b.onpointerleave=()=>{hover=null;draw()};
      b.onfocus=()=>{if(b.matches(':focus-visible')){hover=p.id;draw()}};
      b.onblur=()=>{hover=null;draw()};
      cards[p.id]=b;$('u-chooser').append(b);
    }
    for(const n of [4,8,16,32,64,128])$('u-bars').add(new Option(n+' 小节',n));
    for(const n of [30,60,120])$('u-time').add(new Option(n+' 分钟',n));
    $('u-bars').onchange=()=>commit((p,now)=>{p.bars=+$('u-bars').value;if(now)p.id=now.id});
    $('u-time').onchange=()=>commit(p=>p.minutes=+$('u-time').value);
    function setTempo(bpm,follow=false){
      const target=editTarget();
      const patch=Techno.retime(target,e.current.bar,Math.max(0,e.current.step),bpm,follow);
      if(follow&&patch.techno)Techno.bridge(e,target,patch.techno,Techno.entryBar(e));
      Object.assign(target,patch);
      if(!e.playing)e.clockBpm=target.bpm;
      $('bpm').value=target.bpm;
      e.invalidate();refresh();
    }
    $('u-follow').onclick=()=>{
      const now=frame();
      if(!now){commit(p=>{p.follow=!p.follow});return}
      checkpoint();
      setTempo(Math.round(now.bpm),!config().follow);
    };
    $('u-classic').onclick=()=>commit(p=>{p.enabled=!config().enabled});
    $('u-next').onclick=()=>{
      if(e.loop!==null){notify('请先在现场页解除冻结');return}
      if(!Techno.active(editTarget())){commit(()=>{});return}
      if(frame()?.next)commit(()=>{},'next');
    };
    function updateShares(){
      const weights=config().weights;
      const amounts=shares(weights);
      const band=$('u-blender').firstElementChild;
      const entries=Object.entries(amounts);
      band.replaceChildren();
      for(const [id,n] of entries){
        const i=document.createElement('i');
        i.style.cssText='background:'+hues[id]+';flex:'+n;
        band.append(i);
        const out=$('u-percent-'+id);
        if(out)out.value=n+'%';
      }
    }
    function rebuild(){
      const cfg=config(),weights=cfg.weights;
      const idlist=profiles.filter(g=>weights[g.id]>0).map(g=>g.id);
      if(signature!==idlist.join()){
        signature=idlist.join();
        const area=$('u-faders');area.replaceChildren();
        for(const id of idlist){
          const lab=document.createElement('label');lab.style.setProperty('--ink',hues[id]);
          lab.innerHTML='<span>'+title(id)+'</span><input id="u-level-'+id+'" type="range" min="1" max="100" aria-label="'+title(id)+' 权重"><output id="u-percent-'+id+'"></output>';
          const input=lab.children[1];
          input.onpointerdown=()=>checkpoint();
          input.onkeydown=ev=>{if(!ev.repeat)checkpoint()};
          input.oninput=()=>commit(p=>p.weights[id]=+input.value,'weight',false);
          area.append(lab);
        }
      }
      for(const id of idlist)$('u-level-'+id).value=weights[id];
      updateShares();
    }
    function draw(){
      const cfg=config(), f=frame(s), engaged=Techno.active(s);
      const target=editTarget();
      const pending=target!==s;
      const waiting=cfg.bridge?.bar>e.current.bar;
      const state=waiting?TechnoPath.at(target,cfg.bridge.bar):pending?frame(target):f;
      const mode=cfg.enabled?cfg.mode:'classic';
      const blending=mode==='fusion', automatic=['drift','explore','journey'].includes(mode);
      const chosen=state?.id??cfg.id;
      const text=hover||chosen;
      const amounts=blending?shares(cfg.weights):null;
      const badge=$('u-live');
      badge.hidden=!engaged;
      if(engaged){
        const id=s.techno.mode;
        const queued=s.techno.bridge?.bar>e.current.bar;
        const playing=queued?Object.keys(f.weights).sort((a,b)=>f.weights[b]-f.weights[a])[0]:f.id;
        const route=!queued&&id==='fusion'?'FUSION':title(playing).toUpperCase();
        setText(badge,route+(!queued&&f.blend>0&&f.next?' → '+title(f.next).toUpperCase():''));
        badge.style.setProperty('--ink',hues[playing]);
      }
      if($('universe').hidden)return;
      itinerary(target,state);
      for(const [id,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(id===mode));
      for(const [id,b] of Object.entries(cards)){
        const on=cfg.enabled&&(blending?!!cfg.weights[id]:chosen===id);
        b.setAttribute('aria-pressed',String(!!on));
        b.classList.toggle('upcoming',!!state?.next&&state.next===id);
        setText(b.lastChild,blending&&amounts[id]!=null?amounts[id]+'%':on?'●':state?.next===id?'→':'');
      }
      $('u-bars').hidden=!(mode==='drift'||mode==='explore');
      $('u-time').hidden=mode!=='journey';
      $('u-follow').hidden=mode==='classic';
      $('u-follow').setAttribute('aria-checked',cfg.follow);
      $('u-classic').textContent=cfg.enabled?'经典版':'开启分支';
      $('u-blender').hidden=!blending;
      const profile=Techno.find(text);
      const until=mode==='journey'&&state?Math.ceil((1-state.progress)*((stations.find((a,i)=>i>0&&stations[i-1].id===state.id)?.seconds??cfg.minutes*60)-(stations.find(a=>a.id===state.id)?.seconds??0))):0;
      const waitLabel=until?Math.floor(until/60)+':'+String(until%60).padStart(2,'0')+' 后':state?.remaining+' 小节后';
      setText($('u-selected'),!hover&&!cfg.enabled?'Classic Techno':profile.name+' · '+profile.cn);
      setText($('u-about'),hover?profile.description:!cfg.enabled?'选择卡片即可切入一个 Techno 分支。':blending?tags.fusion[1]:profile.description);
      const gauge=$('u-gauge');
      gauge.hidden=!state?.next;
      if(state?.next)gauge.firstChild.style.width=state.progress*100+'%';
      $('u-next').hidden=!automatic;
      const label=!engaged&&!pending?'点击任意分支切到 Techno':!state?'原版编曲':e.loop!==null?'已冻结 · 循环当前小节':
        waiting?'下一小节切换':blending?Object.keys(amounts).length+' 个分支 · '+Math.round(state.bpm)+' BPM':
        state.next?(state.blend>0?'过渡中':waitLabel)+' → '+title(state.next):'锁定分支 · 自动演化';
      setText($('u-label'),label);
    }
    function refresh(){
      $('u-bars').value=config().bars;$('u-time').value=config().minutes;
      if(config().mode==='fusion')rebuild();
      draw();
    }
    return {refresh,draw,setTempo};
  }
  window.bindUniverse=bindUniverse;
})();
