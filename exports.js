// Independent offline rendering and video capture. No network or external codecs.
(() => {
  'use strict';
  const tracks = ['kick','clap','hat','perc','bass','lead','pad','fx'];
  const names = ['Kick','Clap','Hi-Hat','Percussion','Bass','Lead','Pad','FX'];
  const drums = new Set(tracks.slice(0,4));
  const encoder = new TextEncoder();
  const ascii = text => encoder.encode(text);
  const waitForUI = () => new Promise(resolve=>setTimeout(resolve,0));
  const abortIfNeeded = signal => {
    if (signal?.aborted) throw new DOMException('已取消导出','AbortError');
  };

  // Freeze the notes AND automation now. Later edits must not change a stem
  // while the other seven are rendering.
  function snapshot(settings, pattern, bar, bars) {
    return Array.from({length:bars}, (_,i)=>{
      const p = pattern ? pattern(bar+i) : RaveArrangement.getBar(settings,bar+i);
      const tempos=p.tempos==null ? null : Array.from(p.tempos);
      if (tempos && (tempos.length!==16 || !tempos.every(v=>Number.isFinite(v)&&v>=60&&v<=210)))
        throw new RangeError('每小节需要 16 个有效的速度值，范围为 60–210 BPM');
      const events = [];
      p.steps.forEach((hits,step)=>{
        if (!hits.length) return;
        const state = {...settings,...p.parameters?.(step)};
        const levels = {...state.levels};
        for (const h of hits) {
          if (!tracks.includes(h.lane) || !(h.velocity>0) || (levels[h.lane]??1)<=0) continue;
          const opts = {...state,...h,levels,bar:p.bar??bar+i,step,section:p.section};
          if(tempos)opts.bpm=tempos[step];
          events.push({
            lane:h.lane, time:step+(h.offset||0), length:h.length,
            midi:Array.isArray(h.midi)?h.midi.slice():h.midi, velocity:h.velocity, opts
          });
        }
      });
      return {section:p.section,events,tempos};
    });
  }

  // Format 1 SMF, conductor plus eight named tracks. PPQ=960 preserves the
  // triplets, shifted hats and swing of the live sequencer.
  function variable(n) {
    const bytes = [n & 127];
    while ((n >>>= 7)) bytes.unshift((n&127)|128);
    return bytes;
  }
  function meta(kind,bytes) { return [255,kind,...variable(bytes.length),...bytes]; }
  function midiFile(song,bpm) {
    const ppq=960, end=song.length*4*ppq;
    const chunks=[ascii('MThd'),new Uint8Array([0,0,0,6,0,1,0,tracks.length+1,ppq>>8,ppq&255])];
    function track(name,events) {
      const bytes=[0,...meta(3,ascii(name))];
      events.sort((a,b)=>a.tick-b.tick || a.order-b.order);
      let clock=0;
      for(const e of events) {
        bytes.push(...variable(e.tick-clock),...e.data);
        clock=e.tick;
      }
      bytes.push(...variable(end-clock),255,47,0);
      const n=bytes.length;
      chunks.push(ascii('MTrk'),new Uint8Array([n>>>24,n>>>16,n>>>8,n]),new Uint8Array(bytes));
    }
    const conductor=[{tick:0,order:1,data:meta(88,[4,2,24,8])}];
    let lastTempo;
    song.forEach(({section,tempos},i)=>{
      // Also emit changes on silent subdivisions. MIDI stores integer µs per beat.
      for(let step=0;step<(tempos?16:1);step++){
        const tempo=Math.round(60000000/(tempos?.[step]??bpm));
        if(tempo===lastTempo)continue;
        conductor.push({tick:(i*16+step)*ppq/4,order:0,data:meta(81,[tempo>>>16,tempo>>>8&255,tempo&255])});
        lastTempo=tempo;
      }
      if (section && section!==song[i-1]?.section)
        conductor.push({tick:i*4*ppq,order:2,data:meta(6,ascii(section))});
    });
    track('Infinite Rave',conductor);
    tracks.forEach((lane,index)=>{
      const channel=drums.has(lane)?9:index-4;
      const voice={bass:38,lead:81,pad:89,fx:119}[lane];
      const events=[], pending=new Map();
      if(voice!==undefined) events.push({tick:0,order:0,data:[192|channel,voice]});
      song.forEach(({events:notes},i)=>{
        for(const h of notes) {
          if(h.lane!==lane) continue;
          const tick=Math.round((i*16+h.time)*ppq/4);
          if(tick>=end)continue;
          const stop=Math.min(end,tick+Math.max(1,Math.round(h.length*ppq/4)));
          const vel=Math.min(127,Math.max(1,Math.round(127*h.velocity*(h.opts.levels[lane]??1))));
          const key={kick:36,clap:['dnb','hard','dubstep'].includes(h.opts.style)?38:39,
            hat:h.opts.open?46:42,perc:h.opts.variant%2?56:50,fx:60}[lane]??h.midi;
          for(const pitch of Array.isArray(key)?key:[key]) {
            const note=Math.max(0,Math.min(127,Math.round(pitch)));
            // Stop overlapping copies of a note before retriggering it.
            const off=pending.get(note);
            if (off && off.tick>tick) off.tick=tick;
            const close={tick:stop,order:1,data:[128|channel,note,0]};
            events.push({tick,order:2,data:[144|channel,note,vel]},close);
            pending.set(note,close);
          }
        }
      });
      track(names[index],events);
    });
    return new Blob(chunks,{type:'audio/midi'});
  }

  // WAVE/PCM. One frame = one sample for each of two channels. Small output
  // chunks keep peak memory bounded even for eight long 24-bit stems.
  function header(frames,rate,bits) {
    const out=new DataView(new ArrayBuffer(44));
    const bytes=bits/4, size=frames*bytes;
    const id=(at,name)=>new Uint8Array(out.buffer,at,4).set(ascii(name));
    const u32=(at,n)=>out.setUint32(at,n,true);
    const u16=(at,n)=>out.setUint16(at,n,true);
    id(0,'RIFF');u32(4,size+36);id(8,'WAVE');id(12,'fmt ');u32(16,16);
    u16(20,1);u16(22,2);u32(24,rate);u32(28,rate*bytes);u16(32,bytes);
    u16(34,bits);id(36,'data');u32(40,size);
    return new Uint8Array(out.buffer);
  }
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  async function encode(buffer,start,frames,rate,bits,stem,progress,signal) {
    const parts=[];
    let crc=-1;
    function append(bytes) {
      if(stem) for(let i=0;i<bytes.length;i++) crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
      parts.push(new Blob([bytes]));
    }
    append(header(frames,rate,bits));
    const left=buffer?.getChannelData(0), right=buffer?.getChannelData(1);
    let volume=stem ? .5 : 1;
    if(buffer) {
      // Use the next cycle's matching attack for a tiny overlap at the
      // boundary. Both ends now join the same continuous rendered waveform.
      const overlap=Math.round(rate*.006);
      for(let i=0;i<overlap;i++) {
        const fade=.5+.5*Math.cos(i*Math.PI/overlap);
        for(const channel of [left,right])
          channel[start+i]+=fade*(channel[start+frames+i]-channel[start+i]);
      }
      let peak=0;
      for(let i=start;i<start+frames;i++) peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
      if(!Number.isFinite(peak))throw new Error('音频渲染异常');
      if(peak*volume>.997)volume=.997/peak;
    }
    const scale=volume*2**(bits-1), block=131072;
    for(let i=0;i<frames;i+=block) {
      abortIfNeeded(signal);
      const n=Math.min(block,frames-i);
      const out=new Uint8Array(n*bits/4);
      if(buffer) {
        let p=0;
        for(let j=start+i;j<start+i+n;j++){
          const a=Math.round(left[j]*scale), b=Math.round(right[j]*scale);
          out[p++]=a;out[p++]=a>>8;if(bits===24)out[p++]=a>>16;
          out[p++]=b;out[p++]=b>>8;if(bits===24)out[p++]=b>>16;
        }
      }
      append(out);
      progress((i+n)/frames);
      if(i%(block*4)===0)await waitForUI();
    }
    return {blob:new Blob(parts,{type:'audio/wav'}),crc:(~crc)>>>0};
  }

  // Integrate the grid once for the whole export. Round the cycle, never each
  // step, to the sample grid. Negative cycles supply tails into the first bar.
  function timeline(song,bpm,rate) {
    const count=song.length*16;
    if(!song.some(b=>b.tempos)){
      const frames=Math.round(rate*song.length*240/bpm);
      const stepTime=frames/(rate*count);
      const preroll=Math.max(4,Math.ceil(6/(16*stepTime)));
      return {frames,stepTime,preroll,first:Math.round(preroll*16*stepTime*rate)};
    }
    const seconds=[0];
    for(const bar of song)for(let i=0;i<16;i++)
      seconds.push(seconds.at(-1)+15/(bar.tempos?.[i]??bpm));
    const frames=Math.round(seconds[count]*rate);
    const scale=frames/(rate*seconds[count]);
    function time(step){
      const cycle=Math.floor(step/count);
      const pos=step-cycle*count, n=Math.floor(pos);
      const inside=seconds[n]+(pos-n)*(seconds[n+1]-seconds[n]);
      return cycle*frames/rate+inside*scale;
    }
    let preroll=4;
    while(-time(-preroll*16)<6)preroll++;
    return {frames,time,preroll,first:Math.ceil(-time(-preroll*16)*rate)};
  }

  async function audioPass(song,grid,rate,bits,lane,progress,signal) {
    const stem=tracks.includes(lane);
    const wants=h=>lane==='mix'||h.lane===lane||(lane==='drums'&&drums.has(h.lane));
    const {frames,time,stepTime,preroll,first}=grid;
    if(!song.some(b=>b.events.some(wants)))return encode(null,0,frames,rate,bits,stem,progress,signal);
    // Pre-roll the end of the target loop, not preceding bars of the song.
    // This keeps the stereo echoes, reverb, pump and glide across the splice.
    const mastered=!stem&&!!window.RaveEngine?.masterChain;
    const start=first+(mastered?Math.round((RaveEngine.masterLatency??.012)*rate):0);
    const ctx=new OfflineAudioContext(2,start+frames+Math.ceil(.008*rate),rate);
    const output=mastered?RaveEngine.masterChain(ctx,ctx.destination):ctx.destination;
    const synth=new RaveSynth(ctx,output);
    let progressTimer;
    try {
      for(let i=-preroll;i<=song.length;i++) {
        abortIfNeeded(signal);
        const {events,section}=song[(i%song.length+song.length)%song.length];
        const base=Math.max(0,first/rate+(time?time(i*16):i*16*stepTime));
        if(section!=='Build')synth.cutRise(base);
        for(const h of events) {
          const ghostKick=stem&&lane!=='kick'&&h.lane==='kick';
          if(!ghostKick&&!wants(h))continue;
          const step=i*16+h.time;
          const at=time?Math.max(0,first/rate+time(step)):base+h.time*stepTime;
          if(at>=ctx.length/rate) continue;
          const span=Math.min(song.length*16,h.length);
          const length=time?time(step+span)-time(step):span*stepTime;
          synth.hit(h.lane,at,length,h.midi,h.velocity,{...h.opts,ghostKick});
        }
        if((i+preroll)%6===5)await waitForUI();
      }
      progressTimer=setInterval(()=>progress(.85*ctx.currentTime*rate/ctx.length),120);
      const audio=await ctx.startRendering();
      clearInterval(progressTimer);
      abortIfNeeded(signal);
      return await encode(audio,start,frames,rate,bits,stem,x=>progress(.85+x*.15),signal);
    }finally {
      clearInterval(progressTimer);
      synth.dispose();
    }
  }

  // ZIP STORE, one aligned WAV per lane. File contents remain Blob parts
  // rather than being copied to a second archive-sized ArrayBuffer.
  function zip(files) {
    const parts=[],directory=[];
    let offset=0,total=0;
    files.forEach(({blob,crc},i)=>{
      const name=ascii('0'+(i+1)+'-'+names[i]+'.wav');
      const make=central=>{
        const v=new DataView(new ArrayBuffer(central?46:30));
        const k=central?2:0;
        v.setUint32(0,central?0x02014b50:0x04034b50,true);
        if(central) {
          v.setUint16(4,20,true);
          v.setUint32(42,offset,true);
        }
        v.setUint16(k+4,20,true);
        v.setUint16(k+12,33,true); // DOS epoch, January 1 1980
        v.setUint32(k+14,crc,true);
        v.setUint32(k+18,blob.size,true);
        v.setUint32(k+22,blob.size,true);
        v.setUint16(k+26,name.length,true);
        return v.buffer;
      };
      parts.push(make(false),name,blob);
      directory.push(make(true),name);
      offset+=30+name.length+blob.size;
      total+=46+name.length;
    });
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
    end.setUint32(12,total,true);end.setUint32(16,offset,true);
    return new Blob([...parts,...directory,end.buffer],{type:'application/zip'});
  }

  async function render({settings,bar=0,bars=4,bits=24,type='mix',sampleRate=48000,pattern,progress=()=>{},signal}) {
    const bpm=Number(settings.bpm);
    bars=Number(bars);bits=Number(bits);sampleRate=Number(sampleRate);
    if(![4,8,16,32].includes(bars)||![16,24].includes(bits)||
       ![44100,48000,88200,96000].includes(sampleRate)||!(bpm>=60&&bpm<=210)||
       !['midi','mix','drums','stems'].includes(type))throw new RangeError('导出参数无效');
    abortIfNeeded(signal);
    const song=snapshot(settings,pattern,bar,bars);
    progress(0);
    if(type==='midi'){
      const midi=midiFile(song,bpm);
      progress(1);
      return midi;
    }
    const lanes=type==='stems'?tracks:[type];
    const grid=timeline(song,bpm,sampleRate);
    const files=[];
    for(const lane of lanes){
      abortIfNeeded(signal);
      await waitForUI();
      const update=x=>progress((files.length+x)/lanes.length);
      files.push(await audioPass(song,grid,sampleRate,bits,lane,update,signal));
    }
    abortIfNeeded(signal);
    return type==='stems'?zip(files):files[0].blob;
  }

  function videoCodec() {
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||
       !window.AudioContext?.prototype.createMediaStreamDestination)return null;
    // Prefer H.264/AAC for native macOS playback and seekable duration.
    return ['video/mp4;codecs=avc1.42E028,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/mp4','video/webm']
      .find(m=>MediaRecorder.isTypeSupported(m));
  }
  function video(canvas,ctx,master) {
    const mimeType=videoCodec();
    if(!mimeType)throw new Error('浏览器不支持画面录制');
    const sink=ctx.createMediaStreamDestination();
    const chunks=[];
    let stream,recorder,error,result;
    function cleanup(){
      try{ master.disconnect(sink); }catch{}
      for(const t of stream?.getTracks()||[])t.stop();
      for(const t of sink.stream.getTracks())t.stop();
    }
    try {
      stream=canvas.captureStream(30);
      stream.addTrack(sink.stream.getAudioTracks()[0]);
      master.connect(sink);
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6000000,audioBitsPerSecond:192000});
      const finished=new Promise(resolve=>recorder.onstop=resolve);
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      recorder.onerror=e=>{error=e.error||new Error('画面录制失败')};
      recorder.start(1000);
      stream.getVideoTracks()[0].requestFrame?.();
      return {
        extension:mimeType.includes('mp4')?'mp4':'webm',
        stop(){
          if(result)return result;
          result=finished.then(()=>{
            if(error)throw error;
            if(!chunks.length)throw new Error('录制时间过短');
            return new Blob(chunks,{type:mimeType.split(';')[0]});
          }).finally(()=>{chunks.length=0;cleanup()});
          if(recorder.state!=='inactive')recorder.stop();
          return result;
        }
      };
    }catch(e){cleanup();throw e}
  }
  window.RaveExport={render,video,videoSupported:()=>!!videoCodec()};
})();
