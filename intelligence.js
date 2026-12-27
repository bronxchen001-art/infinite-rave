(() => {
  const modes={infinite:['无限','持续发展主题和律动，每轮重新安排段落。'],journey:['旅程','按指定时长从深潜、催眠推向高潮，再逐渐降温。'],hypnotic:['催眠','保留重复的主题，缓慢改变细部。'],peak:['巅峰','延长 Drop，缩短间奏，维持舞池能量。'],chaos:['混沌','用快速的切分、变奏和转场打破规律。'],deep:['深潜','降低力度和复杂度，留出更多空间。']};
  const effects={cutoff:'截止频率',resonance:'共振',distortion:'失真',reverb:'混响',delay:'延迟',sidechain:'侧链',width:'立体声宽度',acid:'酸性强度'};
  const dna={rhythm:'律动',harmony:'和声',aggression:'侵略性',density:'复杂度',atmosphere:'氛围',mutation:'变异率'};
  const names={energy:'能量',darkness:'暗度',density:'密度',...effects,...dna};
  const normal=Object.keys(names);
  const clamp=x=>Math.min(1,Math.max(0,x));
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]&0xffffff;
  const init=()=>({...Object.fromEntries(normal.map(k=>[k,.5])),energy:.78,darkness:.62,density:.68,mode:'infinite',journey:30,timbre:'auto',tonic:null,levels:{},curves:{}});
  function variant(s,amount=s.mutation) {
    const out=structuredClone(s);
    for(const k of normal) if(k!=='mutation')out[k]=clamp(s[k]+(Math.random()*2-1)*amount*.42);
    return out;
  }
  // Online logistic regression. Train on the user's own ratings, with no network calls.
  class Taste {
    constructor(state){
      this.w=state?.w||Array(normal.length+6).fill(0);
      this.n=state?.n||0;
    }
    features(s){
      return [...normal.map(k=>s[k]*2-1),...RaveArrangement.styles.map(g=>Number(g.id===s.style))];
    }
    score(s){
      const sum=this.features(s).reduce((r,x,i)=>r+x*this.w[i],0);
      return 1/(1+Math.exp(-sum));
    }
    rate(s,like){
      const delta=Number(like)-this.score(s);
      this.features(s).forEach((x,i)=>this.w[i]=.996*this.w[i]+.38*delta*x);
      this.n++;
    }
    propose(s){
      let best=-1,choice;
      for(let i=0;i<48;i++){
        const candidate=variant(s,Math.max(.45,s.mutation));
        if(i%3===0&&!(s.style==='techno'&&s.techno?.enabled)){
          const style=RaveArrangement.styles[Math.floor(Math.random()*6)];
          candidate.style=style.id;candidate.bpm=style.bpm;
        }
        const v=this.score(candidate)+Math.random()*.08;
        if(v>best){best=v;choice=candidate}
      }
      choice.seed=randomSeed();
      return choice;
    }
  }
  function localCommand(text,s){
    const result={};
    const match=re=>re.test(text);
    const id=[[/鼓打贝斯|drum\s*(and|&)\s*bass|dnb/i,'dnb'],[/dubstep|回响贝斯/i,'dubstep'],[/迷幻舞曲|psy|trance/i,'psy'],[/house|浩室/i,'house'],[/hardstyle|硬核/i,'hard'],[/techno|工业|柏林/i,'techno']].find(([re])=>match(re))?.[1];
    if(id){result.style=id;result.bpm=RaveArrangement.styles.find(g=>g.id===id).bpm}
    const bpm=text.match(/(?:bpm\s*|速度\s*)(\d{2,3})|(\d{2,3})\s*bpm/i);
    if(bpm)result.bpm=+(bpm[1]||bpm[2]);
    else if(match(/快一点|加速|faster/i))result.bpm=s.bpm+6;
    else if(match(/慢一点|减速|slower/i))result.bpm=s.bpm-6;
    const rule=(re,changes)=>{if(match(re))Object.assign(result,changes)};
    rule(/工业|机械|industrial|柏林/i,{aggression:.83,distortion:.72,energy:.86,mode:'hypnotic'});
    rule(/深邃|dark|黑暗|阴暗|阴冷|冷酷|暗一点/i,{darkness:Math.max(.8,s.darkness+.12),cutoff:.32});
    rule(/明亮|轻快|亮一点|bright/i,{darkness:Math.min(.22,s.darkness-.16),cutoff:.85});
    rule(/柔和|放松|平静|舒缓|chill|专注|深潜/i,{energy:.34,density:.36,mode:'deep',aggression:.21});
    rule(/厚重|低音|重低|重鼓|有力/i,{sidechain:.85,aggression:.87,energy:.89});
    rule(/空灵|氛围|梦幻|ethereal|ambient/i,{atmosphere:.94,reverb:.85,delay:.72,width:.85,timbre:'glass'});
    rule(/旋律|melodic/i,{harmony:.91,atmosphere:.77});
    rule(/迷幻|催眠|hypnotic/i,{mode:'hypnotic',resonance:.77,delay:.63});
    rule(/酸性|acid|303/i,{acid:.9,timbre:'acid',resonance:.87});
    rule(/少些鼓|少点鼓|减[少弱].*鼓|稀疏|简单|sparse/i,{density:s.density-.26,rhythm:s.rhythm-.2});
    rule(/密集|更多鼓|增加.*鼓|复杂/i,{density:s.density+.25,rhythm:s.rhythm+.16});
    rule(/猛烈|激烈|狂暴|炸裂|强劲|更嗨|激进|energy/i,{energy:.98,aggression:.97,distortion:.79});
    rule(/巅峰|峰值|peak/i,{mode:'peak'});
    rule(/混沌|chaos/i,{mode:'chaos'});
    rule(/无限|infinite/i,{mode:'infinite'});
    rule(/旅程|journey/i,{mode:'journey'});
    rule(/drop|高潮|爆发/i,{cue:'Drop'});
    rule(/break|间奏|抽掉底鼓/i,{cue:'Break'});
    rule(/build|蓄力/i,{cue:'Build'});
    if(match(/下一次\s*drop/i))delete result.cue;
    for(const k of normal){
      const m=text.match(new RegExp('(?:'+names[k]+'|'+k+')\\s*(?:调到|到|为|=)?\\s*(\\d{1,3})','i'));
      if(m)result[k]=+m[1]/100;
    }
    const min=text.match(/(\d+|一|两|三|五|十|半)\s*(?:分钟|min)/i);
    if(min){
      const n=({一:1,两:2,三:3,五:5,十:10,半:.5})[min[1]]||+min[1];
      if(result.mode==='journey'&&[30,60,120].includes(n))result.journey=n;
      else result.seconds=n*60;
    }
    if(match(/保持.*节奏/))delete result.bpm;
    return result;
  }
  async function parse(text,s,useAI){
    let values=localCommand(text,s),fallback=false;
    if(useAI){
      let session;
      try{
        if(!globalThis.LanguageModel || await LanguageModel.availability()!=='available')throw Error();
        session=await LanguageModel.create();
        const prompt='Return only a compact JSON object mapping the requested sound to changed electronic music settings: style (techno,psy,hard,dubstep,house,dnb), bpm (60-210), mode (infinite,journey,hypnotic,peak,chaos,deep), cue (Build,Drop,Break), seconds until change, and values 0 to 1 for '+normal.join(',')+'. No explanations. Request: '+text;
        const response=await session.prompt(prompt);
        const obj=JSON.parse(response.slice(response.indexOf('{'),response.lastIndexOf('}')+1));
        values={...obj,...values};
      }catch{fallback=true}
      finally{session?.destroy()}
    }
    const patch={};
    for(const k of normal) if(Number.isFinite(values[k]))patch[k]=clamp(values[k]);
    if(RaveArrangement.styles.some(g=>g.id===values.style))patch.style=values.style;
    if(Object.hasOwn(modes,values.mode))patch.mode=values.mode;
    if(['acid','glass','reese','auto','fm','supersaw','dust'].includes(values.timbre))patch.timbre=values.timbre;
    if([30,60,120].includes(values.journey))patch.journey=values.journey;
    if(Number.isFinite(values.bpm))patch.bpm=Math.max(60,Math.min(210,Math.round(values.bpm)));
    const cue=['Build','Break','Drop'].includes(values.cue)?values.cue:null;
    const seconds=Number.isFinite(values.seconds)?Math.max(0,Math.min(7200,values.seconds)):0;
    return {patch,cue,seconds,fallback};
  }
  window.RaveIdeas={modes,names,effects,dna,normal,init,variant,Taste,parse};
})();
