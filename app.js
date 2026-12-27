(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {styles} = RaveArrangement;
  const defaults = { energy: .78, darkness: .62, density: .68 };
  const params = new URLSearchParams(location.hash.slice(1));
  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] & 0xffffff;
  const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
  const startStyle = styles.find(s=>s.id===params.get('style')) || styles[0];
  const settings = {style:startStyle.id, bpm:startStyle.bpm, ...RaveIdeas.init(), seed:seed()};
  if (/^[0-9a-f]{6}$/i.test(params.get('seed'))) {
    settings.seed = parseInt(params.get('seed'),16);
    for (const key of ['bpm',...Object.keys(defaults)]) {
      if (params.has(key) && Number.isFinite(+params.get(key))) {
        const val=+params.get(key);
        settings[key] = key==='bpm' ? clamp(Math.round(val),60,210) : clamp(val,0,1);
      }
    }
  }
  for(const k of RaveIdeas.normal){
    if(params.has(k)&&Number.isFinite(+params.get(k)))settings[k]=clamp(+params.get(k),0,1);
  }
  if(Object.hasOwn(RaveIdeas.modes,params.get('mode')))settings.mode=params.get('mode');
  if([30,60,120].includes(+params.get('journey')))settings.journey=+params.get('journey');
  if(+params.get('tonic')>=28&&+params.get('tonic')<=33)settings.tonic=Math.round(+params.get('tonic'));
  if([...$('timbre').options].some(o=>o.value===params.get('timbre')))settings.timbre=params.get('timbre');
  settings.techno=Techno.parse(params);
  if(Techno.active(settings)&&settings.techno.follow)settings.bpm=Math.round(Techno.tempo(settings,0));
  const engine = new RaveEngine(settings);
  const view = new RaveView($('land'));
  const pad = n => String(Math.floor(n)).padStart(2,'0');
  const clock = n => pad(n/3600)+':'+pad(n/60%60)+':'+pad(n%60);
  const slug = () => settings.seed.toString(16).padStart(6,'0').toUpperCase();
  const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const setIcon = (id,name,title) => {
    $(id).querySelector('use').setAttribute('href','#i-'+name);
    $(id).title=title;
    $(id).setAttribute('aria-label',title);
  };
  let toastTimer;
  engine.onDevice=notify;
  function notify(message){
    $('toast').textContent=message;
    $('toast').hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$('toast').hidden=true,2250);
  }
  const colors = ['#c0fb59','#b99aff','#5ee9ff','#ff9962'];
  let palette=0, color;
  function repaint(){
    const hex=colors[palette];
    document.documentElement.style.setProperty('--accent',hex);
    color=hex.slice(1).match(/../g).map(h=>parseInt(h,16)/255);
    view.dirty=true;
  }
  $('scene').onclick=()=>{palette=(palette+1)%colors.length;repaint()};
  const deck=$('deck');
  function fullscreenState(){
    const full=!!document.fullscreenElement||deck.classList.contains('expand');
    setIcon('full',full?'exit':'full',full?'退出沉浸模式 (F)':'沉浸模式 (F)');
  }
  $('full').onclick=async()=>{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(deck.requestFullscreen && !deck.classList.contains('expand')){
      try {await deck.requestFullscreen()} catch {deck.classList.add('expand')}
    }else deck.classList.toggle('expand');
    fullscreenState();
  };
  document.addEventListener('fullscreenchange',fullscreenState);
  $('help').onclick=()=>$('guide').showModal();
  document.querySelectorAll('dialog').forEach(dialog=>{
    dialog.querySelector('.close').onclick=()=>dialog.close();
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    };
  });
  $('seed').onclick=async()=>{
    const url=new URL(location.href);
    const {curves,levels,...sound}=settings;
    url.hash=new URLSearchParams({...sound,techno:Techno.shared(settings.techno),seed:slug()}).toString();
    try{
      await navigator.clipboard.writeText(url.href);
      notify(location.protocol==='file:'?'已复制本机链接，打开即可重现起始参数':'已复制生成参数链接');
    }catch{window.prompt('复制起始参数链接',url.href)}
  };

  // Each icon is a small waveform for its genre.
  const glyphs=[
    'M2 13h2v-4h3v8h3V5h3v16h3V8h3v10h3V6h3v7h3',
    'M2 13Q5 -2 9 13T16 13T23 13T30 13M2 13Q5 28 9 13T16 13T23 13T30 13',
    'M2 14h5l3-8 2 14 4-18 1 22 4-17 2 10 2-6 2 3h3',
    'M2 13h3l2-5 3 10 2-6 3 5 2-13 3 17 3-12 2 7 2-3h3',
    'M2 15q5-17 14-2Q24 26 30 9M2 19q5-17 14-2Q24 30 30 13M2 11q5-17 14-2Q24 22 30 5',
    'M2 10v6m4-11v16m4-14v12m4-9v6m5-12v18m4-15v12m4-9v6m4-7v8'
  ];
  const styleButtons=styles.map((s,i)=>{
    const b=document.createElement('button');
    b.innerHTML='<svg viewBox="0 0 32 26" aria-hidden="true"><path d="'+glyphs[i]+'"/></svg>'+s.name;
    b.onclick=()=>{
      if(s.id==='techno')studio.show('universe');
      else if(!$('universe').hidden)studio.show('live');
      if(settings.style===s.id){engine.cancelMix();studio.sync();return}
      studio.switchTo({...settings,style:s.id,bpm:s.bpm});
    };
    $('styles').append(b);
    return b;
  });
  function songInfo(){
    const name=styles.find(s=>s.id===settings.style).name;
    $('genre').textContent=name.toUpperCase();
    $('genre').parentElement.classList.toggle('long',name.length>=10);
    $('seedval').textContent='#'+slug();
    $('bpm').value=settings.bpm;
    styleButtons.forEach((b,i)=>b.setAttribute('aria-pressed',styles[i].id===settings.style));
  }
  function resetEdits(){
    engine.mutes.clear();engine.pins={};engine.invalidate();
    refresh();
  }
  $('shuffle').onclick=()=>studio.switchTo({...settings,seed:seed()});
  $('restart').onclick=()=>{engine.restart();studio.sync()};
  function tempo(value){
    if(value!==''&&Number.isFinite(+value))studio.setTempo(clamp(Math.round(+value),60,210));
    else $('bpm').value=Math.round(Techno.tempo(settings,engine.current.bar,Math.max(0,engine.current.step)));
  }
  $('bpm').onchange=e=>tempo(e.target.value);
  $('bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
  $('bpm').onfocus=e=>e.target.select();
  for (const [id,delta] of [['minus',-1],['plus',1]]){
    let delay,repeat;
    const stop=()=>{clearTimeout(delay);clearInterval(repeat)};
    $(id).onclick=e=>tempo(+$('bpm').value+delta*(e.shiftKey?5:1));
    $(id).onpointerdown=e=>{
      stop();$(id).setPointerCapture(e.pointerId);
      delay=setTimeout(()=>repeat=setInterval(()=>tempo(+$('bpm').value+delta),85),370);
    };
    $(id).onlostpointercapture=stop;
  }

  const controls={};
  const polar=(r,deg)=>{
    const rad=deg*Math.PI/180;
    return [60+r*Math.sin(rad),60-r*Math.cos(rad)].join(' ');
  };
  let ticks='';
  for(let i=0;i<=40;i++){
    const angle=-136+272*i/40;
    ticks+='<path d="M'+polar(i%5?55:52,angle)+' L'+polar(58,angle)+'"/>';
  }
  for(const [key,cn] of [['energy','能量'],['darkness','暗度'],['density','密度']]){
    const p=document.createElement('div');
    p.className='param';
    p.innerHTML='<div class="knob" role="slider" tabindex="0" aria-label="'+cn+'" aria-valuemin="0" aria-valuemax="100" title="上下拖动调节，双击复位">'+
      '<svg viewBox="0 0 120 120" aria-hidden="true"><g stroke="#696c71" stroke-width="1.3">'+ticks+'</g>'+
      '<g fill="none" stroke-width="4.5" stroke-linecap="round"><path stroke="#393b3f" d="M'+polar(46,-136)+' A46 46 0 1 1 '+polar(46,136)+'"/>'+
      '<path class="arc" stroke="var(--accent)" pathLength="100" d="M'+polar(46,-136)+' A46 46 0 1 1 '+polar(46,136)+'"/></g></svg>'+
      '<div class="dial"><b></b></div></div><label>'+cn+'</label><small>'+key.toUpperCase()+'</small>';
    $('knobs').append(p);
    const el=p.firstChild;
    const apply=controls[key]=v=>{
      const value=clamp(Math.round(v),0,100);
      settings[key]=value/100;
      el.setAttribute('aria-valuenow',value);
      el.style.setProperty('--angle',(-136+value*2.72)+'deg');
      el.querySelector('b').textContent=value;
      el.querySelector('.arc').setAttribute('stroke-dasharray',value+' 100');
      engine.invalidate();
    };
    apply(settings[key]*100);
    let start;
    el.onpointerdown=e=>{
      if(e.button!==0)return;
      el.setPointerCapture(e.pointerId);
      start={val:settings[key]*100,x:e.clientX,y:e.clientY};
    };
    el.onpointermove=e=>{
      if(start&&el.hasPointerCapture(e.pointerId))apply(start.val+(start.y-e.clientY+e.clientX-start.x)*.7);
    };
    el.onlostpointercapture=()=>start=null;
    el.ondblclick=()=>apply(defaults[key]*100);
    el.onkeydown=e=>{
      const d=e.shiftKey?10:1;
      const delta={ArrowLeft:-d,ArrowDown:-d,ArrowUp:d,ArrowRight:d,Home:-100,End:100}[e.key];
      if(delta){e.preventDefault();apply(settings[key]*100+delta)}
    };
  }
  $('reset').onclick=()=>Object.entries(controls).forEach(([k,apply])=>apply(defaults[k]*100));

  const labels=['Kick','Clap','Hi-Hat','Perc','Bass','Lead'];
  const rows=RaveEngine.lanes.map((lane,i)=>{
    const row=document.createElement('div');
    row.className='lane';
    const track=document.createElement('button');
    track.title='静音 / 恢复 '+labels[i];
    track.innerHTML=icon('speaker')+labels[i];
    track.onclick=()=>{
      if(engine.mutes.has(lane))engine.mutes.delete(lane);
      else engine.mutes.add(lane);
      refresh();
    };
    row.append(track);
    const cells=[];
    for(let g=0;g<4;g++){
      const group=document.createElement('div');
      for(let j=0;j<4;j++){
        const step=g*4+j, key=lane+':'+step;
        const c=document.createElement('button');
        c.className='cell';
        c.setAttribute('aria-label',labels[i]+' 第 '+(step+1)+' 步');
        let longPress,hold;
        const restore=()=>{delete engine.pins[key];engine.invalidate();refresh()};
        c.onpointerdown=e=>{
          longPress=false;
          if(e.button===0)hold=setTimeout(()=>{longPress=true;restore()},520);
        };
        c.onpointerup=c.onpointerleave=c.onpointercancel=()=>clearTimeout(hold);
        c.oncontextmenu=e=>{e.preventDefault();restore()};
        c.onclick=e=>{
          if(longPress&&e.detail)return;
          engine.pins[key]=!c.classList.contains('on');
          engine.invalidate();
          refresh();
        };
        group.append(c);cells.push(c);
      }
      row.append(group);
    }
    $('steps').append(row);
    return {lane,row,track,cells};
  });
  $('auto').onclick=()=>{engine.toggleLoop();refresh()};
  $('clear').onclick=resetEdits;
  let lastRevision=-1,lastBar=-1,lastStep=-2;
  function refresh(){
    const {bar,step}=engine.current;
    const {section,sectionBars,sectionBar,steps}=engine.pattern();
    lastBar=bar;lastRevision=engine.revision;
    $('clear').hidden=!Object.keys(engine.pins).length&&!engine.mutes.size;
    $('auto').setAttribute('aria-checked',engine.loop===null);
    $('section').textContent=section.toUpperCase()+(engine.loop!==null?' ↻':'');
    $('count').textContent='BAR '+pad(sectionBar+1)+' / '+pad(sectionBars);
    if($('progress').childElementCount!==sectionBars*4)$('progress').innerHTML='<i></i>'.repeat(sectionBars*4);
    for(const {lane,row,track,cells} of rows){
      const muted=engine.mutes.has(lane);
      row.classList.toggle('off',muted);
      track.setAttribute('aria-pressed',muted);
      track.querySelector('use').setAttribute('href',muted?'#i-muted':'#i-speaker');
      cells.forEach((c,i)=>{
        const on=steps[i].some(h=>h.lane===lane);
        c.classList.toggle('on',on);
        c.classList.toggle('pin',lane+':'+i in engine.pins);
        c.setAttribute('aria-pressed',on);
      });
    }
    playhead();
  }
  function playhead(){
    const {step}=engine.current;
    for(const {cells} of rows){
      cells[lastStep]?.classList.remove('current');
      cells[step]?.classList.add('current');
    }
    const active=engine.pattern().sectionBar*4+Math.floor(Math.max(0,step)/4);
    [...$('progress').children].forEach((el,i)=>el.classList.toggle('on',i<=active));
    lastStep=step;
  }

  let previousVol=68, busy=false;
  function volume(n){
    if(n>0)previousVol=n;
    engine.setVolume(n/100);
    $('volume').value=n;
    $('volume').style.setProperty('--vol',n+'%');
    setIcon('mute',n?'speaker':'muted',n?'静音 (M)':'取消静音 (M)');
  }
  $('volume').oninput=e=>volume(+e.target.value);
  $('mute').onclick=()=>volume(engine.volume?0:previousVol);
  function updatePlay(){
    setIcon('play',engine.playing?'pause':'play',engine.playing?'暂停 (空格)':'播放 (空格)');
    $('status').textContent=engine.playing?'播放中':engine.startTime===null?'待机':'已暂停';
    $('clock').textContent=clock(engine.elapsed);
    if(!engine.playing)view.dirty=true;
  }
  async function run(action){
    if(busy)return;
    busy=true;
    try{await action()}
    catch(e){console.error(e);notify('音频操作失败，请在新版 Chrome 或 Safari 中重试')}
    finally{busy=false;updatePlay()}
  }
  $('play').onclick=()=>run(()=>engine.playing?engine.pause():engine.start());

  let recorder,recording=false,clip,filename,finishing=false;
  const preview=$('export').querySelector('audio');
  preview.onplay=()=>{if(engine.playing)run(()=>engine.pause())};
  $('export').onclose=()=>preview.pause();
  function showClip(){
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    $('export').showModal();
  }
  $('saved').onclick=showClip;
  function updateRecord(){
    const text=recording?clock(recorder.seconds).slice(3):'录音';
    const label=$('record').querySelector('span');
    if(label.textContent!==text)label.textContent=text;
    $('record').classList.toggle('active',recording);
    $('record').title=recording?'停止并导出 WAV (R)':'录制当前演奏 (R)';
    $('record').setAttribute('aria-label',$('record').title);
  }
  async function finishTake(){
    if(finishing||!recording)return;
    finishing=true;
    try{
      const wav=await recorder.stop();
      if(wav.size<=44){notify('录音过短，请重试');return}
      if(clip)URL.revokeObjectURL(clip);
      clip=URL.createObjectURL(wav);
      $('download').href=preview.src=clip;
      $('download').download=filename;
      $('info').textContent=clock(recorder.seconds)+' · 立体声 · WAV 16-bit · '+(wav.size/1048576).toFixed(2)+' MB';
      $('saved').hidden=false;
      if(!document.querySelector('dialog[open]'))showClip();else notify('录音完成，点击顶部下载图标预听');
    }finally{
      finishing=recording=false;
      updateRecord();
    }
  }
  $('record').onclick=()=>run(async()=>{
    if(recording){await finishTake();return}
    engine.init();
    filename='Infinite-Rave-'+settings.style+'-'+slug()+'-'+Date.now()+'.wav';
    recorder=new RaveRecorder(engine.ctx,engine.master,()=>finishTake().catch(console.error));
    await recorder.start();
    recording=true;
    updateRecord();
    if(!engine.playing)await engine.start();
  });
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||document.querySelector('dialog[open]')||e.target.matches('input[type=text],input[type=number],select'))return;
    if(e.key==='Escape'&&deck.classList.contains('expand')){$('full').click();return}
    const id={' ':'play',m:'mute',n:'shuffle',r:'record',f:'full',c:'scene'}[e.key.toLowerCase()];
    if(!id)return;
    e.preventDefault();
    $(id).click();
  });
  const spec=$('spectrum'), paint=spec.getContext('2d');
  let lastRender=-100;
  function spectrum(){
    const w=spec.clientWidth*2,h=spec.clientHeight*2;
    if(!w||!h)return 0;
    if(spec.width!==w||spec.height!==h){spec.width=w;spec.height=h}
    paint.clearRect(0,0,w,h);
    paint.fillStyle=colors[palette];
    let high=0;
    if(engine.playing)engine.analyser.getByteFrequencyData(engine.spectrum);
    for(let i=0;i<40;i++){
      const bin=Math.floor(1+Math.pow(i/39,2)*310);
      const level=engine.playing?engine.spectrum[bin]/255:0;
      if(i>=20)high+=level/20;
      const amplitude=engine.playing?level*.96:.04;
      paint.globalAlpha=engine.playing ? .9 : .65;
      const height=Math.round(Math.max(3,amplitude*h));
      paint.fillRect(i*w/40,h-height,Math.max(2,Math.floor(w/40)-3),height);
    }
    return high;
  }
  function animate(now){
    if(engine.follow())view.kick=1;
    const {bar,step}=engine.current;
    if(bar!==lastBar||engine.revision!==lastRevision)refresh();
    else if(step!==lastStep)playhead();
    if(view.dirty||(engine.playing&&now-lastRender>=30)){
      const elapsed=engine.elapsed;
      const t=clock(elapsed);
      if($('clock').textContent!==t)$('clock').textContent=t;
      if(recording)updateRecord();
      const high=spectrum();
      view.draw(now,engine.playing,elapsed,high,color,engine.signals);
      studio.paint(now,high,color);
      lastRender=now;
    }
    requestAnimationFrame(animate);
  }
  const studio=bindStudio({engine,settings,controls,view,notify,refresh,songInfo,updatePlay,run,slug,clock,seed,
    palette:()=>palette,setPalette:n=>{palette=n;repaint()}});
  studio.sync();repaint();updateRecord();
  document.querySelectorAll('button[title]').forEach(b=>{
    if(!b.textContent.trim())b.setAttribute('aria-label',b.title);
  });
  requestAnimationFrame(animate);
})();
