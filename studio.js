(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=q=>[...document.querySelectorAll(q)];
  const {effects,dna,names,normal,modes,variant,Taste}=RaveIdeas;
  const {styles}=RaveArrangement;
  const tracks=[...RaveEngine.lanes,'pad','fx'];
  const label=['Kick','Clap','Hi-Hat','Perc','Bass','Lead','Pad','FX'];
  const song=id=>styles.find(g=>g.id===id);
  const pct=v=>Math.round(v*100);
  const clamp=x=>Math.min(1,Math.max(0,x));
  const copy=structuredClone;
  function read(key,def){
    try{return JSON.parse(localStorage.getItem('rave-'+key))??def}catch{return def}
  }
  function write(key,data){
    try{localStorage.setItem('rave-'+key,JSON.stringify(data));return true}catch{return false}
  }
  function option(id,name,key){$(id).add(new Option(name,key))}
  function link(a,blob,name){
    if(a.href.startsWith('blob:'))URL.revokeObjectURL(a.href);
    a.href=URL.createObjectURL(blob);
    a.download=name;a.hidden=false;
  }
  function validBar(b){return Number.isInteger(b)&&b>=0&&b<1e8}
  // Only allow known scalar controls, lanes and positions into the engine.
  function clean(project){
    if(project?.version!==2||!project.sound||!song(project.sound.style))throw Error();
    const q=project.sound, sound=RaveIdeas.init();
    sound.seed=q.seed>>>0&0xffffff;
    sound.style=q.style;
    sound.techno=Techno.clean(q.techno);
    sound.bpm=Math.max(60,Math.min(210,Math.round(+q.bpm)||132));
    if(Number.isInteger(q.tonic)&&q.tonic>=28&&q.tonic<=33)sound.tonic=q.tonic;
    if(Object.hasOwn(modes,q.mode))sound.mode=q.mode;
    if([30,60,120].includes(q.journey))sound.journey=q.journey;
    if([...$('timbre').options].some(o=>o.value===q.timbre))sound.timbre=q.timbre;
    for(const k of normal){
      if(Number.isFinite(q[k]))sound[k]=clamp(q[k]);
      const shape=q.curves?.[k];
      if(Array.isArray(shape)&&shape.length===16&&shape.every(Number.isFinite))
        sound.curves[k]=shape.map(clamp);
    }
    for(const k of tracks)if(Number.isFinite(q.levels?.[k]))sound.levels[k]=clamp(q.levels[k]);
    const pins={};
    for(const [k,val] of Object.entries(project.pins||{})){
      if(/^(kick|clap|hat|perc|bass|lead):([0-9]|1[0-5])$/.test(k)&&typeof val==='boolean')pins[k]=val;
    }
    const bar=validBar(project.bar)?project.bar:0;
    const cue=project.cue;
    const safeCue=validBar(cue?.start)&&Array.isArray(cue?.parts)&&cue.parts.length<=3&&cue.parts.every(a=>
      Array.isArray(a)&&a.length===2&&['Groove','Break','Build','Drop'].includes(a[0])&&[4,8].includes(a[1]));
    const journeyTime=Number.isFinite(project.journeyTime)?Math.max(0,project.journeyTime)%(sound.journey*60):0;
    return {sound,pins,bar,journeyTime,cue:safeCue?cue:null,loop:!!project.loop,scene:project.scene,
      palette:[0,1,2,3].includes(project.palette)?project.palette:0,
      mutes:tracks.filter(k=>Array.isArray(project.mutes)&&project.mutes.includes(k))};
  }
  window.bindStudio=function(api){
    const {settings:s,engine:e,controls,view,notify,refresh,songInfo,updatePlay,run,slug,clock,seed}=api;
    let tab=Techno.active(s)?'universe':'live',stage,externalView,video,videoTimer,ramp;
    const sliderMap=[],mixButtons=[],past=[],future=[];
    const capture=()=>copy({version:2,sound:s,pins:e.pins,mutes:[...e.mutes],bar:e.current.bar,loop:e.loop!==null,
      cue:e.cue,scene:view.scene,palette:api.palette(),journeyTime:e.journeyTime()});
    const syncHistory=()=>{$('undo').disabled=!past.length;$('redo').disabled=!future.length};
    function checkpoint(){
      const data=capture();
      if(JSON.stringify(past.at(-1))===JSON.stringify(data))return;
      past.push(data);if(past.length>80)past.shift();
      future.length=0;syncHistory();
    }
    function recall(data,seek=true){
      const p=clean(data);
      ramp=null;
      e.cancelMix();
      Object.assign(s,p.sound);
      e.mutes=new Set(p.mutes);
      e.pins=p.pins;
      if(seek)e.restart(p.bar,0,p);
      else {e.loop=p.loop?e.current.bar:null;e.cue=p.cue}
      lastStyle=s.style;
      view.setScene(p.scene);
      api.setPalette(p.palette);
      e.invalidate();sync();
    }
    function history(src,dst){
      if(!src.length)return;
      dst.push(capture());recall(src.pop(),false);syncHistory();
    }
    $('undo').onclick=()=>history(past,future);
    $('redo').onclick=()=>history(future,past);
    document.addEventListener('keydown',ev=>{
      if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'&&!ev.target.matches('input,textarea')){
        ev.preventDefault();$(ev.shiftKey?'redo':'undo').click();
      }
      if(ev.target.matches('.knob')&&ev.key.startsWith('Arrow')&&!ev.repeat)checkpoint();
    });
    document.addEventListener('pointerdown',ev=>{
      if(ev.target.closest('.knob,.cell,.lane>button,#auto,#clear,#reset,#bpm,#minus,#plus,#scene,#world,#timbre,#effects,#strips,#dna,#flat,#unity,#modes,#journey,#curve,#curveOff,#rise,#wave,#freeze,[data-cue]'))checkpoint();
    },true);

    function show(id){
      tab=id;
      all('.page').forEach(el=>el.hidden=el.id!==id);
      all('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===id));
      if(id==='library')list();
      sync();
    }
    for(const b of all('[data-tab]'))b.onclick=()=>show(b.dataset.tab);
    for(const scene of RaveView.scenes)option('world',scene.cn,scene.id);
    $('world').onchange=()=>{view.setScene($('world').value)};
    const sceneDefaults={techno:'blackhole',house:'ocean',psy:'fractal',dubstep:'glitch',hard:'industrial',dnb:'tunnel'};
    function sceneFor(style){view.setScene(sceneDefaults[style]);$('world').value=view.scene}
    let lastStyle=s.style;
    function switchTo(next){
      checkpoint();ramp=null;
      if(e.playing){
        e.prepare(copy(next),true);
        $('deckB').value=next.style;
        mixUI();
      }else{
        e.cancelMix();Object.assign(s,next);
        e.restart();
        sync();
      }
    }
    const universe=bindUniverse({...api,switchTo,sync,checkpoint});
    e.onMix=()=>sync();
    function sync(){
      if(lastStyle!==s.style){lastStyle=s.style;sceneFor(s.style)}
      $('world').value=view.scene;
      songInfo();updatePlay();syncHistory();
      for(const k in controls)controls[k](pct(s[k]));
      $('timbre').value=s.timbre;
      $('journey').value=s.journey;
      for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===s.mode);
      $('modeInfo').textContent=modes[s.mode][1];
      for(const fn of sliderMap)fn();
      updateTracks();mixUI();drawCurve();refresh();universe.refresh();indicators();
    }
    function change(key,v){
      if(!normal.includes(key))return;
      s[key]=clamp(v);
      if(controls[key])controls[key](pct(v));
      for(const fn of sliderMap)fn();
      if(e.target)e.target[key]=s[key];
      e.invalidate();
    }
    for(const [area,n] of [['effects',effects],['dna',dna]]){
      for(const [key,name] of Object.entries(n)){
        const lab=document.createElement('label');
        lab.innerHTML=name+'<output></output><input type="range" min="0" max="100" aria-label="'+name+'">';
        const r=lab.lastChild;
        r.oninput=()=>change(key,+r.value/100);
        r.ondblclick=()=>change(key,.5);
        sliderMap.push(()=>{lab.querySelector('output').value=r.value=pct(s[key])});
        $(area).append(lab);
      }
    }
    $('timbre').onchange=()=>{s.timbre=$('timbre').value;if(e.target)e.target.timbre=s.timbre};
    $('flat').onclick=()=>{for(const k in effects)change(k,.5);s.timbre='auto';sync()};
    for(const [i,k] of tracks.entries()){
      const strip=document.createElement('div');
      strip.className='strip';
      strip.innerHTML='<output></output><input type="range" min="0" max="100" aria-label="'+label[i]+' 电平"><button title="静音 '+label[i]+'">'+label[i]+'</button>';
      const [out,r,b]=strip.children;
      r.oninput=()=>{
        s.levels[k]=+r.value/100;out.value=r.value;
        if(e.target)e.target.levels[k]=s.levels[k];
      };
      b.onclick=()=>{if(e.mutes.has(k))e.mutes.delete(k);else e.mutes.add(k);refresh();updateTracks()};
      mixButtons.push(()=>{out.value=r.value=pct(s.levels[k]??1);b.setAttribute('aria-pressed',e.mutes.has(k))});
      $('strips').append(strip);
    }
    function updateTracks(){mixButtons.forEach(fn=>fn())}
    $('unity').onclick=()=>{s.levels={};if(e.target)e.target.levels={};e.mutes.clear();sync()};
    const meter=new Float32Array(1024);
    function measure(){
      e.analyser.getFloatTimeDomainData(meter);
      let sum=0,peak=0;
      for(const x of meter){sum+=x*x;peak=Math.max(peak,Math.abs(x))}
      const dB=x=>20*Math.log10(Math.max(.00001,x));
      const rms=dB(Math.sqrt(sum/meter.length));
      $('rms').value=rms;
      $('db').textContent=rms.toFixed(1)+' dBFS';
      $('peak').textContent=dB(peak).toFixed(1)+' dBFS';
    }

    // Stage controls and tempo-synced A/B performance.
    const pitches=['E','F','F♯','G','G♯','A'];
    function tuning(a){return Math.round(Techno.tempo(a,e.current.bar,Math.max(0,e.current.step)))+' BPM  ·  '+pitches[RaveEngine.root(a)-28]}
    function mixUI(){
      const point=Techno.at(s,e.current.bar);
      $('deckA').textContent=point?Techno.find(point.id).name+' Techno':song(s.style).name;
      $('keyA').textContent=tuning(s);
      $('keyB').textContent=e.target?tuning(e.target)+'  ·  SYNC':'待装载';
      $('cross').value=pct(e.cross);
      $('mixState').textContent=e.mix?'自动过渡 '+pct(e.cross)+'%':e.target?'速度与主音已同步':'选择 B 盘风格，移动推子或自动过渡';
      $('promote').disabled=$('cancel').disabled=!e.target;
      $('blend').disabled=!!e.mix;
    }
    for(const g of styles)option('deckB',g.name,g.id);
    $('deckB').value='psy';
    function prepare(){
      const g=song($('deckB').value);
      e.prepare({...copy(s),style:g.id,bpm:g.bpm,seed:seed()});
      mixUI();
    }
    $('deckB').onchange=prepare;
    $('mixbars').onchange=()=>e.mixBars=+$('mixbars').value;
    $('cross').oninput=ev=>{
      const v=+ev.target.value/100;
      if(!e.target)prepare();
      e.mix=null;e.setCross(v);mixUI();
    };
    $('blend').onclick=()=>{
      checkpoint();
      if(!e.target)prepare();
      e.blend();
      if(!e.playing)run(()=>e.start());
      mixUI();
    };
    $('cancel').onclick=()=>{e.cancelMix();mixUI();indicators()};
    $('promote').onclick=()=>{checkpoint();e.promote()};
    $('sweep').oninput=ev=>e.setSweep(+ev.target.value/100);
    $('neutral').onclick=()=>{$('sweep').value=0;e.setSweep(0)};
    for(const b of all('[data-cue]')){
      b.onclick=()=>{
        e.cueSection(b.dataset.cue);
        if(!e.playing)run(()=>e.start());
        refresh();indicators();
      };
    }
    $('freeze').onclick=()=>{$('auto').click();indicators()};
    $('auto').addEventListener('click',indicators);
    function mutate(){
      checkpoint();Object.assign(s,variant(s));e.invalidate();sync();notify('已保留主题并变异参数');
    }
    $('mutate').onclick=$('vary').onclick=mutate;
    function indicators(){
      $('freeze').classList.toggle('on',e.loop!==null);
      all('[data-cue]').forEach(b=>b.classList.toggle('on',e.pending===b.dataset.cue||
        (b.dataset.cue==='Chaos'&&!!e.chaos)||(b.dataset.cue==='Repeat'&&!!e.repeat)));
      const v=e.mix?'→ '+song(e.target.style).name+'  ·  '+pct(e.cross)+'%':
        e.pending?'下一小节 · '+e.pending:e.repeat?'BEAT REPEAT':e.chaos?'CHAOS':e.loop!==null?'FREEZE':ramp?'渐变中 · '+clock(Math.max(0,ramp.end-e.elapsed)):'';
      if($('cueState').textContent!==v)$('cueState').textContent=v;
      $('cueState').hidden=!v;
      universe.draw();
      if(document.activeElement!==$('bpm')){
        const liveTempo=e.playing&&(e.mix||Techno.active(s)&&s.techno.follow);
        const tempo=Math.round(e.externalBpm||(liveTempo?(e.current.bpm||e.clockBpm):Techno.tempo(s,e.current.bar,Math.max(0,e.current.step))));
        if(+$('bpm').value!==tempo)$('bpm').value=tempo;
      }
      if(tab==='dj')mixUI();
    }

    for(const [key,[title]] of Object.entries(modes)){
      const b=document.createElement('button');
      b.dataset.mode=key;
      b.innerHTML=title+' <small>'+key.toUpperCase()+'</small>';
      b.onclick=()=>{s.mode=key;e.cue=null;e.invalidate();sync()};
      $('modes').append(b);
    }
    $('journey').onchange=()=>{s.journey=+$('journey').value;s.mode='journey';sync()};
    for(const k of ['cutoff','reverb','energy','delay','darkness','resonance','distortion','width','acid','sidechain','density'])option('automate',names[k],k);
    const curve=$('curve');
    curve.innerHTML='<div></div>'.repeat(16);
    function drawCurve(){
      const k=$('automate').value,series=s.curves[k];
      curve.classList.toggle('active',!!series);
      [...curve.children].forEach((el,i)=>{
        const value=pct(series?series[i]:s[k]);
        el.style.setProperty('--height',Math.max(3,value)+'%');el.title='第 '+(i+1)+' 拍 · '+value+'%';
      });
      $('curveInfo').textContent=series?'已启用 · '+names[k]+' · 每四小节循环':'拖动画出四小节的变化，每格一拍。';
      e.invalidate();
    }
    function curveEdit(event){
      const box=curve.getBoundingClientRect(),key=$('automate').value;
      const i=Math.min(15,Math.floor(clamp((event.clientX-box.left)/box.width)*16));
      const values=s.curves[key]??=Array(16).fill(s[key]);
      values[i]=clamp(1-(event.clientY-box.top)/box.height);
      drawCurve();
    }
    curve.onpointerdown=ev=>{curve.setPointerCapture(ev.pointerId);curveEdit(ev)};
    curve.onpointermove=ev=>{if(curve.hasPointerCapture(ev.pointerId))curveEdit(ev)};
    $('automate').onchange=drawCurve;
    $('curveOff').onclick=()=>{delete s.curves[$('automate').value];drawCurve()};
    $('rise').onclick=()=>{s.curves[$('automate').value]=Array.from({length:16},(_,i)=>.15+.8*i/15);drawCurve()};
    $('wave').onclick=()=>{s.curves[$('automate').value]=Array.from({length:16},(_,i)=>.5+.4*Math.sin(i*Math.PI/8));drawCurve()};

    // Local preference learning and interpolation between two captured sounds.
    const parents={};
    for(const key of ['A','B'])$('parent'+key).onclick=()=>{
      parents[key]=copy(s);$('parentText'+key).textContent=song(s.style).name+' #'+slug();
    };
    $('breed').onclick=()=>{
      if(!parents.A||!parents.B){notify('先分别捕获 A、B 两组参数');return}
      const t=+$('ratio').value/100,a=parents.A,b=parents.B;
      const child=copy(t<.5?a:b);
      for(const k of normal)child[k]=a[k]*(1-t)+b[k]*t;
      child.bpm=Math.round(a.bpm*(1-t)+b.bpm*t);
      child.seed=t===0?a.seed:t===1?b.seed:seed();
      switchTo(child);
    };
    let taste=new Taste(read('ratings',null));
    function ratings(){
      $('feedback').textContent='已评价 '+taste.n+' 次';
      write('ratings',taste);
    }
    ratings();
    for(const key of ['like','dislike'])$(key).onclick=()=>{
      taste.rate(s,key==='like');ratings();
      if(key==='dislike')switchTo(taste.propose(s));
      else notify('已记住当前音色与节奏偏好');
    };
    $('recommend').onclick=()=>switchTo(taste.propose(s));
    $('forget').onclick=()=>{taste=new Taste();ratings()};

    // Parse locally by default. AI mode only uses an already available browser model.
    for(const ex of ['探索 Techno，每 8 小节切换','锁定 Dub Techno','135 BPM 柏林工业 Techno，加入 Acid Bass','再黑暗一点，减少鼓点','空灵的 Melodic House','十分钟内逐渐达到高潮']){
      const b=document.createElement('button');b.textContent=ex;
      b.onclick=()=>{$('prompt').value=ex;$('prompt').focus()};
      $('examples').append(b);
    }
    $('prompt').onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing)$('send').click()};
    $('send').onclick=async()=>{
      const text=$('prompt').value.trim();
      if(!text){$('prompt').focus();return}
      $('send').disabled=true;
      $('parsed').textContent='解析中…';
      try{
        const bpm=Math.round(Techno.tempo(s,e.current.bar,Math.max(0,e.current.step)));
        const {patch,cue,seconds,fallback}=await RaveIdeas.parse(text,{...s,bpm},$('assistant').value==='model');
        const techno=Techno.parseCommand(text,s,patch,e.current.bar,e);
        const result=Object.entries(patch).map(([k,v])=>normal.includes(k)?names[k]+' '+pct(v):k==='bpm'?v+' BPM':song(v)?.name??v);
        if(techno){
          const point=TechnoPath.at({...s,...patch,techno},Math.max(e.current.bar,techno.start));
          result.push('Techno · '+techno.mode.toUpperCase()+' · '+Techno.find(point.id).name);
          patch.techno=techno;
        }
        if(cue)result.push(cue);
        if(!result.length){$('parsed').textContent='没有识别到可调参数，请试试上方示例。';return}
        checkpoint();
        if(seconds&&cue==='Drop'){
          patch.energy??=.98;patch.density??=.91;patch.cutoff??=.95;
        }
        ramp=null;
        if(/下一次\s*drop/i.test(text)&&/猛烈|激烈|强|重|炸裂/i.test(text)){
          e.boostDrop=true;
          $('parsed').textContent='已安排下一段 Drop 增强力度、失真和亮度。';
          if(!e.playing)await run(()=>e.start());
          return;
        }
        if(patch.style&&s.style!==patch.style){
          const next={...s,...patch};
          if(e.playing){e.prepare(next,true);$('deckB').value=patch.style}
          else Object.assign(s,next);
        }else if(seconds){
          const vals=Object.keys(patch).filter(k=>normal.includes(k)||k==='bpm');
          ramp={start:e.elapsed,end:e.elapsed+seconds,keys:vals,base:copy(s),patch,cue};
        }else Object.assign(s,patch);
        e.invalidate();
        if(cue&&!ramp)e.cueSection(cue);
        if(!e.playing)await run(()=>e.start());
        sync();
        $('parsed').textContent=(fallback?'设备模型未就绪，已用离线指令。':'')+(ramp?seconds+' 秒渐变 · ':'')+result.join(' · ');
      }finally{$('send').disabled=false}
    };
    function updateRamp(){
      if(!ramp)return;
      const f=clamp((e.elapsed-ramp.start)/(ramp.end-ramp.start));
      for(const k of ramp.keys){
        const n=ramp.base[k]+(ramp.patch[k]-ramp.base[k])*f;
        s[k]=k==='bpm'?Math.round(n):n;
      }
      e.invalidate();
      if(f>=1){
        Object.assign(s,ramp.patch);if(ramp.cue)e.cueSection(ramp.cue);
        ramp=null;sync();
      }
    }

    // Versioned snapshots and portable project files.
    let versions=read('projects',[]),favorites=false;
    function list(){
      const box=$('versions');box.replaceChildren();
      for(const data of versions){
        if(favorites&&!data.favorite)continue;
        const row=document.createElement('div');row.className='version';
        row.innerHTML='<div><b></b><small></small></div><button class="btn">载入</button><button class="remove">移除</button>';
        row.querySelector('b').textContent=(data.favorite?'★ ':'')+data.name;
        row.querySelector('small').textContent=new Date(data.saved).toLocaleString('zh-CN')+' · '+data.sound.bpm+' BPM · 第 '+(data.bar+1)+' 小节';
        row.querySelector('.btn').onclick=()=>{checkpoint();recall(data);$('projectName').value=data.name;notify('已载入 '+data.name)};
        row.querySelector('.remove').onclick=ev=>{
          const b=ev.currentTarget;
          if(b.textContent==='移除'){b.textContent='确认移除';setTimeout(()=>b.textContent='移除',2600);return}
          versions=versions.filter(p=>p!==data);write('projects',versions);list();
        };
        box.append(row);
      }
      if(!box.children.length)box.textContent=favorites?'还没有收藏的小节。':'保存工程后，每次保存的版本都会出现在这里。';
    }
    function project(favorite=false){
      const data=capture();
      data.favorite=favorite;
      if(favorite)data.loop=true;
      data.saved=Date.now();
      const universeName=Techno.active(s)?Techno.find(Techno.at(s,e.current.bar).id).name+' Techno':null;
      data.name=$('projectName').value.trim()||(universeName||song(s.style).name)+' #'+slug();
      return data;
    }
    function save(fav){
      versions.unshift(project(fav));
      if(!write('projects',versions))notify('浏览器存储不可用，请导出 JSON 文件备份');
      else notify(fav?'已收藏当前小节':'已保存工程版本');
      list();
    }
    $('save').onclick=()=>save(false);
    $('fav').onclick=()=>save(true);
    $('favorites').onclick=()=>{favorites=!favorites;$('favorites').setAttribute('aria-pressed',favorites);list()};
    function download(blob,name){
      const a=document.createElement('a');link(a,blob,name);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    $('saveFile').onclick=()=>download(new Blob([JSON.stringify(project(),null,2)],{type:'application/json'}),'Rave-'+slug()+'.json');
    $('readFile').onclick=()=>$('file').click();
    $('file').onchange=async()=>{
      const file=$('file').files[0];
      if(!file)return;
      try{
        if(file.size>2e6)throw Error();
        const data=JSON.parse(await file.text());
        checkpoint();recall(data);$('projectName').value=String(data.name||'').slice(0,52);notify('已导入工程');
      }catch{notify('无法载入，请选择有效的 INFINITE RAVE 工程 JSON')}
      finally{$('file').value=''}
    };

    // Bounce, retrospective audio, and VJ monitoring.
    const output=$('publish');
    function bufferInfo(){
      const n=Math.floor(e.buffer?.seconds||0);
      $('available').textContent=Math.min(n,60);
      for(const b of all('[data-last]'))b.disabled=!n;
    }
    $('output').onclick=()=>{bufferInfo();output.showModal()};
    for(const b of all('[data-last]'))b.onclick=()=>{
      const file=e.buffer?.snapshot(+b.dataset.last);
      if(file)download(file,'Rave-'+slug()+'-last-'+Math.round((file.size-44)/4/e.ctx.sampleRate)+'s.wav');
    };
    $('format').onchange=()=>$('bits').disabled=$('format').value==='midi';
    let controller;
    $('abort').onclick=()=>controller?.abort();
    $('render').onclick=async()=>{
      const opt=copy(s),bar=e.current.bar,type=$('format').value,bars=+$('bars').value;
      for(const lane of e.mutes)opt.levels[lane]=0;
      const ext=type==='stems'?'zip':type==='midi'?'mid':'wav';
      const name='Rave-'+slug()+'-'+type+'-'+bars+'.'+ext;
      const pins=copy(e.pins),cue=copy(e.cue);
      let time=e.journeyTime();
      const pattern=index=>{
        const options=opt.mode==='journey'?{...opt,journeyProgress:(time/(opt.journey*60))%1}:opt;
        const result=RaveEngine.buildPattern(options,index,pins,cue);
        time+=result.tempos?result.tempos.reduce((sum,b)=>sum+15/b,0):240/opt.bpm;
        return result;
      };
      controller=new AbortController();
      $('render').disabled=true;
      $('abort').hidden=false;
      $('rendered').hidden=true;
      try{
        const blob=await RaveExport.render({settings:opt,bar,bars,bits:+$('bits').value,type,pattern,
          progress:v=>$('renderInfo').textContent=pct(v)+'%',signal:controller.signal});
        link($('rendered'),blob,name);
        $('renderInfo').textContent=ext.toUpperCase()+' · '+(blob.size/1048576).toFixed(2)+' MB';
      }catch(err){
        $('renderInfo').textContent=err.name==='AbortError'?'已取消':'渲染失败，请缩短长度重试';
        if(err.name!=='AbortError')console.error(err);
      }finally{
        controller=null;$('render').disabled=false;$('abort').hidden=true;
      }
    };
    if(!RaveExport.videoSupported()){
      $('video').disabled=true;
      $('videoInfo').textContent='此浏览器不支持视频录制，建议使用 Chrome。';
    }
    async function stopVideo(){
      if(!video)return;
      const take=video;video=null;clearTimeout(videoTimer);
      $('video').disabled=true;
      try{
        const file=await take.stop();
        link($('movie'),file,'Rave-'+slug()+'.'+take.extension);
        $('videoInfo').textContent='录制完成 · '+(file.size/1048576).toFixed(2)+' MB';
      }catch(err){$('videoInfo').textContent=err.message}
      finally{
        view.unlockSize?.();
        $('video').disabled=false;$('video').textContent='录制音画';
        $('output').classList.remove('active');$('output').querySelector('span').textContent='导出';
      }
    }
    $('video').onclick=async()=>{
      if(video){await stopVideo();return}
      try{
        if(!e.playing)await run(()=>e.start());
        if(!e.playing)throw Error('请先播放');
        view.lockSize?.();view.dirty=true;
        video=RaveExport.video(view.canvas,e.ctx,e.master);
        $('movie').hidden=true;
        $('output').classList.add('active');$('output').querySelector('span').textContent='录制中';
        $('video').textContent='停止录制';
        $('videoInfo').textContent='正在录制实时画面与声音，最长 10 分钟。录制时请保持页面在前台。';
        videoTimer=setTimeout(async()=>{await stopVideo();notify('视频录制已结束，请在导出面板下载')},600000);
        output.close();notify('已开始录制音画，再次打开导出面板停止');
      }catch(err){view.unlockSize?.();$('videoInfo').textContent=err.message}
    };
    $('screen').onclick=()=>{
      if(stage&&!stage.closed){stage.focus();return}
      stage=window.open('','_blank','popup,width=1120,height=630');
      if(!stage){$('videoInfo').textContent='请允许此页面打开独立窗口。';return}
      const doc=stage.document,c=doc.createElement('canvas');
      doc.title='INFINITE RAVE · Visual Output';
      doc.body.style='margin:0;background:#050506;overflow:hidden';
      c.style='display:block;width:100vw;height:100vh';
      doc.body.append(c);
      externalView=new RaveView(c);externalView.setScene(view.scene);
      doc.ondblclick=()=>doc.fullscreenElement?doc.exitFullscreen():doc.documentElement.requestFullscreen?.();
      view.dirty=true;
      output.close();
    };
    window.addEventListener('pagehide',()=>{if(stage&&!stage.closed)stage.close()});
    function paint(now,high,color){
      if(externalView){
        if(stage.closed){externalView.dispose();externalView=null;stage=null;return}
        if(externalView.scene!==view.scene)externalView.setScene(view.scene);
        externalView.kick=view.kick;
        externalView.dirty ||= !e.playing||externalView.tint!==color;
        externalView.tint=color;
        externalView.boost=view.boost;
        externalView.lastElapsed=view.lastElapsed;
        externalView.draw(now,e.playing,e.elapsed,high,color,e.signals);
      }
    }
    window.bindRaveMidi?.({...api,change});
    setInterval(()=>{
      if(e.playing){
        indicators();
        if(tab==='mixer')measure();
        if(ramp)updateRamp();
      }
      if(!e.playing&&video)stopVideo().then(()=>notify('演奏已暂停，视频已结束，请在导出面板下载'));
      if(output.open)bufferInfo();
      if(externalView?.dirty)view.dirty=true;
    },120);
    show(tab);
    return {sync,switchTo,show,paint,setTempo:universe.setTempo};
  };
})();
