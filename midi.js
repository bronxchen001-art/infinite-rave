// Opt-in Web MIDI routing. Access is requested only on the Connect gesture.
// Incoming keyboard notes are monitored locally, never echoed back to a DAW.
(() => {
  'use strict';
  window.bindRaveMidi = ({engine,settings,change,notify,run}) => {
    const $ = id => document.getElementById(id);
    const entry=$('connect'), inputs=$('inPort'), outputs=$('outPort');
    const sync=$('sync'), notes=$('notes'), info=$('deviceInfo');
    const target=$('mapping'), learn=$('learn'), forget=$('unmap'), mapped=$('mapped');
    const gains=new Map(), pending=new Map(), voices=new Map();
    const controls=RaveIdeas.names;
    const store='infinite-rave.cc.v1';
    const assignments=new Map();
    let access,input,output,learning=false,mode='none',preview,previewTimer,clockTimer;
    let position,phase,externalTicks=[],follow=false,ccFrame,sending=false;
    let reading='';
    const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
    const portOK=p=>p&&p.state!=='disconnected';

    // Bindings include the MIDI channel. Moving a hardware control replaces
    // its old assignment, so every gesture has one predictable destination.
    for(const [key,label] of Object.entries(controls))target.add(new Option(label,key));
    try {
      for(const [cc,key] of JSON.parse(localStorage.getItem(store)||'[]')){
        if(/^\d{1,2}\.\d{1,3}$/.test(cc)&&Object.hasOwn(controls,key))assignments.set(cc,key);
      }
    }catch{}
    const linked=()=>[...assignments].find(([,key])=>key===target.value)?.[0];
    function showBinding(on=false){
      learning=on;
      const cc=linked();
      learn.disabled=!input;
      forget.disabled=!cc;
      learn.textContent=on?'取消学习':'学习 CC';
      learn.setAttribute('aria-pressed',on);
      mapped.textContent=on?'请转动一个硬件旋钮':cc?'通道 '+cc.split('.')[0]+' · CC '+cc.split('.')[1]:'未映射';
    }
    function assign(cc){
      assignments.delete(linked());
      if(cc)assignments.set(cc,target.value);
      try{localStorage.setItem(store,JSON.stringify([...assignments]))}catch{}
      showBinding();
    }
    target.onchange=()=>showBinding();
    learn.onclick=()=>showBinding(!learning);
    forget.onclick=()=>assign(null);
    function controller(channel,num,value){
      const id=(channel+1)+'.'+num;
      if(learning)assign(id);
      const key=assignments.get(id);
      if(!key)return;
      gains.set(key,value/127);
      if(!ccFrame)ccFrame=requestAnimationFrame(()=>{
        ccFrame=null;
        for(const [key,v] of gains)change(key,v);
        gains.clear();
      });
    }

    // Performance input is polyphonic and velocity-sensitive. A separate
    // preview context leaves a paused sequencer's playhead and tails frozen.
    function release(id){
      const voice=voices.get(id);
      if(!voice)return;
      voices.delete(id);
      const {env,sources}=voice,t=env.context.currentTime;
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(0,t,.026);
      for(const osc of sources)osc.stop(t+.17);
      if(!voices.size&&preview){
        clearTimeout(previewTimer);
        previewTimer=setTimeout(()=>{
          if(!voices.size&&preview){preview.close().catch(()=>{});preview=null}
        },10000);
      }
    }
    function releaseAll(){for(const key of voices.keys())release(key)}
    function keyOn(id,midi,velocity){
      release(id);
      if(voices.size>=12)release(voices.keys().next().value);
      const live=engine.playing&&engine.bus;
      const ctx=live?engine.ctx:(preview??=new AudioContext({latencyHint:'interactive'}));
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      const t=ctx.currentTime;
      const f=440*2**((midi-69)/12);
      const tone=ctx.createBiquadFilter(), env=ctx.createGain();
      const level=velocity/127*.105*(settings.levels?.lead??1)*(live?1:engine.volume);
      const bright=(settings.cutoff??.5)*(1-.7*settings.darkness);
      const top=clamp(f*2+bright*8900,120,ctx.sampleRate*.45);
      tone.type='lowpass';
      tone.frequency.setValueAtTime(top,t);
      tone.frequency.exponentialRampToValueAtTime(Math.min(top,f*1.7+520*bright),t+.28);
      tone.Q.value=(settings.resonance??.5)*5;
      tone.connect(env).connect(live?engine.bus:ctx.destination);
      env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(level,t+.005);
      env.gain.setTargetAtTime(level*.58,t+.006,.15);
      const sources=[-6,6].map(cents=>{
        const osc=ctx.createOscillator();
        osc.type=cents>0?'sawtooth':'triangle';
        osc.frequency.value=f;osc.detune.value=cents;
        osc.connect(tone);osc.start(t);
        return osc;
      });
      voices.set(id,{env,sources});
    }

    // Translate the audio clock to MIDIOutput.send's performance timeline.
    const stamp=t=>performance.now()+1000*(t-engine.ctx.currentTime+
      (RaveEngine.masterLatency||0)+(engine.ctx.outputLatency||0));
    function send(bytes,at){
      if(!portOK(output))return;
      try{output.send(bytes,at)}catch{}
    }
    function silence(stop){
      try{output?.clear()}catch{}
      if(stop)send([0xfc]);
      for(const off of pending.values())send(off.bytes);
      pending.clear();
    }
    function sendStart(reset){
      if(mode!=='out'||!output)return;
      const at=stamp(engine.nextTime??engine.ctx.currentTime);
      const step=engine.nextBar*16+engine.nextStep;
      if(reset&&step)send([0xf2,step&127,(step>>>7)&127]);
      send([reset&&!step?0xfa:0xfb],Math.max(performance.now(),at-2));
    }
    engine.onTransport=playing=>{
      releaseAll();
      if(!playing){silence(mode==='out');return}
      silence(false);
      sendStart(engine.current.step===-1);
    };
    engine.onNote=(h,t,length)=>{
      if(!output||!notes.checked)return;
      const channel={kick:9,clap:9,hat:9,perc:9,bass:0,lead:1,pad:2,fx:3}[h.lane];
      if(channel===undefined)return;
      const keys={kick:36,clap:['dnb','hard','dubstep'].includes(settings.style)?38:39,
         hat:h.open?46:42,perc:h.variant%2?56:50,fx:60}[h.lane]??h.midi;
      const velocity=clamp(Math.round(h.velocity*127*(settings.levels?.[h.lane]??1)),1,127);
      for(const key of Array.isArray(keys)?keys:[keys]){
        const note=clamp(Math.round(key),0,127),id=channel*128+note;
        const old=pending.get(id);
        if(old&&!old.sent)send(old.bytes,stamp(Math.min(t-.0005,old.end)));
        send([0x90|channel,note,velocity],stamp(t));
        pending.set(id,{bytes:[0x80|channel,note,0],end:t+length});
      }
    };
    engine.onClock=(time,interval)=>{
      if(!output)return;
      if(mode==='out')for(let i=0;i<6;i++)send([0xf8],stamp(time+i*interval/6));
      // Queue releases only to the next step. A new attack of the same note
      // can then end the previous one without leaving stale note-offs.
      for(const [id,off] of pending){
        if(off.sent&&off.end<engine.ctx.currentTime-.25)pending.delete(id);
        else if(!off.sent&&off.end<=time+interval){
          send(off.bytes,stamp(off.end));off.sent=true;
        }
      }
    };

    function describe(){
      if(!access)return;
      const count=access.inputs.size+' 个输入，'+access.outputs.size+' 个输出。';
      const hint=mode==='in'?(reading||'等待外部时钟。'):mode==='out'?'每拍发送 24 个时钟脉冲。':'';
      const tips=notes.checked?'通道 1–4 发送贝斯、主音、铺底、音效，通道 10 发送鼓组。':'可用 MIDI 键盘演奏主音。';
      info.textContent=count+hint+tips;
    }
    function resetClock(){
      clearTimeout(clockTimer);
      externalTicks=[];engine.externalBpm=null;
      position=phase=null;follow=false;reading='';
    }
    // Estimate tempo from a rolling quarter note rather than one noisy event.
    // A bounded phase correction steers only the next unscheduled sixteenth.
    function clock(ms){
      if(ms-externalTicks.at(-1)>170)externalTicks=[];
      externalTicks.push(ms);
      if(externalTicks.length>25)externalTicks.shift();
      if(externalTicks.length>=7){
        const span=ms-externalTicks[0];
        const bpm=2500*(externalTicks.length-1)/span;
        if(bpm>=58&&bpm<=213){
          const v=clamp(bpm,60,210);
          engine.externalBpm=engine.externalBpm?engine.externalBpm*.75+v*.25:v;
          const label='外部时钟 '+engine.externalBpm.toFixed(1)+' BPM。';
          if(label!==reading){reading=label;describe()}
        }
      }
      if(phase!=null && phase++%6===0 && engine.playing&&engine.externalBpm){
        const dt=15/engine.externalBpm;
        const audible=engine.ctx.currentTime+(ms-performance.now())/1000-
          (engine.ctx.outputLatency||0)-(RaveEngine.masterLatency||0);
        const ahead=engine.nextTime-audible;
        // Synchronize the actual sixteenth number, even if the audio
        // hardware's latency is greater than half a subdivision.
        const offset=engine.nextStep-((phase-1)/6)%16;
        const error=(offset+16*Math.round((ahead/dt-offset)/16))*dt-ahead;
        engine.nextTime+=clamp(.35*error,-.008,.008);
      }
      clearTimeout(clockTimer);
      clockTimer=setTimeout(()=>{
        const pause=follow&&engine.playing;
        resetClock();describe();
        if(pause)run(()=>engine.pause());
      },850);
    }
    function receive(e){
      const [status,n,v]=e.data;
      const channel=status&15, key=channel*128+n;
      if(status===0xf8&&mode==='in')clock(e.timeStamp||performance.now());
      else if(status===0xf2&&mode==='in')position=n+128*v;
      else if((status===0xfa||status===0xfb)&&mode==='in'){
        if(status===0xfa || position!=null) {
          const step=status===0xfa?0:position;
          engine.restart(Math.floor(step/16),step%16);
        }
        phase=status===0xfa?0:6*((position??Math.max(0,engine.current.step+1))%16);
        position=null;follow=true;
        run(()=>engine.start());
      }else if(status===0xfc&&mode==='in'){
        follow=false;phase=null;
        run(()=>engine.pause());
      }else if((status&240)===0xb0){
        if(n===120||n===123)releaseAll();
        else if(n<120)controller(channel,n,v);
      }else if((status&240)===0x90&&v>0)keyOn(key,n,v);
      else if((status&240)===0x80||(status&240)===0x90)release(key);
    }

    function ports(select,available,previous,auto=false){
      select.replaceChildren(new Option('关闭',''));
      for(const p of available.values())if(portOK(p))select.add(new Option(p.name||p.id,p.id));
      select.value=previous&&portOK(available.get(previous.id))?previous.id:
        auto&&select.length>1?select.options[1].value:'';
    }
    function route(){
      const nextIn=access?.inputs.get(inputs.value),nextOut=access?.outputs.get(outputs.value);
      if(sync.value==='in'&&!nextIn){sync.value='none';notify('请先选择 MIDI 输入')}
      if(sync.value==='out'&&!nextOut){sync.value='none';notify('请先选择 MIDI 输出')}
      if(notes.checked&&!nextOut){notes.checked=false;notify('请先选择 MIDI 输出')}
      const nextMode=sync.value;
      if(input!==nextIn||mode!==nextMode){
        if(input)input.onmidimessage=null;
        releaseAll();resetClock();
        input=nextIn;
        if(input)input.onmidimessage=receive;
      }
      if(output!==nextOut||mode!==nextMode||(sending&&!notes.checked)){
        silence(mode==='out'&&engine.playing);
        output=nextOut;mode=nextMode;
        if(engine.playing)sendStart(true);
      }
      sending=notes.checked;
      showBinding();describe();
    }
    function refresh(auto=false){
      ports(inputs,access.inputs,input,auto);
      ports(outputs,access.outputs,output);
      route();
    }
    for(const el of [inputs,outputs,sync,notes])el.onchange=route;
    entry.onclick=async()=>{
      if(!navigator.requestMIDIAccess){
        info.textContent='当前浏览器不支持 Web MIDI。请在新版 Chrome 的本地页面或 HTTPS 页面打开。';
        return;
      }
      entry.disabled=true;
      try{
        const first=!access;
        access??=await navigator.requestMIDIAccess({sysex:false});
        access.onstatechange=()=>refresh();
        refresh(first);
        entry.textContent='刷新设备';
        if(!access.inputs.size&&!access.outputs.size)info.textContent='已授权，尚未找到设备。请连接 MIDI 键盘或启用虚拟 MIDI 端口。';
      }catch{
        info.textContent='无法访问 MIDI。请在浏览器的网站设置中允许 MIDI 设备，然后重新连接。';
      }finally{entry.disabled=false}
    };
    showBinding();
    window.addEventListener('pagehide',()=>{
      releaseAll();silence(mode==='out');resetClock();
    });
  };
})();
