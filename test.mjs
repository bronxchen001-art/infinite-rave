// Run with node test.mjs. No browser or external dependencies required.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
globalThis.document = new EventTarget();
await import('./arrangement.js');
await import('./engine.js');
const { getBar, styles } = RaveArrangement;
const config = {energy: .86, darkness: .48, density: .76, seed: 0x42CAFE};
const valid = new Set([...RaveEngine.lanes, 'pad', 'fx']);
assert.equal(styles.length, 6);
for (const { id: style, bpm } of styles) {
  const settings = {...config, style, bpm};
  const engine = new RaveEngine(settings);
  const sections = new Set();
  const patterns = new Set();
  for (let i=0; i<320; i++) {
    const b = engine.pattern(i);
    assert.deepEqual(b.steps, getBar(settings,i).steps);
    assert.equal(b.steps.length,16);
    assert.ok(b.sectionBar>=0 && b.sectionBar<b.sectionBars);
    if(i>=32) assert.notEqual(b.section, 'Intro');
    sections.add(b.section);
    patterns.add(JSON.stringify(b.steps.map(events=>events.map(h=>[h.lane,h.midi]))));
    for (const h of b.steps.flat()) {
      assert.ok(valid.has(h.lane));
      assert.ok(h.velocity>0 && h.velocity<=1);
      assert.ok(h.offset>=0 && h.offset<1);
      assert.ok(h.length>0 && h.length<=64);
      assert.ok([h.midi].flat().every(n=>Number.isInteger(n)&&n>0&&n<128));
    }
  }
  assert.equal(sections.size,5);
  assert.ok(patterns.size>80);
  engine.pins={'kick:0':false, 'lead:0':true};
  engine.invalidate();
  for (let i=0; i<32; i++){
    const hits=engine.pattern(i).steps[0];
    assert.equal(hits.some(h=>h.lane==='kick'),false);
    assert.equal(hits.filter(h=>h.lane==='lead').length,1);
  }
  console.log(style, patterns.size, 'distinct patterns in 320 bars');
}

await import('./intelligence.js');
const s = {...RaveIdeas.init(), ...config, style:'techno', bpm:132};
for (const mode of Object.keys(RaveIdeas.modes)) {
  for(const style of styles) {
    const cfg = {...s, style:style.id, bpm:style.bpm, mode};
    for(let bar=0;bar<128;bar++) {
      const p=RaveEngine.buildPattern(cfg,bar);
      assert.ok(p.sectionBars>0&&p.sectionBar>=0&&p.sectionBar<p.sectionBars);
      assert.equal(p.steps.length,16);
    }
  }
}
const cue={start:6,parts:[['Build',4],['Drop',8]]};
assert.equal(RaveEngine.buildPattern(s,6,{},cue).section,'Build');
assert.equal(RaveEngine.buildPattern(s,10,{},cue).section,'Drop');
const curve=Array.from({length:16},(_,i)=>i/16);
const p=RaveEngine.buildPattern({...s,curves:{cutoff:curve}},1);
assert.equal(p.parameters(2).cutoff,4.5/16);
const taste=new RaveIdeas.Taste();
taste.rate(s,true);
assert.ok(taste.score(s)>.5);
const command=await RaveIdeas.parse('135 BPM 柏林工业 Techno，加入 Acid Bass',s,false);
assert.equal(command.patch.timbre,'acid');
assert.equal(command.patch.bpm,135);
const timed=await RaveIdeas.parse('十分钟内逐渐达到高潮',s,false);
assert.equal(timed.seconds,600);
assert.equal(timed.cue,'Drop');
console.log('Six modes, cues, automation, ratings and command tests passed');

