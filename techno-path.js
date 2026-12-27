// Addressable by bar and subdivision. No timers or mutable playback state:
// both decks, offline bounces and seeking see the same route for a seed.
(() => {
  'use strict';
  const ids=['detroit','minimal','dub','hypnotic','deep','melodic','acid','industrial','hard','raw','peak','schranz','psy','ambient'];
  const modes=['lock','drift','explore','journey','fusion'];
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const smooth=x=>x*x*(3-2*x);
  const init=()=>({
    enabled:false,mode:'lock',id:'hypnotic',bars:16,minutes:60,start:0,follow:true,
    weights:{hypnotic:40,industrial:30,acid:20,melodic:10}
  });

  function clean(input){
    const cfg=init();
    if(!input || typeof input!=='object')return cfg;
    cfg.enabled=input.enabled===true;
    cfg.follow=input.follow!==false;
    if(modes.includes(input.mode))cfg.mode=input.mode;
    if(ids.includes(input.id))cfg.id=input.id;
    if([4,8,16,32,64,128].includes(input.bars))cfg.bars=input.bars;
    if([30,60,120].includes(input.minutes))cfg.minutes=input.minutes;
    // A negative origin represents a skip ahead; unlike bar it can precede 0.
    if(Number.isSafeInteger(input.start))cfg.start=clamp(input.start,-1e9,1e9);
    if(input.weights&&typeof input.weights==='object'&&!Array.isArray(input.weights)){
      cfg.weights={};
      for(const id of ids){
        const n=input.weights[id];
        if(Number.isFinite(n)&&n>0)cfg.weights[id]=clamp(n,1e-6,100);
      }
      if(!Object.keys(cfg.weights).length)cfg.weights[cfg.id]=100;
    }
    return cfg;
  }

  // Undirected links group close rhythm, timbre and tempo neighbours.
  const graph=Object.fromEntries(ids.map(id=>[id,[]]));
  for(const line of [
    'ambient dub deep melodic',
    'dub deep minimal melodic',
    'deep minimal detroit hypnotic melodic',
    'minimal melodic detroit hypnotic',
    'detroit raw melodic peak',
    'melodic peak',
    'hypnotic raw psy acid',
    'raw industrial peak acid',
    'peak industrial acid psy',
    'psy industrial acid',
    'acid industrial hard',
    'industrial hard schranz',
    'hard schranz'
  ]){
    const [a,...neighbours]=line.split(' ');
    for(const b of neighbours){graph[a].push(b);graph[b].push(a)}
  }

  function hash(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  const cache=new Map();
  function block(mode,origin,seed,index){
    const key=[mode,origin,seed,index].join('/');
    if(cache.has(key))return cache.get(key);
    // Coprime strides visit every possible block anchor. The next anchor is
    // known without replaying the previous blocks when seeking hours ahead.
    const stride=[1,3,5,9,11,13][hash(seed)%6];
    const pos=ids.indexOf(origin)+index*stride;
    const first=ids[pos%ids.length], next=ids[(pos+stride)%ids.length];
    let state=hash(seed^Math.imul(index+1,0x9e3779b1));
    const random=n=>hash(++state)%n;
    let path;
    if(mode==='explore'){
      // A full bag per pass; never repeat a style across a bag boundary.
      path=ids.filter(id=>id!==first);
      for(let i=path.length-1;i>0;i--){
        const j=random(i+1);
        [path[i],path[j]]=[path[j],path[i]];
      }
      if(path.at(-1)===next)path.reverse();
      path.unshift(first);
    }else{
      // A constrained walk. Back-propagate the nodes which can reach the
      // upcoming anchor in exactly d hops. Never teleport on block changes.
      const reachable=[new Set([next])];
      while(reachable.at(-1).size<ids.length)
        reachable.push(new Set([...reachable.at(-1)].flatMap(id=>graph[id])));
      path=[first];
      while(path.length<28){
        const allowed=reachable[28-path.length];
        const options=graph[path.at(-1)].filter(id=>!allowed||allowed.has(id));
        // Prefer the freshest neighbour, with seeded tie-breaking.
        let fresh=options;
        for(let age=2;age<=5;age++){
          const choices=fresh.filter(id=>id!==path.at(-age));
          if(choices.length)fresh=choices;
        }
        path.push(fresh[random(fresh.length)]);
      }
    }
    if(cache.size>=12)cache.delete(cache.keys().next().value);
    cache.set(key,path);
    return path;
  }

  // [style, minute in the one-hour set, target BPM]. Keep full bars at
  // every boundary, including when the authored set scales to 30 or 120 min.
  const tour=[
    ['deep',0,124],['minimal',8,128],['hypnotic',15,133],['acid',23,138],
    ['industrial',31,142],['hard',40,150],['peak',48,140],['melodic',55,126]
  ];
  const pages=tour.map((_,i)=>Array.from({length:6},(_,j)=>tour[(i+j)%tour.length][0]));
  const tours=new Map();
  function itinerary(minutes){
    if(tours.has(minutes))return tours.get(minutes);
    let bars=0;
    const sections=tour.map(([,minute,tempo],i)=>{
      const target=((tour[i+1]?.[1]??60)-minute)*minutes;
      const period=15/tempo, diff=15/tour[(i+1)%tour.length][2]-period;
      // A bar contains 16 periods. For a smoothstep fade over the last
      // 4 subdivisions per bar of length, the sum of its weights is (4L-1)/2.
      const length=Math.round((target+diff/2)/(16*period+2*diff));
      const seconds=length*16*period+diff*(4*length-1)/2;
      const correction=(target-seconds)/(length*16);
      const entry={start:bars,length,period,diff,correction};
      bars+=length;
      return entry;
    });
    const result={bars,sections};
    tours.set(minutes,result);
    return result;
  }
  function journey(cfg,bar,step,bpm){
    let i,elapsed,length,cycleBars,segment,cycleProgress;
    if(cfg.follow){
      const plan=itinerary(cfg.minutes);
      cycleBars=plan.bars;
      const position=bar%cycleBars;
      i=plan.sections.findIndex(s=>position<s.start+s.length);
      segment=plan.sections[i];
      elapsed=position-segment.start;
      length=segment.length;
    }else{
      // With a fixed external tempo, round *absolute* downbeats to the
      // nearest bar so fractional bars never accumulate across long sets.
      const exact=bpm*cfg.minutes/4;
      let cycle=Math.floor(bar/exact);
      if(bar>=Math.round(exact*(cycle+1)))cycle++;
      const boundary=j=>Math.round(exact*cycle+exact*(tour[j]?.[1]??60)/60);
      i=0;
      while(i<tour.length-1&&bar>=boundary(i+1))i++;
      elapsed=bar-boundary(i);
      length=boundary(i+1)-boundary(i);
      cycleBars=boundary(tour.length)-boundary(0);
      cycleProgress=(bar-boundary(0)+step/16)/cycleBars;
    }
    const progress=(elapsed+step/16)/length;
    const blend=smooth(Math.max(0,4*progress-3));
    let recommended;
    if(segment){
      const {period,diff,correction}=segment;
      // 1-cos sums to N over N samples. Compensate for the rounding of
      // complete bars without a jump in tempo at either end of a segment.
      const extra=correction*(1-Math.cos(2*Math.PI*progress));
      recommended=15/(period+diff*blend+extra);
      // Sum the elapsed clock periods analytically, including the ramp.
      const n=16*length,k=elapsed*16+step,m=4*length,z=Math.max(0,k-(n-m));
      const weights=z*(z-1)*(2*z-1)/(2*m*m)-(z*(z-1))**2/(2*m*m*m);
      const a=Math.PI/n;
      const correctionSum=k-Math.sin(k*a)*Math.cos((k-1)*a)/Math.sin(a);
      cycleProgress=(tour[i][1]*cfg.minutes+k*period+diff*weights+correction*correctionSum)/(cfg.minutes*60);
    }else{
      recommended=tour[i][2]+(tour[(i+1)%tour.length][2]-tour[i][2])*blend;
    }
    return {page:pages[i].slice(),progress,cycleProgress,cycleBars,length,elapsed,blend,recommended};
  }
  function automatic(cfg,bar,step,seed,tempo){
    const size=cfg.mode==='drift'?28:ids.length;
    const length=cfg.bars;
    const elapsed=bar%length,progress=(elapsed+step/16)/length;
    const cycleBars=length*size;
    const index=Math.floor(bar/cycleBars);
    const path=block(cfg.mode,cfg.id,seed,index);
    const j=Math.floor(bar/length)%size;
    const page=path.slice(j,j+6);
    if(page.length<6)page.push(...block(cfg.mode,cfg.id,seed,index+1).slice(0,6-page.length));
    const fade=Math.max(2,length/4);
    const blend=smooth(Math.max(0,(elapsed+step/16-length+fade)/fade));
    const recommended=tempo(page[0])+(tempo(page[1])-tempo(page[0]))*blend;
    return {page,progress,cycleProgress:(bar%cycleBars+step/16)/cycleBars,cycleBars,length,elapsed,blend,recommended};
  }

  function at(s,bar,step=0){
    if(s?.style!=='techno'||s.techno?.enabled!==true)return null;
    const cfg=clean(s.techno);
    const bpm=Number.isFinite(s.bpm)?clamp(s.bpm,60,210):132;
    const tempo=id=>window.TechnoSound.profiles.find(p=>p.id===id).bpm;
    if(cfg.mode==='lock'||cfg.mode==='fusion'){
      const scores=cfg.mode==='fusion'?cfg.weights:{[cfg.id]:100};
      const total=Object.values(scores).reduce((a,b)=>a+b,0);
      let recommended=0,id=Object.keys(scores)[0];
      const weights={};
      for(const [key,value] of Object.entries(scores)){
        weights[key]=value/total;
        recommended+=weights[key]*tempo(key);
        if(value>scores[id])id=key;
      }
      return {id,next:null,weights,page:[id],bpm:cfg.follow?recommended:bpm,recommended,
        progress:0,cycleProgress:0,blend:0,length:0,remaining:0,elapsed:0,cycleBars:0};
    }

    bar=Number.isSafeInteger(bar)?bar:0;
    step=Number.isFinite(step)&&bar>=cfg.start?clamp(step,0,15):0;
    const offset=Math.max(0,bar-cfg.start);
    const info=cfg.mode==='journey'?journey(cfg,offset,step,bpm):
      automatic(cfg,offset,step,s.seed>>>0,tempo);
    const [id,next]=info.page;
    const weights=info.blend?{[id]:1-info.blend,[next]:info.blend}:{[id]:1};
    return {...info,id,next,weights,bpm:cfg.follow?info.recommended:bpm,remaining:info.length-info.elapsed};
  }
  function skip(s,bar){
    const cfg=clean(s?.techno),frame=at(s,bar);
    if(frame?.next)cfg.start=Math.min(bar,cfg.start)-frame.remaining;
    return cfg;
  }
  function stations(s){
    const cfg=clean(s.techno);
    return tour.map(([id,min,target],i)=>({
      id,target,seconds:min*cfg.minutes,
      start:cfg.follow?itinerary(cfg.minutes).sections[i].start:Math.round(s.bpm*cfg.minutes*min/240)
    }));
  }
  window.TechnoPath={init,clean,at,skip,stations};
})();
