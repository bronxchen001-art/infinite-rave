// Map a transport position to a Techno recipe. Live playback, project recall,
// loop rendering and MIDI export all ask the same question at the same bar.
(() => {
  'use strict';
  const active=s=>s.style==='techno'&&s.techno?.enabled===true;
  const find=id=>TechnoSound.profiles.find(p=>p.id===id);
  const defaultConfig=()=>({...TechnoPath.init(),enabled:true,mode:'drift',id:'hypnotic',bars:8});
  const clamp=v=>Math.min(1,Math.max(0,v));
  function clean(raw){
    const cfg=TechnoPath.clean(raw);
    const bridge=raw?.bridge;
    if(Number.isInteger(bridge?.bar)&&bridge.bar>=0&&bridge.bar<1e8&&Number.isFinite(bridge.bpm)&&bridge.bpm>=60&&bridge.bpm<=210){
      const weights={};
      let sum=0;
      for(const {id} of TechnoSound.profiles){
        const w=bridge.weights?.[id];
        if(Number.isFinite(w)&&w>0){weights[id]=clamp(w);sum+=weights[id]}
      }
      if(sum>0){
        for(const k in weights)weights[k]/=sum;
        cfg.bridge={bar:bridge.bar,weights,bpm:bridge.bpm};
      }
    }
    return cfg;
  }
  function at(s,bar,step=0){
    if(!active(s))return null;
    const frame=TechnoPath.at(s,bar,step);
    const b=s.techno.bridge;
    if(!b||bar>b.bar)return frame;
    // The playhead may still be finishing the previous bar. Keep its sound
    // until beat one, then use a smooth ramp for the incoming measure.
    const f=bar<b.bar?0:step/16;
    const a=f*f*(3-2*f);
    const weights={};
    for(const k of new Set([...Object.keys(frame.weights),...Object.keys(b.weights)])){
      const w=(b.weights[k]||0)*(1-a)+(frame.weights[k]||0)*a;
      if(w>0)weights[k]=w;
    }
    const bpm=s.techno.follow?b.bpm*(1-a)+frame.bpm*a:s.bpm;
    return {...frame,bpm,weights,entering:true};
  }
  function tempo(s,bar,step=0){return at(s,bar,step)?.bpm??s.bpm}
  // The number of measures in a timed set depends on its tempo. Preserve
  // the current stop and its fractional progress when rebuilding that grid.
  function retime(s,bar,step,bpm,follow=false){
    if(!active(s))return {bpm};
    const techno={...s.techno,follow};
    const next={...s,bpm,techno};
    if(techno.mode==='journey'&&(follow!==s.techno.follow||!follow&&s.bpm!==bpm)){
      const current=TechnoPath.at(s,bar,step);
      const stop=TechnoPath.stations(next).find(p=>p.id===current.id);
      techno.start=bar-stop.start;
      const {length}=TechnoPath.at(next,bar);
      techno.start-=Math.max(0,Math.min(length-1,Math.round(current.progress*length-step/16)));
    }
    return {techno,bpm:Math.round(tempo(next,bar,step))};
  }
  function entryBar(e){
    const bar=e.current.bar;
    return e.playing&&e.loop===null?Math.max(bar+1,e.nextBar+(e.nextStep?1:0)):bar;
  }
  function bridge(e,s,cfg,bar){
    delete cfg.bridge;
    if(!cfg.enabled||!active(s)||!e.playing||e.loop!==null)return;
    const current=at(s,e.current.bar,Math.max(0,e.current.step));
    cfg.bridge={bar,weights:current.weights,bpm:e.externalBpm||e.clockBpm||current.bpm};
  }
  function compile(s,bar,force,curves){
    const state=at(s,bar,8);
    const generate=step=>TechnoSound.apply({...s,...curves(step)},bar,state.weights,force);
    const {pattern,params}=generate(0);
    if(s.curves?.density){
      for(let i=1;i<16;i++)pattern.steps[i]=generate(i).pattern.steps[i];
    }
    const tempos=Array.from({length:16},(_,i)=>tempo(s,bar,i));
    // Sample continuous sound controls at both ends, retaining a single
    // coherent drum/bass decision for this bar.
    const moving=state.entering||state.blend>0;
    const edge=step=>TechnoSound.apply(s,bar,at(s,bar,step).weights,force).params;
    const first=moving?edge(0):params, last=moving?edge(15):params;
    const parameters=i=>{
      const values={...params};
      if(moving)for(const key in values){
        if(Number.isFinite(first[key])&&Number.isFinite(last[key]))
          values[key]=first[key]+(last[key]-first[key])*i/15;
      }
      return {...values,...curves(i)};
    };
    return {pattern,parameters,tempos};
  }
  // The share URL reconstructs the arrangement from its first bar. A project
  // additionally stores the current playhead and any unfinished transition.
  function parse(params){
    if(!params.has('techno'))return params.has('seed')||params.has('style')?TechnoPath.init():defaultConfig();
    try{
      const config=JSON.parse(params.get('techno'));
      delete config.bridge;config.start=0;
      return clean(config);
    }catch{return TechnoPath.init()}
  }
  function shared(cfg){
    const {bridge,...data}=cfg;
    return JSON.stringify({...data,start:0});
  }
  window.Techno={active,find,clean,at,tempo,retime,entryBar,bridge,compile,parse,shared,defaultConfig};
})();

