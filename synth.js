// INFINITE RAVE • all sound sources are synthesized locally, including the drum kit and room.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const connect = (node, dest) => {
    node.connect(dest);
    return node;
  };
  function gain(ctx, dest, value) {
    const g = connect(ctx.createGain(), dest);
    g.gain.value = value;
    return g;
  }
  function pan(ctx, dest, position) {
    if (!ctx.createStereoPanner) return dest;
    const p = connect(ctx.createStereoPanner(), dest);
    p.pan.value = position;
    return p;
  }
  function filter(ctx, dest, type, freq, q) {
    const f = connect(ctx.createBiquadFilter(), dest);
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }
  function osc(ctx, dest, type, freq, t, end) {
    const osc = connect(ctx.createOscillator(), dest);
    if (typeof type === 'string') osc.type = type;
    else osc.setPeriodicWave(type);
    osc.frequency.setValueAtTime(freq, t);
    osc.start(t);
    osc.stop(end);
    return osc;
  }
  function envelope(ctx, dest, t, peak, attack, decay, sustain, duration, release) {
    const g = gain(ctx, dest, 0);
    const gate = t + Math.max(duration, attack + .001);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(peak * sustain, Math.min(t + attack + decay, gate));
    g.gain.setValueAtTime(peak * sustain, gate);
    g.gain.exponentialRampToValueAtTime(.00001, gate + release);
    return g;
  }

  // Render the short percussion transients once. The seed keeps offline and live renders identical.
  function kit(ctx) {
    const sr = ctx.sampleRate;
    let seed = 192837;
    function noise() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    }
    function render(seconds, sample, channels = 1) {
      const buf = ctx.createBuffer(channels, Math.ceil(sr * seconds), sr);
      for (let k = 0; k < channels; k++) {
        const out = buf.getChannelData(k);
        for (let i = 0; i < out.length; i++) out[i] = sample(i / sr, k);
      }
      return buf;
    }
    function kick(drive, decay, thump) {
      return render(.54, t => {
        const p = tau * (52 * t + 1.45 * (1 - Math.exp(-155 * t)) + 1.6 * (1 - Math.exp(-36 * t)));
        const body = Math.sin(p) + thump * Math.sin(2 * p + .5) * Math.exp(-8 * t);
        const click = noise() * .16 * Math.exp(-700 * t);
        return (click + Math.tanh(drive * body) * .58 * Math.exp(-decay * t * t)) * Math.min(1, t * 5500);
      });
    }
    let lo = 0, hi = 0;
    function clap(snare) {
      return render(.45, t => {
        const n = noise();
        lo += .13 * (n - lo);
        hi += .57 * (n - hi);
        // Three staggered palms, then the diffused tail.
        const palm = t < .029 ? Math.exp(-280 * (t % .01)) : .9 * Math.exp(-20 * (t - .029));
        const snap = snare ? .85 * Math.exp(-24 * t) + palm * .35 : palm;
        const tone = Math.sin(tau * (180 * t + .75 * (1 - Math.exp(-92 * t))));
        const wire = Math.sin(tau * t * 323);
        return (.48 * (hi - lo) * snap + .09 * (n - hi) * Math.exp(-21 * t)
          + (snare ? .245 : .09) * (tone + .42 * wire) * Math.exp(-28 * t)) * Math.min(1, t * 1600);
      });
    }
    const hat = render(.53, t => {
      const x = noise() * .72 + .32 * Math.sign(Math.sin(tau * 5641 * t) * Math.sin(tau * 953 * t))
        + .24 * Math.sign(Math.sin(tau * 8175 * t) * Math.sin(tau * 1191 * t));
      lo += .6 * (x - lo);
      hi += .53 * (x - lo - hi);
      return (x - lo - hi) * .94 * (1 + Math.exp(-380 * t));
    });
    function spectralFrame(frame) {
      // Fractional formants swept across the harmonic series. The browser
      // interpolates a band-limited wavetable for each oscillator frequency.
      const harmonics = Float32Array.from({length:65}, (_,h) => {
        if (!h) return 0;
        const formant=3+10*frame;
        const distance=(h-formant)/(1+frame*2);
        return (h%2 ? 1 : .55)/h + Math.exp(-.5*distance*distance)*.38;
      });
      return ctx.createPeriodicWave(new Float32Array(harmonics.length),harmonics);
    }
    const grains = render(.26,t => {
      const pitch = tau*220*t;
      return (.67*Math.sin(pitch) + .24*Math.sin(2.003*pitch) + .21*Math.sin(3.002*pitch)
        + .15*Math.sin(4.006*pitch)*Math.sin(35*t)+.067*noise())*Math.exp(-4*t);
    });
    const snare = clap(true);
    const forward = snare.getChannelData(0);
    const reverse = ctx.createBuffer(1,forward.length,sr);
    reverse.getChannelData(0).set(forward.slice().reverse());
    return {
      grains, waves: [.04,.32,.64,1].map(spectralFrame),
      knock: render(.13,t => {
        const body = Math.sin(tau*(110*t+1.6*(1-Math.exp(-125*t))));
        const edge = Math.sin(tau*(1170*t+3.7*(1-Math.exp(-400*t))));
        return (.32*body*Math.exp(-59*t)+(.18*edge+.12*noise())*Math.exp(-280*t))*Math.min(1,t*3200);
      }),
      metal: render(.45,t => {
        const p=tau*t;
        const fm=Math.sin(6221*p+2.3*Math.sin(7337*p))+.75*Math.sin(8239*p+1.7*Math.sin(4077*p));
        return (.4*fm+.17*noise())*Math.exp(-t*10);
      }),
      hat, kick: kick(1.6, 53, .14), hard: kick(3.7, 29, .31), short: kick(1.7, 105, .11),
      snare, reverse, clap: clap(false),
      air: render(2, noise),
      room: render(1.85, t => t < .018 ? 0 : .022 * noise() * Math.exp(-3.7 * t), 2)
    };
  }

  const kits = new WeakMap();
  const initial = {
    cutoff:.5, resonance:.5, distortion:.5, sidechain:.5, delay:.5, width:.5,
    reverb:.5, atmosphere:.5, acid:.5, aggression:.5, timbre:'auto',
    step:0, bar:0, variant:0, bpm:132, energy:.78, darkness:.62
  };
  window.RaveSynth = class RaveSynth {
    constructor(ctx, output) {
      this.ctx = ctx;
      if (!kits.has(ctx)) kits.set(ctx, kit(ctx));
      this.kit = kits.get(ctx);
      this.master = gain(ctx, output, 1);
      // Decode mid plus a variable side component. At zero width the bus is
      // mono. Mid remains at unity through stereo changes (important for sub).
      const split=ctx.createChannelSplitter(2);
      const merge=ctx.createChannelMerger(2);
      merge.connect(this.master);
      this.stereo = gain(ctx,split,1);
      this.stereo.channelCount=2;
      this.stereo.channelCountMode='explicit';
      const mono=ctx.createGain();
      mono.gain.value=.5;
      mono.connect(merge,0,0);mono.connect(merge,0,1);
      this.side=ctx.createGain();
      this.side.gain.value=.5;
      this.side.connect(merge,0,0);
      const invert=ctx.createGain();
      invert.gain.value=-1;
      this.side.connect(invert).connect(merge,0,1);
      split.connect(mono,0,0);split.connect(mono,1,0);
      split.connect(this.side,0,0);
      split.connect(gain(ctx,this.side,-1),1,0);
      this.duck = gain(ctx, this.stereo, 1);

      this.ambience = gain(ctx,this.duck,1);
      const room = connect(ctx.createConvolver(), this.ambience);
      room.normalize = false;
      room.buffer = this.kit.room;
      const high = filter(ctx, room, 'highpass', 310, -3);
      this.room = filter(ctx, high, 'lowpass', 5600, -3);

      // Two finite taps, with no feedback graph left running between notes.
      this.echo = ctx.createBiquadFilter();
      this.echo.type = 'highpass';
      this.echo.frequency.value = 400;
      this.echo.Q.value = -3;
      this.repeat=gain(ctx,this.duck,1);
      const shaded = filter(ctx, this.repeat, 'lowpass', 4400, -3);
      this.repeat.connect(gain(ctx, this.room, .62));
      this.taps = [-.68, .68].map((pos, i) => {
        const vol = gain(ctx, pan(ctx, shaded, pos), i ? .17 : .36);
        const tap = connect(ctx.createDelay(3), vol);
        this.echo.connect(tap);
        return tap;
      });
      this.bpm = 0;
      this.previousBass = null;
      this.lastParams = {};

      // A mono saturation bus lets overlapping filter tails interact without clipping the sub.
      const saturator=connect(ctx.createWaveShaper(), gain(ctx, this.duck, .216));
      saturator.curve = Float32Array.from({length: 2049}, (_, i) => Math.tanh((i / 1024 - 1) * 2.2));
      this.drive=gain(ctx,saturator,1);
    }

    dispose() {
      this.master.disconnect();
    }

    source(buf, dest, time, rate, end, loop = false, offset=0) {
      const s = connect(this.ctx.createBufferSource(), dest);
      s.buffer = buf;
      s.loop = loop;
      s.playbackRate.value = rate;
      s.start(time, offset);
      if (end) s.stop(end);
    }

    controls(t, o, beat) {
      const write = (name,node,value)=>{
        if (this.lastParams[name]===value) return;
        if (this.lastParams[name]===undefined) node.gain.value=value;
        else node.gain.setTargetAtTime(value,t,.022);
        this.lastParams[name]=value;
      };
      write('width',this.side,o.width<.5 ? o.width : .5+.65*(o.width-.5));
      write('delay',this.repeat,o.delay*1.86);
      write('reverb',this.ambience,o.reverb*(1.45+1.1*o.atmosphere));
      write('drive',this.drive,.37+o.distortion*(.72+o.aggression*1.1)+1.55*Math.max(0,o.distortion-.5));
      if (this.bpm !== o.bpm) {
        this.taps.forEach((tap, i) => {
          const delay = Math.min(2.95, beat * .75 * (i + 1));
          if (this.bpm) tap.delayTime.setTargetAtTime(delay, t, .05);
          else tap.delayTime.value = delay;
        });
        this.bpm = o.bpm;
      }
    }

    hit(lane, t, d, midi, v, opts) {
      const o = {...initial,...opts};
      v *= o.levels?.[lane] ?? 1;
      if (!(v > 0) && !o.ghostKick) return;
      o.darkness=clamp(o.darkness+(o.darknessDelta || 0),0,1);
      o.energy=clamp(o.energy+(o.energyDelta || 0),0,1);
      const c = this.ctx, beat = 60 / o.bpm;
      this.controls(t,o,beat);
      const snare = o.style === 'dnb' || o.style === 'dubstep' || o.style === 'hard' || o.machine>.7;
      switch (lane) {
        case 'kick': {
          const hard = o.style === 'hard';
          const a = this.duck.gain;
          const amount=Math.pow(o.sidechain,.37);
          const floor=1-amount*(hard ? .97:.92);
          const pre=Math.max(0,t-.004);
          if (a.cancelAndHoldAtTime) a.cancelAndHoldAtTime(pre);
          else {
            a.cancelScheduledValues(pre);
            a.setValueAtTime(1,pre);
          }
          a.linearRampToValueAtTime(floor, t + .002);
          a.setValueAtTime(floor, t + beat * .09);
          a.linearRampToValueAtTime(1-amount*(o.style==='psy' ? .04:.31), t+beat*.28);
          a.linearRampToValueAtTime(1,t+beat*(.36+.23*o.sidechain));
          if (o.ghostKick) break;
          if (o.kickDrive!=null) {
            this.technoKick(t,beat,hz(midi),v,o);
            break;
          }
          const buf = hard ? this.kit.hard : o.style === 'psy' || o.style === 'dnb' ? this.kit.short : this.kit.kick;
          const level = hard ? v * .75 : v*.95;
          const vol = gain(c, this.stereo, level);
          vol.gain.setValueAtTime(level, t + beat * (hard ? .61 : .38));
          vol.gain.exponentialRampToValueAtTime(.001, t + beat * (hard ? .86 : .64));
          const tune=clamp(hz(midi) / 52,.82,1.16);
          this.source(buf,vol,t,tune);
          this.source(this.kit.knock,gain(c,vol,.17+.43*o.aggression),t,.9+.3*o.energy);
          if (!hard && o.distortion>.56) {
            this.source(this.kit.hard,gain(c,vol,(o.distortion-.56)*.41),t,tune);
          }
          break;
        }
        case 'clap': {
          const vol = gain(c, this.stereo, v);
          vol.connect(gain(c, this.room, snare ? .29 : .46));
          this.source(snare ? this.kit.snare : this.kit.clap, vol, t, .967 + (o.variant % 5) * .012);
          break;
        }
        case 'hat': {
          const length = o.open ? beat * .68 : .04 + v * .046;
          const dest = pan(c, this.stereo, o.open ? .25 : -.19);
          const vol = gain(c, dest, 0);
          vol.gain.setValueAtTime(.78 * v, t);
          vol.gain.exponentialRampToValueAtTime(.003, t + length - .005);
          vol.gain.linearRampToValueAtTime(0, t + length);
          this.source(this.kit.hat, vol, t, .88 + .016*o.variant+.009*o.step, t + length);
          if(o.open || o.variant%2){
            const sizzle=gain(c,vol,.12+.12*o.aggression);
            this.source(this.kit.metal,sizzle,t,.92+.012*o.step,t+length);
          }
          break;
        }
        case 'perc': {
          const metal = o.variant % 2;
          const len = metal ? .125 : .096;
          const dest = pan(c, this.stereo, metal ? -.39 : .39);
          const vol = envelope(c, dest, t, v * .31, .0009, .047, .14, .049, len - .049);
          vol.connect(gain(c, this.room, .37));
          vol.connect(gain(c, this.echo, .36));
          const pitch = hz(midi) * (metal ? 2 : 1.45);
          const carrier = osc(c, vol, 'sine', pitch * 1.33, t, t + len);
          carrier.frequency.exponentialRampToValueAtTime(pitch, t + .009);
          if (metal && o.machine>.45) {
            const clang=gain(c,vol,.86*o.machine);
            this.source(this.kit.metal,clang,t,.23+.11*o.machine,t+len);
          }
          if (metal) osc(c, gain(c, carrier.frequency, pitch * 2.9), 'sine', pitch * 1.48, t, t + len);
          else osc(c, gain(c, vol, .46), 'triangle', pitch * 2.46, t, t + len);
          break;
        }
        case 'bass': this.bass(t, d, hz(midi), v, o); break;
        case 'lead': this.lead(t, d, hz(midi), v, o); break;
        case 'pad': this.pad(t, d, midi, v, o); break;
        case 'fx': this.fx(t, d, v, o); break;
      }
    }

    technoKick(t, beat, f, v, o) {
      // The renders share a phase contour. Interpolating their gains changes
      // the tail and harmonics without summing three full-level transients.
      const c=this.ctx;
      const hard=o.kickDrive, short=(1-hard)*(1-o.kickDecay);
      const tune=clamp(f/52,.82,1.16);
      const amp=v*(.94-hard*.16);
      const vol=gain(c,this.stereo,amp);
      const release=beat*(.19+o.kickDecay*.54);
      vol.gain.setValueAtTime(amp,t+release);
      vol.gain.exponentialRampToValueAtTime(.0001,t+release+beat*.24);
      for(const [buf,mix] of [[this.kit.hard,hard],[this.kit.short,short],[this.kit.kick,1-hard-short]]){
        if(mix>.007)this.source(buf,gain(c,vol,mix),t,tune);
      }
      this.source(this.kit.knock,gain(c,vol,.11+.49*o.aggression),t,.84+.37*o.energy);
      if(o.rumble>.01){
        // A delayed, filtered kick reflection under the offbeat. This branch
        // stays on the kick stem and never feeds back into the room return.
        const start=t+beat*.17, end=t+beat*.99;
        const rumble=envelope(c,this.stereo,start,v*o.rumble*.28,beat*.19,
          beat*.25,.68,beat*.60,beat*.22);
        const body=filter(c,rumble,'lowpass',97+o.machine*78,1.5);
        this.source(this.kit.hard,body,start,.83*tune,end);
        osc(c,gain(c,body,.24),'triangle',f*1.016,start,end);
      }
    }

    bass(t, d, f, v, o) {
      const c = this.ctx, end = t + d + .026;
      const psy = o.style === 'psy' || o.tight>.55, growl = o.style === 'dubstep' && o.timbre==='auto';
      const reese = o.timbre==='reese' || (o.style==='dnb' && o.timbre==='auto');
      const acid = o.timbre==='acid' ? Math.max(.76,o.acid) : o.acid;
      const slide = o.slide && this.previousBass;
      const start = slide || (psy ? f * 1.44 : f);
      const glide = t + Math.min(d * .52, slide ? .082 : .009);
      this.previousBass = f;
      const tone = (dest, type, ratio) => {
        const a = osc(c, dest, type, start * ratio, t, end);
        a.frequency.exponentialRampToValueAtTime(f * ratio, glide);
      };
      const sub = envelope(c, this.duck, t, .212 * v, .004, d * .68, psy ? .68 : .91, d, .021);
      tone(sub, 'sine', 1);

      const motion = .5 + .5 * Math.sin((o.bar * 16 + o.step) * .111);
      const bright = .2 + .8 * (1 - o.darkness);
      const sweep = o.section === 'Drop' ? 1.55 : o.section === 'Intro' ? .78 : 1;
      const modulation=2**((o.cutoff-.5)*4.8);
      const top=clamp((260+bright*(o.accent?2100:1050)*(.63+motion*.65)*(.48+o.energy*.98)*sweep)*
        modulation*(.46+acid*1.14),170,8100);
      const low = f * (psy ? 1.9 : 2.75);
      const vol = envelope(c, this.drive, t, v * (growl ? .92 : .57), .003, d * .62, psy ? .41 : .76, d, .022);
      const resonance=clamp((reese ? 0 : growl ? 3 : o.accent ? 6 : 2)+o.resonance*15+(acid-.5)*10,-3,22);
      const lp = filter(c,vol,'lowpass',low,resonance);
      lp.frequency.setValueAtTime(low, t);
      if (growl) {
        // Retrigger the resonant sweep on the subdivision during long wobble notes.
        const cycles = Math.max(1, Math.round(d * o.bpm / 60 * (o.accent ? 4 : 2)));
        for (let i = 0; i < cycles; i++) {
          lp.frequency.exponentialRampToValueAtTime(top * 1.5, t + d * (i + .42) / cycles);
          lp.frequency.exponentialRampToValueAtTime(low, t + d * (i + 1) / cycles);
        }
      } else {
        lp.frequency.exponentialRampToValueAtTime(top, t + Math.min(.013, d * .22));
        lp.frequency.exponentialRampToValueAtTime(low, t + Math.min(d, psy ? .068 : reese ? .6 : .08+.26*acid));
      }
      if (reese || growl) {
        tone(gain(c, lp, .58), 'sawtooth', 1.977);
        tone(gain(c, lp, .58), 'sawtooth', 2.023);
        if (growl) tone(gain(c, lp, .47), 'square', 3);
      } else if (o.timbre==='fm') {
        const carrier=osc(c,lp,'sine',2*f,t,end);
        const mod=envelope(c,carrier.frequency,t,f*(1.4+4*o.aggression),.002,.13,.23,d,.023);
        osc(c,mod,'sine',f*3,t,end);
      } else if (o.timbre==='dust' || o.timbre==='glass') {
        tone(lp,this.kit.waves[Math.min(3,Math.floor((motion+o.cutoff)*2))],1);
      } else {
        tone(lp, (o.timbre==='acid' || (o.style==='house' && o.variant%2)) ? 'square' : 'sawtooth', 1);
        if (acid>.62) tone(gain(c,lp,(acid-.62)*.61),'sawtooth',2.003);
      }
    }

    lead(t, d, f, v, o) {
      const c = this.ctx;
      const wide = o.timbre==='supersaw' || (o.timbre==='auto'&&(o.style==='house'||o.style==='hard'));
      const bell = o.timbre==='fm' || (o.timbre==='auto'&&(o.style==='dnb'||o.style==='dubstep'));
      const glass=o.timbre==='glass', dust=o.timbre==='dust';
      const release = glass ? .31 : wide ? .19 : .095;
      const length = d + release;
      const dest = pan(c, this.duck, Math.sin(o.bar * .71 + o.step * .33) * .24);
      const vol = envelope(c, dest, t, .327 * v, .005, glass ? .049:.173, wide ? .6 : .34, d, release);
      vol.connect(gain(c, this.room, .51));
      vol.connect(gain(c, this.echo, .84));
      const top=clamp((f*2.7+(1450+o.energy*4100)*(1-o.darkness*.79)*(o.accent?1.3:1))*
        (2**((o.cutoff-.5)*4.4)),f*.86,12100);
      const lp = filter(c, vol, 'lowpass', top, (wide ? -2 : 0)+8*o.resonance);
      lp.frequency.setValueAtTime(top, t);
      lp.frequency.exponentialRampToValueAtTime(f * 1.25, t + Math.min(.32, length));
      if (bell) {
        const carrier = osc(c, lp, 'sine', f, t, t + length);
        const mod = envelope(c, carrier.frequency, t, f * 2, .002, .22, .064, d, release);
        osc(c, mod, 'sine', 3.002 * f, t, t + length);
      } else if (wide) {
        for (const cents of [-18,-7,0,7,18]) {
          osc(c,gain(c,pan(c,lp,cents/21),cents===0 ? .32:.229),'sawtooth',f*2**(cents/1200),t,t+length);
        }
      } else if (glass || dust || (o.timbre==='auto' && o.style==='psy')) {
        // Morph across adjacent frames, independently of pitch and envelope.
        const waves=this.kit.waves;
        const index=clamp((1-o.darkness)*1.6+o.cutoff+.48*Math.sin(.4*o.bar+o.step),0,2.99);
        const a=Math.floor(index), blend=index-a;
        const left=gain(c,lp,1-blend),right=gain(c,lp,blend);
        left.gain.setValueAtTime(1-blend,t);right.gain.setValueAtTime(blend,t);
        left.gain.linearRampToValueAtTime(1,t+d);right.gain.linearRampToValueAtTime(0,t+d);
        osc(c,left,waves[a],f,t,t+length);osc(c,right,waves[a+1],f,t,t+length);
        if (glass) osc(c,gain(c,lp,.26),'sine',f*3.004,t,t+length);
      } else {
        osc(c, gain(c, lp, .78), 'sawtooth', f, t, t + length);
        osc(c, gain(c, lp, .31), 'square', f * 2.008, t, t + length);
      }
    }

    pad(t, d, chord, v, o) {
      const c = this.ctx, release = o.section === 'Break' ? 1.1 : .57;
      if(o.chordStab){
        const tail=.095+o.reverb*.17;
        const vol=envelope(c,this.duck,t,.35*v/Math.sqrt(chord.length),.004,.086,.24,d,tail);
        vol.connect(gain(c,this.echo,.82));
        vol.connect(gain(c,this.room,.62));
        const lp=filter(c,vol,'lowpass',930+o.cutoff*4700,o.resonance*5);
        lp.frequency.setValueAtTime(lp.frequency.value,t);
        lp.frequency.exponentialRampToValueAtTime(360,t+d+.05);
        chord.forEach((midi,i)=>{
          const f=hz(midi);
          osc(c,pan(c,lp,i%2?.26:-.26),'sawtooth',f,t+d+tail);
          osc(c,gain(c,lp,.45),'triangle',f*1.004,t+d+tail);
        });
        return;
      }
      const vol = envelope(c, this.duck, t, .29 * v / Math.sqrt(chord.length), Math.min(.32, d * .45), d * .39, .76, d, release);
      vol.connect(gain(c, this.room, .76));
      const lp = filter(c, vol, 'lowpass', 570, 1);
      lp.frequency.setValueAtTime(570, t);
      lp.frequency.exponentialRampToValueAtTime((780 + (1-o.darkness)*2600)*(.32+1.38*o.cutoff), t+d*.67);
      lp.frequency.exponentialRampToValueAtTime(430, t + d + release);
      chord.forEach((midi, i) => {
        const dir = i % 2 ? -1 : 1;
        const f = hz(midi);
        osc(c, gain(c, pan(c, lp, dir * .7), .59), 'sawtooth', f * .9967, t, t + d + release);
        osc(c, gain(c, pan(c, lp, -dir * .7), .56), 'triangle', f * 1.0033, t, t + d + release);
      });
      if (o.atmosphere>.61 || o.timbre==='dust' || o.mode==='deep') {
        // Read short, windowed pieces of a synthesized pitched texture. The
        // scattered, seeded starts keep the grain cloud identical in exports.
        const count=Math.min(32,Math.ceil(d*(o.timbre==='dust'?15:8)));
        for(let i=0;i<count;i++){
          const x=(Math.sin(i*73.18+o.bar*.37+o.variant)+1)*.5;
          const at=t+(i+x*.74)*d/count;
          const rate=hz(chord[i%chord.length])/220*(x<.25 ? .5:1);
          const len=Math.min(.16,.17/rate,.082+x*.06);
          const node=pan(c,vol,x*2-1);
          const amp=envelope(c,node,at,(o.timbre==='dust' ? .65:.41)*(.55+o.atmosphere),
            len*.32,len*.27,.72,len*.64,len*.36);
          this.source(this.kit.grains,amp,at,rate,at+len,false,x*.066);
        }
      }
    }

    cutRise(t) {
      // A tempo change or loop can bring the next section forward.
      if (this.rise) {
        this.rise.gain.setTargetAtTime(0, Math.max(0,t-.024), .004);
        this.rise = null;
      }
    }

    fx(t, d, v, o) {
      const c = this.ctx, up = o.section === 'Build';
      const len = !up && (o.section === 'Drop' || o.section === 'Break') ? 2.55 : Math.max(.18, d);
      const gate = gain(c,this.duck,1);
      if(up)this.rise=gate;
      const vol = gain(c,gate,0);
      gate.connect(gain(c,this.room,.91));
      vol.gain.setValueAtTime(0, t);
      vol.gain.linearRampToValueAtTime(v * .28, t + (up ? len - .055 : .018));
      vol.gain.exponentialRampToValueAtTime(.0001, t + len);
      const bp = filter(c, vol, 'bandpass', up ? 320 : 7800, .87);
      bp.frequency.setValueAtTime(bp.frequency.value, t);
      bp.frequency.exponentialRampToValueAtTime(up ? 8500 : 410, t + len);
      this.source(this.kit.air, bp, t, 1, t + len, true);
      if (up) {
        const rise = osc(c, gain(c, vol, .177), 'triangle', 110, t, t + len);
        rise.frequency.exponentialRampToValueAtTime(1760, t + len);
        const swell=Math.min(len*.66,1.7);
        const reverse=gain(c,gate,.0001);
        reverse.gain.setValueAtTime(.0001,t+len-swell);
        reverse.gain.exponentialRampToValueAtTime(.152*v,t+len-.051);
        reverse.gain.linearRampToValueAtTime(0,t+len-.015);
        this.source(this.kit.air,filter(c,reverse,'bandpass',2240,1),t+len-swell,.77,t+len);
        const rate=clamp(o.bpm/180,.62,1.31);
        const start=t+len-.029-this.kit.reverse.duration/rate;
        if(start>t) this.source(this.kit.reverse,gain(c,gate,v*.61),start,rate);
      } else if(o.section==='Drop'){
        const boom=envelope(c,gate,t,v*.24,.012,.48,.13,.5,.58);
        const impact=osc(c,boom,'sine',104,t,t+1.08);
        impact.frequency.exponentialRampToValueAtTime(35,t+.56);
        const crash=envelope(c,gate,t,v*.14,.003,.24,.24,.29,.69);
        this.source(this.kit.metal,crash,t,.69,t+.98);
      }
    }
  };
})();
