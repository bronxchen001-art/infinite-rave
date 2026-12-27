(() => {
  'use strict';
  const lanes = ['kick','clap','hat','perc','bass','lead'];
  const clamp = n => Math.max(0, Math.min(1,n));
  const root = s => s.tonic ?? RaveArrangement.root?.(s) ?? 32;

  // Complementary split: subtract the low and high branches to obtain the middle.
  // All paths have the same lookahead. A final limiter catches recombined peaks.
  function masterChain(ctx,dest) {
    const filter = (type,hz,db=0) => {
      const node=ctx.createBiquadFilter();
      node.type=type; node.frequency.value=hz;node.gain.value=db;
      node.Q.value=-3;
      return node;
    };
    const compressor=(threshold,ratio,attack,release,knee=9)=>{
      const c=ctx.createDynamicsCompressor();
      for (const [key,value] of Object.entries({threshold,ratio,attack,release,knee})) c[key].value=value;
      return c;
    };
    const input=filter('lowshelf',105,-2.2), tone=filter('highshelf',560,2.8);
    input.connect(tone);
    const limit=compressor(-3.5,18,.001,.095,1.5);
    const mid=compressor(-12,1.65,.012,.15);
    const minus=ctx.createGain();
    minus.gain.value=-1;
    minus.connect(mid);tone.connect(mid);mid.connect(limit);
    for (const [type,hz,t] of [['lowpass',125,-10],['highpass',4650,-16]]) {
      const band=filter(type,hz);
      tone.connect(band);
      band.connect(minus);
      band.connect(compressor(t,1.65,.009,.13)).connect(limit);
    }
    const volume=ctx.createGain();
    volume.gain.value=.89;
    limit.connect(volume).connect(dest);
    return input;
  }

  // Manual section cues stay bar-aligned and hand control back on a phrase boundary.
  function forced(cue,bar) {
    if (!cue || bar<cue.start) return;
    const pos=bar-cue.start;
    let offset=0;
    for(const [section,sectionBars] of cue.parts){
      if(pos<offset+sectionBars)return {section,sectionBars,sectionBar:pos-offset};
      offset+=sectionBars;
    }
  }
  function parameters(s,bar,step){
    const result={};
    for(const [key,values] of Object.entries(s.curves||{})){
      const f=((bar%4)*16+step)/4, i=Math.floor(f);
      result[key]=values[i]*(1-(f-i))+values[(i+1)%16]*(f-i);
    }
    return result;
  }
  // A pad or riser may span several tempo changes. Integrate the same
  // sixteenth-note grid as the offline renderer, including fractional gates.
  function span(settings,pattern,step,offset,length,loop=null){
    const stop=step+offset+length;
    let seconds=0;
    for(let i=step;i<stop;i++){
      const bpm=i<16||pattern.bar===loop?pattern.tempos[i%16]:
        Techno.tempo(settings,pattern.bar+Math.floor(i/16),i%16);
      seconds+=(Math.min(i+1,stop)-Math.max(i,step+offset))*15/bpm;
    }
    return seconds;
  }
  function buildPattern(s,bar,pins={},cue=null){
    const force=forced(cue,bar);
    const recipe=s.style==='techno'&&s.techno?.enabled ? Techno.compile(s,bar,force,i=>parameters(s,bar,i)):null;
    const pattern=recipe?.pattern??RaveArrangement.getBar({...s,...parameters(s,bar,0),force},bar);
    // Density changes the notes themselves, so sample it on each subdivision.
    if(!recipe&&s.curves?.density){
      for(let i=1;i<16;i++){
        const v=parameters(s,bar,i);
        pattern.steps[i]=RaveArrangement.getBar({...s,...v,force},bar).steps[i];
      }
    }
    const notes=pattern.steps.flat();
    const bass = notes.find(n=>n.lane==='bass')?.midi ?? ((notes.find(n=>n.lane==='pad')?.midi[0] || 57)-24);
    const pitch={kick:root(s),clap:58,hat:84,perc:bass+24,bass,lead:bass+24};
    for(const [key,on] of Object.entries(pins)){
      const [lane,index]=key.split(':'), hits=pattern.steps[index];
      if(!on)pattern.steps[index]=hits.filter(n=>n.lane!==lane);
      else if(!hits.some(n=>n.lane===lane)) hits.push({lane,midi:pitch[lane],velocity:lane==='kick' ? .94 : .74,length:.9,offset:0,variant:0});
    }
    return {...pattern,bar,tempos:recipe?.tempos,parameters:recipe?.parameters??(step=>parameters(s,bar,step))};
  }
  class RaveEngine {
    constructor(settings) {
      this.settings=settings;
      this.volume=.68;
      this.playing=false;
      this.mutes=new Set();
      this.pins={};
      this.revision=0;
      this.queue=[];
      this.current={bar:0,step:-1};
      this.loop=null;
      this.cue=null;
      this.startTime=null;
      this.cross=0;
      this.mixBars=2;
      this.sweep=0;
      this.clockBpm=settings.bpm;
      this.signals={bass:0,hat:0,lead:0,pad:0,build:0,drop:0};
      this.tick=this.schedule.bind(this);
      document.addEventListener('visibilitychange',this.tick);
    }
    init() {
      if(this.ctx)return;
      const ctx=this.ctx=new AudioContext({latencyHint:'interactive'});
      this.master=ctx.createGain();
      this.monitor=ctx.createGain();
      this.monitor.gain.value=this.volume;
      this.analyser=ctx.createAnalyser();
      this.analyser.fftSize=1024;
      this.analyser.smoothingTimeConstant=.74;
      this.spectrum=new Uint8Array(this.analyser.frequencyBinCount);
      this.master.connect(this.analyser).connect(this.monitor).connect(ctx.destination);
      this.bus=ctx.createBiquadFilter();
      this.bus.Q.value=-2;
      this.bus.connect(masterChain(ctx,this.master));
      this.setSweep(this.sweep);
      this.buffer=new RaveRecorder(ctx,this.master,null,true);
      this.buffer.start().catch(e=>{this.buffer=null;console.warn('Rolling buffer unavailable',e)});
    }
    setVolume(volume){
      this.volume=volume;
      if(this.ctx)this.monitor.gain.setTargetAtTime(volume,this.ctx.currentTime,.012);
    }
    setSweep(val) {
      this.sweep=val;
      if(!this.bus)return;
      this.bus.type=val>0?'highpass':'lowpass';
      this.bus.frequency.setTargetAtTime(val>0?15*300**val:21500*200**val,this.ctx.currentTime,.021);
    }
    async start(){
      if(this.playing)return;
      this.init();
      await this.ctx.resume();
      if(!this.synth)this.newPhrase();
      this.playing=true;
      if(this.speaker)this.playMonitor();
      else this.watchOutput();
      this.onTransport?.(true);
      this.schedule();
      clearInterval(this.timer);
      this.timer=setInterval(this.tick,26);
    }
    playMonitor(){
      this.speaker.play().catch(()=>{
        if(this.playing)this.onDevice?.('浏览器未能开启监听，请暂停后再次点击播放');
      });
    }
    watchOutput(){
      // A missing audio device can leave a "running" context stuck on its
      // first render quantum. Only change the output if the clock stalls.
      const ctx=this.ctx;
      let previous=ctx.currentTime;
      clearInterval(this.deviceTimer);
      this.deviceTimer=setInterval(async()=>{
        const stalled=ctx.currentTime-previous<.04&&ctx.state==='running';
        previous=ctx.currentTime;
        if(!stalled||!this.playing)return;
        clearInterval(this.deviceTimer);
        try{
          if(!ctx.setSinkId||!ctx.createMediaStreamDestination)throw Error('No fallback audio sink');
          // Render the same graph on an independent clock, then route its
          // stereo output to the default device via a local media element.
          const sink=ctx.createMediaStreamDestination();
          const speaker=new Audio();
          speaker.srcObject=sink.stream;
          await ctx.setSinkId({type:'none'});
          this.speaker=speaker;
          this.monitor.connect(sink);
          if(this.playing){
            await ctx.resume();
            if(!this.playing)return;
            this.onDevice?.('音频时钟停滞，已切换到兼容输出');
            this.playMonitor();
          }
        }catch{
          this.onDevice?.('音频输出不可用，请检查系统播放设备后重新播放');
        }
      },750);
    }
    async pause(){
      if(!this.playing)return;
      this.playing=false;
      clearInterval(this.timer);
      clearInterval(this.deviceTimer);
      this.speaker?.pause();
      this.onTransport?.(false);
      await this.ctx.suspend();
    }
    newPhrase(){
      this.synth=new RaveSynth(this.ctx,this.bus);
      this.nextTime=this.startTime=this.ctx.currentTime+.05;
      this.nextStep=this.originStep||0;
      this.nextBar=this.origin||0;
      this.clockBpm=Techno.tempo(this.settings,this.nextBar,this.nextStep);
      if(this.target)this.loadB();
    }
    dispose(synth){
      if(!synth)return;
      if(!this.playing){synth.dispose();return}
      synth.master.gain.cancelScheduledValues(this.ctx.currentTime);
      synth.master.gain.setTargetAtTime(0,this.ctx.currentTime,.009);
      setTimeout(()=>synth.dispose(),95);
    }
    restart(bar=0,step=0,snapshot=null){
      this.dispose(this.synth);this.synth=null;
      this.cancelMix();
      this.queue.length=0;
      if(!snapshot&&bar===0&&step===0&&this.settings.techno){
        this.settings.techno.start=0;delete this.settings.techno.bridge;
      }
      this.origin=bar;this.originStep=step;this.repeatStep=null;
      this.current={bar,step:-1};
      this.loop=this.cue=this.pending=this.chaos=this.repeat=null;
      this.boostDrop=false;
      this.journeyAnchor=null;
      if(snapshot){
        this.loop=snapshot.loop?bar:null;
        this.cue=snapshot.cue;
        this.journeyAnchor={start:-snapshot.journeyTime,length:this.settings.journey};
      }
      this.startTime=null;
      this.invalidate();
      if(this.playing){this.newPhrase();this.onTransport?.(true);this.schedule()}
    }
    get elapsed(){return this.startTime===null?0:Math.max(0,this.ctx.currentTime-this.startTime)}
    journeyTime(){
      if(this.settings.mode!=='journey'){this.journeyAnchor=null;return 0}
      if(this.journeyAnchor?.length!==this.settings.journey)
        this.journeyAnchor={start:this.elapsed,length:this.settings.journey};
      return (this.elapsed-this.journeyAnchor.start)%(this.settings.journey*60);
    }
    invalidate(){this.revision++;this.cache=null;this.cacheB=null}
    pattern(bar=this.current.bar){
      if(this.cache?.bar===bar)return this.cache;
      const travel=this.journeyTime();
      const s=this.settings.mode==='journey'
        ? {...this.settings,journeyProgress:travel/(this.settings.journey*60)}
        : this.settings;
      return this.cache=buildPattern(s,bar,this.pins,this.cue);
    }
    toggleLoop(){
      this.loop=this.loop===null ? (this.queue.at(-1)?.bar??this.current.bar) : null;
      if(this.synth&&this.nextStep===0)this.nextBar=this.loop??this.current.bar+1;
    }
    cueSection(action){
      if(action==='Chaos'){this.chaos=16;return}
      if(action==='Repeat'){this.repeat=8;return}
      this.pending=action;
      this.loop=null;
    }
    applyCue(bar){
      const parts={
        Build:[['Build',4],['Drop',8]],
        Drop:[['Drop',8]],
        Break:[['Break',4],['Build',4],['Drop',8]],
        Groove:[['Groove',8]]
      }[this.pending];
      if(parts){
        this.cue={start:bar,parts};
        this.pending=null;this.invalidate();
      }
    }
    loadB(){
      this.alt=new RaveSynth(this.ctx,this.bus);
      this.alt.master.gain.value=0;
      this.setCross(this.cross);
    }
    prepare(next,auto=false){
      this.cancelMix();
      this.target={...next,tonic:root(this.settings)};
      if(this.synth)this.loadB();
      if(auto)this.blend();
    }
    cancelMix(){
      this.dispose(this.alt);
      this.target=this.alt=this.mix=this.cacheB=null;
      this.setCross(0);
    }
    setCross(value,t=this.ctx?.currentTime){
      this.cross=clamp(value);
      if(!this.synth)return;
      if(!this.mix){
        this.synth.master.gain.cancelScheduledValues(t);
        this.alt?.master.gain.cancelScheduledValues(t);
      }
      const r=this.cross*Math.PI*.5;
      this.synth.master.gain.setTargetAtTime(Math.cos(r),t,.018);
      this.alt?.master.gain.setTargetAtTime(Math.sin(r),t,.018);
    }
    blend(){
      if(!this.target)return;
      this.mix={index:0,from:this.cross,bpm:this.clockBpm,steps:this.mixBars*16};
    }
    promote(t=this.ctx?.currentTime){
      if(!this.target)return;
      const old=this.synth;
      if(old){
        const gain=old.master.gain;
        gain.setTargetAtTime(0,t,.01);
        setTimeout(()=>old.dispose(),Math.max(0,t-this.ctx.currentTime)*1000+125);
      }
      Object.assign(this.settings,this.target);
      this.synth=this.alt;
      this.target=this.mix=this.alt=null;
      this.cross=0;
      this.synth?.master.gain.setTargetAtTime(1,t,.016);
      this.invalidate();
      this.onMix?.();
    }
    // The two sources share one sixteenth-note grid, including the tempo ramp.
    advanceMix(step,t){
      if(!this.mix||(!this.mix.index&&step!==0))return;
      const m=this.mix;
      const value=clamp(m.index++/m.steps);
      this.setCross(m.from+(1-m.from)*value,t);
      const incoming=Techno.tempo(this.target,this.nextBar,step);
      this.clockBpm=m.bpm+(incoming-m.bpm)*value;
      if(value===1)this.promote(t);
    }
    schedule(){
      if(!this.playing)return;
      const now=this.ctx.currentTime;
      const horizon=now+(document.hidden?1.22:.135);
      if(this.nextTime<now)this.nextTime=now+.008;
      while(this.nextTime<horizon){
        const {nextTime:time,nextBar:bar,nextStep:step}=this;
        if(!step&&this.pending)this.applyCue(bar);
        this.advanceMix(step,time);
        const pattern=this.pattern(bar);
        if(!this.mix)this.clockBpm=pattern.tempos?.[step]??this.settings.bpm;
        const bpm=this.externalBpm||this.clockBpm;
        const duration=15/bpm;
        const timed=pattern.tempos&&this.settings.techno.follow&&!this.mix&&!this.externalBpm;
        if(this.boostDrop&&!step&&pattern.section==='Drop'&&!pattern.sectionBar)
          this.boostDrop={end:bar+pattern.sectionBars};
        if(this.boostDrop?.end<=bar)this.boostDrop=false;
        if(this.alt && this.cacheB?.bar!==bar)this.cacheB=buildPattern(this.target,bar,this.pins,this.cue);
        const pulses={};
        const hitStep=this.repeat ? (this.repeatStep??=step) : this.chaos&&step%3 ? (step*7+5)%16 : step;
        const play=(synth,s,pat,weight)=>{
          if(!step&&(this.loop!==null||pat.section!=='Build'))synth.cutRise(time);
          const opts={...s,...pat.parameters(step),bpm,step,bar,section:pat.section};
          if(this.boostDrop?.end&&pat.section==='Drop')
            Object.assign(opts,{energy:1,aggression:1,distortion:.9,cutoff:.9});
          const hits=pat.steps[hitStep];
          for(const h of hits){
            if(this.mutes.has(h.lane)||s.levels?.[h.lane]===0)continue;
            if(h.lane==='fx'&&(this.loop!==null||this.repeat||this.chaos))continue;
            if(h.lane==='pad'&&(this.repeat||this.chaos)&&step!==0)continue;
            const noteTime=time+h.offset*duration;
            const gate=this.repeat||this.chaos?Math.min(.78,h.length):h.length;
            const length=timed&&gate+h.offset>1
              ? span(this.settings,pattern,step,h.offset,gate,this.loop)
              : gate*duration;
            synth.hit(h.lane,noteTime,length,h.midi,h.velocity,{...opts,...h});
            if(weight>.08)pulses[h.lane]=Math.max(pulses[h.lane]||0,h.velocity*weight);
            if(weight>=.5)this.onNote?.(h,noteTime,length);
          }
          if(this.repeat&&!hits.some(h=>h.lane==='hat'||h.lane==='clap'||h.lane==='kick')&&!this.mutes.has('clap'))
            synth.hit('clap',time,duration*.7,58,.51,{...opts,variant:1});
        };
        play(this.synth,this.settings,pattern,1-this.cross);
        if(this.alt)play(this.alt,this.target,this.cacheB,this.cross);
        if(this.repeat&&!--this.repeat)this.repeatStep=null;
        if(this.chaos)this.chaos--;
        this.onClock?.(time,duration);
        this.queue.push({time,bar,step,bpm,pulses,section:pattern.section,phase:(pattern.sectionBar+step/16)/pattern.sectionBars});
        this.nextTime+=duration;
        this.nextStep=(step+1)%16;
        if(!this.nextStep)this.nextBar=this.loop??bar+1;
      }
      if(this.queue.length>64)this.queue.splice(0,this.queue.length-32);
    }
    follow(){
      if(!this.playing)return;
      const now=this.ctx.currentTime-Math.min(.25,(this.ctx.outputLatency||0)+.012);
      let kick=false;
      const s=this.signals;
      const delta=Math.max(0,now-(this.prevTime??now));
      this.prevTime=now;
      for(const [k,d] of Object.entries({bass:6,hat:15,lead:4,pad:1.1,drop:3.8}))s[k]*=Math.exp(-d*delta);
      while(this.queue.length&&this.queue[0].time<=now){
        const c=this.current=this.queue.shift();
        kick ||= !!c.pulses.kick;
        for(const k of ['bass','hat','lead','pad'])s[k]=Math.max(s[k],c.pulses[k]||0);
        s.build=c.section==='Build'?c.phase:0;
        if(c.section==='Drop'&&c.phase===0)s.drop=1;
      }
      return kick;
    }
  }
  Object.assign(RaveEngine,{lanes,masterChain,masterLatency:.012,buildPattern,root,span});
  window.RaveEngine=RaveEngine;
})();