await import('./techno-sound.js');
await import('./techno-path.js');
await import('./techno.js');
await import('./exports.js');
const instrument=(opts={})=>({...s,techno:{...Techno.defaultConfig(),...opts}});
const {at,tempo,retime}=Techno;
const close=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,a+' and '+b+' differ');
assert.equal(Techno.parse(new URLSearchParams('style=techno&seed=42CAFE')).enabled,false);
assert.equal(at({...instrument(),style:'house'},0),null);
assert.deepEqual(Techno.parse(new URLSearchParams()),Techno.defaultConfig());
assert.deepEqual(RaveEngine.buildPattern({...s,techno:Techno.clean()},6).steps,getBar(s,6).steps);
const profiles=TechnoSound.profiles;
assert.equal(profiles.length,14);
const signatures=new Set();
for(const {id,bpm} of profiles){
  const locked=instrument({mode:'lock',id});
  assert.equal(at(locked,7000).id,id);
  assert.equal(tempo(locked,3),bpm);
  const fixed={...locked,techno:{...locked.techno,follow:false}};
  const pattern=RaveEngine.buildPattern(fixed,5);
  assert.deepEqual(pattern.tempos,Array(16).fill(s.bpm));
  assert.deepEqual(pattern.steps,RaveEngine.buildPattern(fixed,5).steps);
  signatures.add(JSON.stringify(pattern.steps.map(row=>row.map(n=>[n.lane,n.midi]))));
  for(let bar=0;bar<48;bar++){
    const b=RaveEngine.buildPattern(locked,bar);
    assert.equal(b.steps.length,16);
    for(const h of b.steps.flat()){
      assert.ok(valid.has(h.lane)&&h.velocity>0&&h.velocity<=1);
      assert.ok(h.offset>=0&&h.offset<1&&h.length>0&&h.length<=64);
      assert.ok([h.midi].flat().every(n=>Number.isInteger(n)&&n>0&&n<128));
    }
  }
}
assert.equal(signatures.size,14);
for(const mode of ['drift','explore']){
  const song=instrument({mode,bars:4});
  const order=[];
  for(let n=0;n<112;n++){
    const bar=n*4,frame=at(song,bar);
    order.push(frame.id);
    assert.equal(frame.next,at(song,bar+4).id);
    assert.notEqual(frame.id,frame.next);
    const jumped={...song,techno:TechnoPath.skip(song,bar+1)};
    assert.equal(at(jumped,bar+1).id,frame.next);
    close(tempo(song,bar+3,15),tempo(song,bar+4),.2);
    const blend=at(song,bar+3);
    close(Object.values(blend.weights).reduce((a,b)=>a+b),1);
    const b=RaveEngine.buildPattern(song,bar+3);
    close(RaveEngine.span(song,b,14,.25,2.25),.75*15/b.tempos[14]+15/b.tempos[15]+.5*15/tempo(song,bar+4));
  }
  if(mode==='explore')for(let i=0;i<order.length;i+=14)
    assert.equal(new Set(order.slice(i,i+14)).size,14);
  const replay=instrument({mode,bars:4});
  for(let i=order.length-1;i>=0;i--)assert.equal(at(replay,i*4).id,order[i]);
}
const fusion=instrument({mode:'fusion',weights:{acid:20,industrial:60}});
assert.deepEqual(at(fusion,0).weights,{acid:.25,industrial:.75});
assert.equal(tempo(fusion,0),143);
const shared=new URLSearchParams({techno:Techno.shared(fusion.techno)});
assert.deepEqual(Techno.parse(shared),fusion.techno);
const solo=instrument({mode:'lock',id:'acid'});
Techno.bridge({playing:true,loop:null,current:{bar:2,step:6}},fusion,solo.techno,3);
assert.deepEqual(at(solo,3).weights,at(fusion,2).weights);
assert.deepEqual(at(solo,4).weights,{acid:1});
assert.deepEqual(Techno.clean(solo.techno),solo.techno);
assert.equal(Techno.parse(new URLSearchParams({techno:Techno.shared(solo.techno)})).bridge,undefined);
for(const minutes of [30,60,120]){
  const journey=instrument({mode:'journey',minutes});
  const {cycleBars}=at(journey,0);
  let seconds=0;
  const stations=TechnoPath.stations(journey);
  for(let i=0;i<cycleBars;i++){
    const station=stations.find(stop=>stop.start===i);
    if(station){
      close(seconds,station.seconds,1e-6);
      assert.equal(at(journey,i).id,station.id);
    }
    for(let j=0;j<16;j++)seconds+=15/tempo(journey,i,j);
    if(i%37===0){
      const old=at(journey,i,9);
      const fixed={...journey,...retime(journey,i,9,153)};
      const restored={...fixed,...retime(fixed,i,9,153,true)};
      for(const q of [fixed,restored]){
        const curr=at(q,i,9);
        assert.equal(curr.id,old.id);
        close(curr.progress,old.progress,1/curr.length+1/old.length);
      }
    }
  }
  assert.equal(at(journey,cycleBars).id,'deep');
  close(seconds,minutes*60,1e-6);
  console.log(minutes,'min,',cycleBars,'bars,',seconds.toFixed(3),'seconds');
}
const hard=instrument({mode:'journey',minutes:60});
const bar=TechnoPath.stations(hard).find(t=>t.id==='hard').start;
const relative=await RaveIdeas.parse('再快一点',{...hard,bpm:Math.round(tempo(hard,bar))},false);
const change=Techno.parseCommand('再快一点',hard,relative.patch,bar);
assert.equal(at({...hard,...relative.patch,techno:change},bar).id,'hard');
assert.equal(relative.patch.bpm,156);
const prompt='探索 Techno，每 8 小节切换';
const route=Techno.parseCommand(prompt,s,{},0);
assert.equal(route.mode,'explore');
assert.equal(route.bars,8);
const drift=instrument({bars:4});
const midi=await RaveExport.render({settings:drift,bars:8,type:'midi',pattern:b=>RaveEngine.buildPattern(drift,b)});
const bytes=Buffer.from(await midi.arrayBuffer());
assert.equal(bytes.toString('ascii',0,4),'MThd');
assert.ok(bytes.indexOf(Buffer.from([255,81,3]),bytes.indexOf(Buffer.from([255,81,3]))+1)>0);
console.log('Techno profiles, routes, transitions, commands and variable-tempo MIDI passed');