// Ordinary commands can still adjust the active mix. Explicit branch names
// choose Techno even when 'Psy' could otherwise be interpreted as Psytrance.
Techno.parseCommand=(text,s,patch,bar,engine)=>{
  const explicit=/techno|铁克诺/i.test(text);
  const speed=/(bpm|速度|加速|减速|快一点|慢一点|faster|slower)/i.test(text);
  const route=/漂移|drift/i.test(text)?'drift':/探索|explore/i.test(text)?'explore':
    /融合|fusion/i.test(text)?'fusion':/锁定|\block\b/i.test(text)?'lock':explicit&&/旅程|journey/i.test(text)?'journey':null;
  if(!explicit&&!route&&patch.style&&patch.style!=='techno')return;
  const candidates=TechnoSound.profiles.map(p=>{
    const tokens=[...new Set([p.name.toLowerCase(),p.cn])];
    const index=Math.min(...tokens.map(t=>{
      const pos=text.toLowerCase().indexOf(t);
      if(pos===-1||p.id==='dub'&&/dubstep/i.test(text)||p.id==='hard'&&/hardstyle/i.test(text))return Infinity;
      return pos;
    }));
    return {...p,index};
  }).filter(p=>p.index!==Infinity).sort((a,b)=>a.index-b.index);
  if(!route&&(!explicit||!candidates.length)){
    if(speed&&Techno.active(s)&&Number.isFinite(patch.bpm))
      return Techno.retime(s,bar,Math.max(0,engine?.current.step||0),patch.bpm).techno;
    return;
  }
  const t=Techno.clean(s.techno);
  delete t.bridge;
  t.enabled=true;
  t.mode=route||'lock';
  t.id=candidates[0]?.id??Techno.at(s,bar)?.id??t.id;
  t.start=engine?Techno.entryBar(engine):bar;
  const bars=text.match(/(128|64|32|16|8|4)\s*(小节|bars?)/i);
  if(bars)t.bars=+bars[1];
  if(route==='journey'){
    const m=text.match(/(120|60|30)\s*(分钟|min)/i);
    if(m)t.minutes=+m[1];
    t.id='deep';
    delete patch.mode;
    delete patch.journey;
  }
  if(route==='fusion'&&candidates.length>1){
    t.weights={};
    candidates.forEach((p,i)=>{
      const part=text.slice(p.index,candidates[i+1]?.index);
      t.weights[p.id]=Math.min(100,Math.max(1,+(part.match(/(\d+)\s*[%％]/)?.[1]??25)));
    });
  }
  if(speed)t.follow=false;
  patch.style='techno';
  if(t.follow)patch.bpm=Math.round(Techno.tempo({...s,style:'techno',techno:t},t.start));
  else if(!speed)patch.bpm=s.bpm;
  if(engine)Techno.bridge(engine,s,t,t.start);
  return t;
};
