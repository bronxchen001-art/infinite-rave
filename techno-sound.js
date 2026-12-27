// Seeded Techno voicings. Each pattern has one common tonic and harmony, including
// when multiple profiles are active. Timbre and physical controls blend continuously.
(() => {
  'use strict';
  const profiles = [
    ['detroit','Detroit','底特律',130,'带摇摆的切分低音，电钢琴般的和弦与明亮铃音交替。'],
    ['minimal','Minimal','极简',124,'干短底鼓和稀疏木击，留白里藏着细碎的弱拍。'],
    ['dub','Dub','回声',118,'短促的低通和弦穿过左右声道，长低音托住回声。'],
    ['hypnotic','Hypnotic','催眠',136,'四拍底鼓之上，五步音型与三步敲击不断错位。'],
    ['deep','Deep','深邃',126,'圆润的低频、缓慢起伏的和声和偏暗的高频。'],
    ['melodic','Melodic','旋律',124,'展开的锯齿波主音，随和弦变化的低音与长铺底。'],
    ['acid','Acid','酸性',140,'共振滤波、重音与滑音推动十六分低音线。'],
    ['industrial','Industrial','工业',144,'低频轰鸣、失谐金属敲击与沉重的军鼓回应。'],
    ['hard','Hard','硬派',152,'长尾失真底鼓、反拍低音与短促的强奏和弦。'],
    ['raw','Raw','粗粝',138,'摇摆的打击乐和干燥失真的低音，保留颗粒质感。'],
    ['peak','Peak Time','巅峰',136,'强侧链、宽主音和醒目的反拍镲，大段落对比更强。'],
    ['schranz','Schranz','疾速',158,'连续金属碎拍、破碎军鼓与高饱和底鼓紧密交错。'],
    ['psy','Psy','迷幻',138,'短底鼓后接滚动低音，七步高音在回声中移位。'],
    ['ambient','Ambient','氛围',112,'克制的半速鼓点、颗粒云和长尾和弦缓慢漂移。']
  ].map(([id,name,cn,bpm,description])=>({id,name,cn,bpm,description}));

  // Controls are specified at the initial knob positions. Shape attack and
  // decay independently of tempo so locking BPM preserves each drum identity.
  const controlNames = ['energy','darkness','density','cutoff','resonance','distortion',
    'reverb','delay','sidechain','width','acid','aggression','harmony','atmosphere','rhythm'];
  const initial = {energy:.78, darkness:.62, density:.68};
  // drum = swing in hundredths of a sixteenth, hardness, decay, rumble,
  // metal, stab send, and psy-style tight release (the latter six in percent).
  const recipes = {
    detroit:{
      knobs:[73,35,64,57,36,30,48,53,40,64,31,38,84,58,70],
      drum:[15,12,45, 8,18,66, 0], voice:['fm','fm'], gate:[1.68,1.1],
      hat: '-oX- .-Xo -oX- o-X.', perc:'---x --.- -x-- --o-',
      bass:'X--o --x- o-x- -o-x', lead:'--x- --.x -x-- o-x-', degrees:[0,4,7,2,6,4], bassDegrees:[0,4,0,6,2,0,4]
    },
    minimal:{
      knobs:[60,55,36,39,50,18,17,25,30,36,18,24,14,19,49],
      drum:[17, 6,14, 0, 2, 0, 0], voice:['auto','glass'], gate:[.81,.46],
      hat: '--x- --x. --x- --o-', perc:'-.-- -x-- -o-- ---x',
      bass:'--X- ---o --x- --.-', lead:'---x ---- ---o ----', degrees:[4,0,7], bassDegrees:[0,0,4]
    },
    dub:{
      knobs:[57,76,42,31,43,20,89,99,37,92,17,24,78,87,45],
      drum:[10, 2,66,14, 8,99, 0], voice:['auto','dust'], gate:[4.65,1.32],
      hat: '--o- --x- --.o --x-', perc:'---- ---o ---- -x--',
      bass:'-X-- ---- --x- --.-', lead:'---- .--- ---- -o--', degrees:[4,6,2], bassDegrees:[0,0,4]
    },
    hypnotic:{
      knobs:[77,70,66,47,62,42,58,59,54,71,44,46,22,61,60],
      drum:[ 4,29,56,34,33,10, 0], voice:['auto','fm'], gate:[1.28,.84],
      hat: '-oX- o-X. -oX- o-X.', perc:'x--',
      bass:'--Xo --x- -xX- --X-', lead:'-X--o', degrees:[0,4,7,2,0], bassDegrees:[0,0,0,4,0]
    },
    deep:{
      knobs:[61,75,52,34,28,21,70,48,40,74,21,25,76,89,54],
      drum:[ 9, 5,63,23, 6,12, 0], voice:['auto','glass'], gate:[2.95,1.75],
      hat: '--x- .-o- --x- -oo-', perc:'---o ---- -x-- ----',
      bass:'-X-- --x- -X-- -o--', lead:'---x ---- -o-- --x-', degrees:[2,4,6,7,4,2], bassDegrees:[0,0,4,0]
    },
    melodic:{
      knobs:[72,39,66,54,37,25,64,57,63,93,23,37,95,84,59],
      drum:[ 4,17,47, 9,11, 8, 0], voice:['auto','supersaw'], gate:[2.52,2.84],
      hat: '--X. --X- -oX. --X-', perc:'--.- ---x --o- ----',
      bass:'X--o --x- X--o --x-', lead:'X--x --x- -X-- x--o', degrees:[0,2,4,7,6,4,2,9], bassDegrees:[0,4,0,0,2,4]
    },
    acid:{
      knobs:[82,49,79,56,92,64,26,39,59,48,98,62,17,22,67],
      drum:[ 6,24,29, 4,33, 0, 0], voice:['acid','fm'], gate:[1.31,.64],
      hat: '--Xo -oX- -.Xo --X-', perc:'---. --x- -o-- --o-',
      bass:'-Xxo -xX- -oxX -X-x', lead:'--.x ---- ---- -o--', degrees:[7,4,2], bassDegrees:[0,7,0,4,0,1,6,4,7,2,0]
    },
    industrial:{
      knobs:[88,87,75,40,58,84,58,23,67,62,24,91,16,41,76],
      drum:[ 1,79,83,96,94,16, 0], voice:['reese','fm'], gate:[1.55,1.04],
      hat: '.-X- -oX- .-Xo -oX-', perc:'-o-X --x- .X-o --Xx',
      bass:'--X- ---o -X-- --X-', lead:'---x ---- --o- -X--', degrees:[0,1,7,4], bassDegrees:[0,1,0,0,4]
    },
    hard:{
      knobs:[95,71,76,60,39,87,28,26,86,56,32,97,28,27,82],
      drum:[ 1,98,97,52,57,53, 0], voice:['reese','supersaw'], gate:[1.48,1.52],
      hat: '-oX- --Xo -oX- --Xo', perc:'---o -x-- ---o -x-x',
      bass:'--X- --X- --X- --Xo', lead:'---X ---o --X- ---x', degrees:[0,0,7,4], bassDegrees:[0,0,0,4,6]
    },
    raw:{
      knobs:[79,66,70,51,44,77,18,21,48,42,48,68,36,28,78],
      drum:[13,61,44,25,41,24, 0], voice:['auto','dust'], gate:[1.04,.74],
      hat: '.oX- -oXo .-X- ooX-', perc:'-x-- --ox -X-- -o-x',
      bass:'-oX- -x-X --x- -X-o', lead:'--o- -x-- -.x- ---x', degrees:[0,4,0,6], bassDegrees:[0,0,2,0,4,6]
    },
    peak:{
      knobs:[91,46,77,68,46,55,42,53,88,86,39,72,72,64,75],
      drum:[ 3,56,62,42,30,33, 0], voice:['auto','supersaw'], gate:[1.32,1.85],
      hat: '--X- o-X- --Xo o-X-', perc:'---- -o-x ---o -x--',
      bass:'-xX- -oX- -xx- -oX-', lead:'--X- -o-X --x- X--x', degrees:[0,4,7,6,4,2,7], bassDegrees:[0,0,4,0,6,0]
    },
    schranz:{
      knobs:[98,73,94,64,34,97,21,17,83,39,24,99,11,16,99],
      drum:[ 2,99,80,71,99, 0, 0], voice:['reese','fm'], gate:[.82,.49],
      hat: 'xoXo -oXx xoXo -xXo', perc:'-Xox oxXo -Xox xoXX',
      bass:'--Xo -xX- --Xo -xX-', lead:'-o-- --x- ---o -x--', degrees:[0,1,0], bassDegrees:[0,0,4,0,0]
    },
    psy:{
      knobs:[84,59,81,59,72,40,43,68,58,81,65,58,33,60,69],
      drum:[ 0,14, 4, 3,22, 0,99], voice:['auto','glass'], gate:[.82,.64],
      hat: '-oXo --X- -oXo --X-', perc:'-x--o--',
      bass:'-Xxx -Xxx -Xxx -Xxx', lead:'--x-o--', degrees:[0,7,1,4,9], bassDegrees:[0,0,0,0,0,0,0,0,4,0,0,1]
    },
    ambient:{
      knobs:[46,54,34,35,24,11,93,75,23,98,12,15,90,98,27],
      drum:[ 5, 0,52,19, 1, 0, 0], voice:['glass','dust'], gate:[5.3,3.4],
      hat: '--o- ---- --o- --.-', perc:'---- ---o ---- ----',
      bass:'-x-- ---- --o- ----', lead:'--x- ---- ---- o---', degrees:[4,9,7,11,6,4], bassDegrees:[0,4]
    }
  };
  const drums=['grooveSwing','kickDrive','kickDecay','rumble','machine','stab','tight'];
  for(const data of Object.values(recipes)){
    for(const lane of ['hat','perc','bass','lead']) data[lane]=data[lane].replaceAll(' ','');
  }

  const clamp = x => Math.max(0,Math.min(1,x));
  // Piecewise linear calibration maps knob extremes to 0/1 in every style.
  function calibrate(x,center,target) {
    return x<center ? x/center*target : target+(x-center)/(1-center)*(1-target);
  }
  function roll(seed,stream,phase) {
    let x=seed^Math.imul(stream+1,0x7f4a7c15)^Math.imul(phase+1,0x9e3779b1);
    x=Math.imul(x^x>>>16,0x7feb352d);
    x=Math.imul(x^x>>>15,0x846ca68b);
    return ((x^x>>>16)>>>0)/4294967296;
  }
  function apply(settings,bar,weights,force){
    const blend=profiles.filter(p=>weights?.[p.id]>0).map(p=>({id:p.id,w:weights[p.id],r:recipes[p.id]}));
    if(!blend.length)return {pattern:RaveArrangement.getBar({...settings,force},bar),params:{}};
    const sum=blend.reduce((x,p)=>x+p.w,0);
    for(const p of blend)p.w/=sum;
    const mean=fn=>blend.reduce((x,p)=>x+p.w*fn(p.r,p.id),0);
    const params={};
    controlNames.forEach((name,i)=>{
      const center=initial[name]??.5;
      const target=mean(r=>r.knobs[i])*.01;
      params[name]=clamp(calibrate(settings[name]??center,center,target));
    });
    drums.forEach((name,i)=>params[name]=mean(r=>r.drum[i])*.01);

    const pattern=RaveArrangement.getBar({...settings,...params,force},bar);
    const {steps,section,sectionBar,sectionBars,motif,root}=pattern;
    const rest=section==='Break',drop=section==='Drop',build=section==='Build';
    const lastBuild=build&&sectionBar===sectionBars-1;
    const seed=settings.seed|0;
    const fill=bar%4===3;
    const memory=settings.mode==='hypnotic'?bar%4:bar;
    const at=(stream,phase=memory)=>roll(seed,stream,phase);
    const base=steps.flat();
    const chord=base.find(h=>h.lane==='pad')?.midi;
    const fundamental=base.find(h=>h.lane==='bass')?.midi??(chord?.[0]??root+24)-24;
    const delta=base.find(Boolean)??{};
    const energyDelta=delta.energyDelta||0, darknessDelta=delta.darknessDelta||0;
    const darkness=clamp(params.darkness+darknessDelta);
    const scale=darkness>.72?[0,1,3,5,7,8,10]:darkness<.30?[0,2,3,5,7,9,10]:[0,2,3,5,7,8,10];
    const index=scale.indexOf((fundamental-root+24)%12);
    const note=(degree,low,high)=>{
      const k=Math.max(0,index)+degree;
      let val=root+12*Math.floor(k/7)+scale[k%7];
      while(val<low)val+=12;
      while(val>high)val-=12;
      return val;
    };
    const manual=settings.timbre&&settings.timbre!=='auto'?settings.timbre:null;
    const strength=clamp(.45+.28*(params.energy+energyDelta)+.21*pattern.intensity+.13*params.aggression);
    const density=clamp(params.density+(settings.mode==='deep'?-.24:settings.mode==='peak'?.12:0)+energyDelta*.27);
    const mutation=settings.mode==='chaos'?1:(settings.mutation??.5)*(settings.mode==='hypnotic'?.22:1);
    const accentTime=motif*2+bar%2;
    const add=(i,lane,midi,velocity,length,options={})=>{
      if(velocity<=.015)return;
      steps[i].push({lane,midi,velocity:clamp(velocity),length,offset:i%2?params.grooveSwing:0,
        variant:(motif+i)%8,energyDelta,darknessDelta,...options});
    };
    // Retain the arrangement's section cuts, rolls, risers and key changes.
    // Add only one rhythm per lane even when blending all fourteen profiles.
    const ambient=weights.ambient||0, minimal=weights.minimal||0, dub=weights.dub||0;
    const schranz=weights.schranz||0;
    for(let i=0;i<16;i++){
      steps[i]=steps[i].filter(h=>{
        if(h.lane==='fx'){h.velocity*=1-.5*ambient-.32*minimal;return true}
        if(h.lane==='kick'){
          h.velocity*=1-(i%8?.94:.28)*ambient-.05*minimal;
          return h.velocity>.1;
        }
        if(h.lane==='clap'){
          h.velocity*=1-.82*ambient-.28*dub-.25*minimal;
          h.variant=params.machine>.67?3:h.variant;
          return h.velocity>.1;
        }
        if(h.lane==='pad'){
          h.velocity*=1-.91*dub-.46*params.stab;
          return h.velocity>.08;
        }
        return h.lane==='hat'&&h.offset>.22;
      });
      if(lastBuild&&i>=14)continue;
      if(schranz>.05&&!rest&&!build&&i%4===3&&at(270+i)<schranz*.82){
        add(i,'clap',58,(.24+.18*at(490+i))*schranz*strength,.55,{offset:.05,variant:3});
      }
    }
    // Choose each event by its contributors' weighted onset strengths. The
    // random field stays fixed for this motif so nearby blends share attacks.
    const probability={X:1,x:.96,o:.72,'.':.38};
    const dynamics={X:1,x:.83,o:.57,'.':.42};
    const lanes=['hat','perc','bass','lead'];
    for(const [l,lane] of lanes.entries()){
      if(rest&&lane==='bass')continue;
      const hits=[];
      for(let i=0;i<16;i++){
        if(lastBuild&&i>=(lane==='bass'?8:lane==='lead'?10:14))continue;
        if(rest&&lane==='hat'&&at(515+i)>.24)continue;
        if(rest&&lane==='perc'&&at(535+i)>.16)continue;
        let amount=0,power=0;
        const origins=[];
        for(const {w,r,id} of blend){
          const mask=r[lane];
          const mark=mask[(bar*16+i)%mask.length];
          if(mark==='-')continue;
          const score=w*probability[mark];
          amount+=score;power+=score*dynamics[mark];
          origins.push({score,r,id,mark});
        }
        if(!amount)continue;
        const key=l*16+i;
        const anchor=power/amount>.95;
        const phase=lane==='lead'||lane==='bass'?accentTime:memory;
        const chance=anchor?amount:amount*clamp(.35+density*.75+.18*params.rhythm+(drop?.14:0));
        const threshold=at(600+key,phase)*(1-.23*mutation)+at(750+key)*.23*mutation;
        const v=clamp(.5+(chance-threshold)*7);
        if(!v)continue;
        let select=at(840+key,accentTime)*amount;
        const origin=origins.find(p=>(select-=p.score)<=0)??origins[0];
        hits.push({...origin,i,amp:power/amount*v*(.94+at(930+key)*.06)});
      }
      for(const [j,h] of hits.entries()){
        const {r,id,mark,i,amp}=h,offset=i%2?params.grooveSwing:0;
        const gap=Math.min((hits[j+1]?.i??16)-i,16-i)-offset;
        if(lane==='hat'){
          const open=mark==='X'&&at(161+i)>.10+.21*darkness;
          add(i,lane,84,amp*strength*(rest?.39:.74),open?1.51:.43,{open,variant:i%2?1:4});
        }else if(lane==='perc'){
          const metal=at(1590+i)<params.machine;
          const degree=[0,4,7,2][(motif+i)%4];
          add(i,lane,note(degree,metal?41:48,metal?60:65),amp*strength*(rest?.34:.68),.75,{variant:metal?1:2});
        }else if(lane==='bass'){
          const line=r.bassDegrees;
          const cursor=(j+(motif%line.length)+Number(fill))%line.length;
          let degree=j===0?0:line[cursor];
          if(j&&at(1140+i)<mutation*.28)degree=at(1190+i)<.5?0:4;
          const accent=mark==='X'||(params.acid>.72&&i%3===0);
          const slide=j>0&&degree>0&&i-hits[j-1].i<=2&&at(1200+i)<params.acid;
          const gate=Math.min((4-i%4)-offset,gap,r.gate[0]);
          add(i,lane,note(degree,28,43),amp*strength*(accent?.96:.89),gate*.94,
            {timbre:manual||r.voice[0],accent,slide});
        }else{
          const cursor=(motif*3+j+(bar%2)*2+(drop&&sectionBar>=4?1:0))%r.degrees.length;
          let degree=r.degrees[cursor];
          if(id==='hypnotic')degree=r.degrees[Math.floor((bar*16+i)/5)%r.degrees.length];
          if(fill&&j===hits.length-1)degree=0;
          if(at(1430+i)<mutation*.18)degree+=2;
          const low=id==='ambient'||id==='melodic'||rest?60:48;
          const accent=mark==='X'||j===0;
          const gate=Math.min(gap,r.gate[1]*(rest?1.7:1));
          add(i,lane,note(degree+14,low,82),amp*strength*(drop?.79:.72),gate*.95,
            {timbre:manual||r.voice[1],accent});
        }
      }
    }
    // Release short, voiced chord stabs through the same delay taps as leads.
    if(params.stab>.12&&!lastBuild){
      const notes=chord??[0,2,4,6].map(d=>note(d,50,72)).sort((a,b)=>a-b);
      const placements=bar%2?[3,10]:[2,11];
      for(const [j,i] of placements.entries()){
        if(j&&at(1281)>params.stab*.84)continue;
        add(i,'pad',notes,params.stab*strength*(j?.56:.79),1.39,{chordStab:true});
      }
    }
    return {pattern,params};
  }
  window.TechnoSound={profiles,apply};
})();
