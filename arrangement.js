// Each bar is addressable by number. Changing a control never rewinds the song
// or consumes a random stream shared by other instruments.
(() => {
  'use strict';
  const styles = [
    { id: 'techno',  name: 'Techno',        bpm: 132 },
    { id: 'psy',     name: 'Psytrance',     bpm: 146 },
    { id: 'hard',    name: 'Hardstyle',     bpm: 154 },
    { id: 'dubstep', name: 'Dubstep',       bpm: 140 },
    { id: 'house',   name: 'Melodic House', bpm: 124 },
    { id: 'dnb',     name: 'Drum & Bass',   bpm: 174 }
  ];

  // A letter is a two-bar cell. Contiguous letters form a section. Keeping
  // these plans 32 bars long makes a seek or an offline export constant time.
  const sections = { I:'Intro', G:'Groove', B:'Build', D:'Drop', R:'Break' };
  const plans = {
    intro: ['IIGGBBDDDDRRBBDD'],
    departure: ['IIIIGGGGRRRRGGGG'],
    infinite: ['GGGGBBDDDDRRBBDD', 'GGRRBBDDDDDDGGRR', 'GGBBDDDDRRRRBBDD', 'GGGGGGBBDDDDRRGG'],
    hypnotic: ['GGGGGGGGBBDDDDDD', 'GGGGGGRRGGGGGGGG', 'GGGGGGGGRRGGGGGG'],
    peak: ['BBDDDDDDRRBBDDDD', 'DDDDGGBBDDDDDDDD', 'DDDDDDDDBBDDDDDD'],
    deep: ['GGGGRRRRGGGGGGGG', 'GGGGGGGGRRRRGGGG', 'GGRRRRGGGGRRRRGG'],
    chaos: ['GGBDDRBDDGGRBGDD', 'BDDRGGBDDRGGBDDD', 'GBDDRBDDRGGBDDRR']
  };
  function keyFor({style,seed}) {
    return hash(seed ^ Math.imul(style.charCodeAt(0), 131) ^ style.length);
  }
  function root(settings) {
    return Number.isInteger(settings.tonic) && settings.tonic > 0
      ? Math.max(28,Math.min(33,settings.tonic)) : 28 + keyFor(settings)%6;
  }
  function sectionAt(settings,bar) {
    const cycle = Math.floor(bar / 32);
    // Use the first bar's position to choose one plan for the entire block.
    const total = Math.max(1,(settings.journey || 30)*(settings.bpm || 132)/4);
    const journeyProgress = clamp(settings.journeyProgress ?? ((bar % total)/total));
    const mode = settings.mode || 'infinite';
    let kind = mode;
    if (kind === 'journey') {
      const progress = clamp(settings.journeyProgress != null ?
        journeyProgress - bar%32/total : (cycle*32 % total)/total);
      kind = progress < .13 || progress > .93 ? 'deep' : progress < .34 ? 'hypnotic'
        : progress < .66 ? 'infinite' : 'peak';
    }
    if (mode === 'infinite' && !cycle) kind = 'intro';
    if (mode === 'journey' && !cycle) kind = 'departure';
    const list = Object.hasOwn(plans,kind) ? plans[kind] : plans.infinite;
    // Round robin with a seeded stride so adjacent blocks never repeat plans.
    const key = keyFor(settings);
    const index = ((key%list.length) + cycle*((key&1) ? list.length-1 : 1))%list.length;
    // Trade one pair of bars between a drop and its neighbouring release.
    // Avoid a fixed 128-bar super-loop, and keep all builds on the grid.
    let plan = list[index];
    if (cycle && (kind==='infinite' || kind==='peak')) {
      const v=hash(key+cycle*23)%3;
      if (v===1) plan=plan.replace('DDDDRR','DDDRRR');
      if (v===2) plan=plan.replace('DDDDGG','DDDGGG');
    }
    const cell = Math.floor((bar%32)/2);
    let start=cell,end=cell+1;
    while (start>0 && plan[start-1]===plan[cell]) start--;
    while (end<plan.length && plan[end]===plan[cell]) end++;
    let section=sections[plan[cell]], sectionBars=(end-start)*2, sectionBar=(bar%32)-start*2;
    const force = settings.force;
    if (force && Object.values(sections).includes(force.section)) {
      section=force.section;
      sectionBars=Math.max(1,Math.floor(force.sectionBars || 4));
      sectionBar=Math.min(sectionBars-1,Math.max(0,Math.floor(force.sectionBar || 0)));
    }
    return {section, sectionBar, sectionBars, journeyProgress};
  }
  const scales = [
    [0, 2, 3, 5, 7, 9, 10],  // Dorian
    [0, 2, 3, 5, 7, 8, 10],  // Aeolian
    [0, 1, 3, 5, 7, 8, 10]   // Phrygian
  ];
  const progressions = [
    [[0, 3, 2, 6], [0, 6, 3, 2], [0, 2, 6, 3]],
    [[0, 5, 2, 6], [0, 6, 3, 5], [0, 5, 3, 6]],
    [[0, 1, 0, 6], [0, 6, 3, 1], [0, 3, 1, 6]]
  ];

  // The first pattern spans the call, the second answers it. Positions and
  // note lengths use sixteenths, including fractional offsets for swung notes.
  const bassPatterns = {
    techno:  [[2, 3, 6, 9, 10, 13, 15], [1, 2, 5, 7, 10, 11, 14]],
    psy:     [[1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15]],
    hard:    [[2, 6, 10, 14], [2, 6, 10, 13, 14]],
    dubstep: [[0, 6, 10, 13], [0, 3, 8, 11, 14]],
    house:   [[0, 3, 6, 10, 11, 14], [0, 2, 6, 9, 11, 14]],
    dnb:     [[0, 7, 10, 14], [0, 3, 6, 10]]
  };
  const leadPatterns = {
    techno:  [[1, 4, 7, 10, 13], [1, 4, 7, 11, 15]],
    psy:     [[0, 3, 6, 7, 10, 12, 15], [0, 2, 5, 8, 9, 12, 14]],
    hard:    [[0, 3, 6, 8, 11, 14], [0, 2, 4, 7, 10, 12, 14]],
    dubstep: [[4, 7, 9, 15], [2, 5, 7, 12]],
    house:   [[0, 3, 6, 9, 12, 14], [0, 3, 5, 8, 11, 14]],
    dnb:     [[2, 5, 8, 11, 15], [2, 5, 9, 12, 14]]
  };
  // Scale-degree shapes rotate with the seed. Keep techno close and repetitive,
  // leave wider leaps for the melodic styles and syncopated FM chimes.
  const contours = {
    techno:  [0, 0, 1, 4, 2, 0, 4, 1],
    psy:     [0, 4, 1, 7, 6, 4, 2, 1],
    hard:    [0, 2, 4, 7, 6, 4, 2, 4],
    dubstep: [0, 4, 7, 2, 1, 4, 0, 7],
    house:   [0, 2, 4, 6, 7, 4, 2, 1],
    dnb:     [0, 4, 2, 7, 6, 2, 4, 1]
  };
  const swing = { techno: .044, psy: 0, hard: .012, dubstep: .037, house: .11, dnb: .052 };
  const gate = { techno: .58, psy: .62, hard: .86, dubstep: .49, house: .82, dnb: .72 };
  const clamp = v => Math.max(0, Math.min(1, v));
  function hash(n) {
    n = Math.imul(n ^ n >>> 16, 0x7feb352d);
    n = Math.imul(n ^ n >>> 15, 0x846ca68b);
    return (n ^ n >>> 16) >>> 0;
  }
  // The tune book has a fixed home theme and seven related answers. A complete
  // traversal uses each answer exactly once. Reconstruct from position instead
  // of storing unbounded playback history, so recalling a seed also recalls its
  // older material. Within A B C A' D E F G H, A' is a reharmonization.
  function theme(key,bar,change,mode) {
    const period = mode==='hypnotic' ? 32 : mode==='chaos' ? 4 : change<.28 ? 24 : change>.72 ? 8 : 16;
    const phrase = Math.floor(bar/period);
    const page = Math.floor(phrase/9), cursor=phrase%9;
    const back = cursor===3;
    const permutation = hash(key+page);
    const index = cursor-(cursor>3 ? 1:0);
    const motif = cursor===0 || back || change===0 ? 0 :
      1+((index-1)*(1+permutation%6)+(permutation>>>6))%7;
    const token=hash(key+motif);
    return {motif, token, back};
  }
  // Give a melodic answer its own syncopation, while preserving the anchor
  // and a strictly positive gate between neighbouring steps.
  function variation(pattern,token,change) {
    const shifted=pattern.slice();
    for (let j=1;j<pattern.length;j++) {
      const value=hash(token+j*71);
      if (value/4294967296 > .63*change) continue;
      const next=pattern[j]+((value&1) ? 1 : -1);
      if (next>shifted[j-1] && next<(pattern[j+1]??16)) shifted[j]=next;
    }
    return shifted;
  }
  function getBar(settings, bar) {
    const {style,mode:playMode='infinite',harmony=.5,rhythm:pulse=.5,atmosphere=.5,aggression=.5}=settings;
    const {section, sectionBars, sectionBar, journeyProgress}=sectionAt(settings,bar);
    const chaos=playMode==='chaos', hypnotic=playMode==='hypnotic', deep=playMode==='deep';
    const peak=playMode==='peak', journey=playMode==='journey';
    const journeyLift = journeyProgress < .77 ? Math.sin(Math.PI*.5*journeyProgress/.77)**1.3 :
      .5+.5*Math.cos((journeyProgress-.77)*Math.PI/.23);
    const mutation = clamp((settings.mutation ?? .5)*(hypnotic ? .18:deep ? .62:1)+(chaos ? .44:0));
    const energy = clamp((settings.energy ?? .78)+(deep?-.36:peak ? .22:journey?-.52+.72*journeyLift:0));
    const density = clamp((settings.density ?? .68)+(deep?-.35:peak ? .16:chaos ? .12:journey?-.39+.55*journeyLift:0));
    const darkness = clamp((settings.darkness ?? .62)+(deep ? .17:journey ? .19-journeyLift*.31:0));
    const cycle = Math.floor(bar/32);
    const build = section === 'Build';
    const drop = section === 'Drop';
    const rest = section === 'Break';
    const intro = section === 'Intro';
    const lastBuild = build && sectionBar===sectionBars-1;
    const tension = build ? sectionBars===1 ? 1 : sectionBar/(sectionBars-1) : 0;
    const fill = bar % 4 === 3;
    const answer = bar % 2 === 1;
    const sparse = style === 'techno' || style === 'psy' || style === 'dubstep';
    const broken = style === 'dnb' || style === 'dubstep';
    const four = !broken;
    const lift = drop ? 1 : build ? .64 + tension * .29 : rest ? .34 : intro ? .49 + .2*sectionBar/sectionBars : .79;
    const drive = .41 + energy*.32 + lift*.19 + aggression*.11;
    const busy = clamp(.6*density + .21*lift + .14*energy + .05*pulse);
    const steps = Array.from({ length: 16 }, () => []);

    const key = keyFor(settings);
    const {motif,token:phrase,back}=theme(key,bar,mutation,playMode);
    const tonic=root(settings);
    const clockBar = hypnotic || mutation<.08 ? bar%4 + Math.floor(bar/32)*4 : bar;
    const random = (index, clock = clockBar) => hash(key ^ Math.imul(clock + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) / 4294967296;
    const mode = darkness > .72 ? 2 : darkness < .3 ? 0 : 1;
    const scale = scales[mode];
    const pitch = degree => tonic + 12 * Math.floor(degree / 7) + scale[degree % 7];
    const chords = progressions[mode][(phrase + Number(back)) % 3];
    const pedal = harmony<.13 || (sparse && !rest && !build && harmony<.69);
    const chord = pedal ? (fill && harmony>.13 && (phrase & 4) ? chords[3] : 0) :
      chords[harmony<.35 ? Math.floor(bar/2)%4 : bar%4];
    const cut = lastBuild ? 14 : 16; // half-beat of air before impact
    function hit(i, lane, midi, velocity, length, options = {}) {
      if (i >= cut) return;
      const offset = i%2 ? swing[style]*(.25+pulse*1.5) : 0;
      steps[i].push({
        lane, midi, velocity: clamp(velocity), length, offset,
        variant: phrase & 7, energyDelta:energy-(settings.energy ?? .78), darknessDelta:darkness-(settings.darkness ?? .62), ...options
      });
    }
    if (sectionBar === 0 && (drop || rest || build)) {
      hit(0, 'fx', tonic, .82 * drive, build ? sectionBars * 16 : 12);
    }

    // The syncopated kick and backbeat of the broken styles use separate grids.
    const kicks = four ? [0, 4, 8, 12]
      : style === 'dnb' ? (answer ? [0, 6, 10] : [0, 10])
      : answer ? [0, 3, 10] : [0, 6, 11];
    const backbeat = style === 'dubstep' ? [8] : [4, 12];
    if (!rest) {
      for (const i of kicks) {
        if (lastBuild && i >= 8) continue;
        if (fill && i === 12 && !build && random(29) < .21) continue;
        // Thin the kick on the ascent, so the first downbeat of the drop has space.
        const weight = (build ? 1 - tension*.51 : 1)*(.83+.31*pulse);
        if (i && pulse<.2 && i%8 && !drop) continue;
        hit(i, 'kick', tonic, (i === 0 ? 1 : .95 + random(i) * .045) * drive * weight, 2.1);
      }
      if (fill && !build && busy > .64 && random(40) < .74) {
        hit(14, 'kick', tonic, .65 * drive, 1.65);
      }
      for (const i of backbeat) {
        if (lastBuild && i >= 8) continue;
        if (style === 'techno' && i === 4 && busy < .45) continue;
        hit(i, 'clap', 58, (.86 + random(42 + i) * .07) * drive, 1.45);
      }
      if (style === 'dnb' || (drop && busy > .72)) {
        for (const i of [7, 9, 15]) {
          if (random(60 + i) < busy * .62) hit(i, 'clap', 58, .25 + .11 * random(i), .58, { variant: 1 });
        }
      }
      // Snare rush, first eighths, then sixteenths, then a short double hit.
      if (build && tension>0) {
        for (let i = tension<.5 ? 10 : 0; i < cut; i += lastBuild && i >= 4 ? 1 : 2) {
          if (!steps[i].some(h => h.lane === 'clap')) {
            hit(i, 'clap', 58, (.28 + tension*.21 + i * .021) * drive, .65);
          }
        }
        if (lastBuild) hit(13, 'clap', 58, .73 * drive, .45, { offset: .5 });
      }
    }

    for (let i = 0; i < cut; i++) {
      const off = i % 4 === 2;
      const chance = off ? (pulse<.15 ? .56 : 1) :
        (i % 2 ? busy * busy : busy * .52) + (style === 'dnb' ? .17 : 0) + (pulse-.5)*.38;
      if (random(80 + i) < (rest ? chance * .26 : chance)) {
        const open = off && random(100 + i) < (.94 - darkness * .32) * (broken ? .52 : 1);
        const v = (off ? .74 : i % 2 ? .41 : .5) + random(i + 120) * .09;
        hit(i, 'hat', 84, v * drive * (rest ? .5 : 1) * (.7+.53*pulse), open ? 1.56 : .49, { open });
      }
    }
    if (!rest && style === 'dubstep' && answer && busy > .5) {
      for (const i of [12, 13, 14, 15]) steps[i] = steps[i].filter(h => h.lane !== 'hat');
      for (const [i, offset] of [[12, 0], [13, 1/3], [14, 2/3]]) {
        hit(i, 'hat', 84, (.62 - (i - 12) * .08) * drive, .66, { offset });
      }
    }
    if (!rest || sectionBar >= 2) {
      for (const i of (phrase & 8 ? [1, 7, 10, 13] : [3, 6, 9, 14])) {
        if (random(140 + i) < busy * (rest ? .33 : 1)) {
          hit(i, 'perc', pitch(i % 3 ? 0 : 4) + 24, (.38 + .3 * random(i + 160)) * drive, 1, { variant: (i + cycle) & 3 });
        }
      }
    }
    // A recurring, brighter off-beat counter-rhythm marks each drop. The
    // second half answers the first without replacing its main motif.
    if (drop && busy > .49) {
      const phase = (phrase >>> 7) % 3;
      const answerSteps = [[2, 10], [6, 14], [2, 6, 14]][(phase + Number(answer)) % 3];
      for (const i of answerSteps) {
        if (!steps[i].some(h => h.lane === 'perc')) {
          hit(i, 'perc', pitch(sectionBar % 4 < 2 ? 4 : 2) + 24, .58 * drive, 1, { variant: 1 });
        }
      }
    }
    // Brief, beat-locked ratchets rather than unconstrained timing jitter.
    if (!rest && !build && (chaos || (fill && mutation>.68)) && random(412)<mutation) {
      const at = chaos && random(414)<.5 ? 6 : 14;
      const lane = random(413)<.64 ? 'hat' : 'clap';
      const count = 2 + Number(random(415)>.51);
      for (let j=1;j<count;j++) hit(at,lane,lane==='clap'?58:84,.39*drive/j,.29,{offset:j/count});
    }

    if (!rest) {
      const patterns = bassPatterns[style];
      const pattern = patterns[(Number(answer) ^ ((phrase >> 5) & 1)) % patterns.length];
      let previous = -2;
      for (const [j, i] of pattern.entries()) {
        if (i >= (lastBuild ? 8 : cut)) break;
        const anchor = j === 0 || i % 4 === 2;
        if (!anchor && !broken && style !== 'psy' && random(180 + i) > busy + .15) continue;
        const r = random(200+i, motif*2 + Number(answer));
        let degree = 0;
        if (style === 'psy') {
          if (i === 15 || (i % 4 === 3 && r < .14)) degree = (fill ? 1 : 4);
        } else if (style === 'techno') {
          if (j && (!anchor || r < .25)) degree = [0, 1, 4, 6, 7][Math.floor(r * 5)];
        } else if (j && (!anchor || broken)) {
          degree = r < .42 ? 0 : r < .7 ? 4 : r < .88 ? 7 : 2;
        }
        if (fill && i >= 14 && random(220) < .62) degree = 6;
        let midi = pitch(chord + degree);
        while (midi > 43) midi -= 12;
        if (degree === 0 && midi > 39) midi -= 12;
        const accent = anchor || (i % 4 === 3 && r > .72);
        const slide = i - previous <= ((settings.acid ?? .5)>.73?2:1) && style !== 'psy' && degree !== 0;
        const gap = Math.min(pattern[j + 1] ?? 16, four ? i + 4 - i % 4 : 16) - i;
        const length = broken ? gap * .91 : style === 'psy' ? .81 : Math.min(gap * .86, style === 'techno' ? 1.35 : 2.4);
        hit(i, 'bass', midi, (accent ? .95 : .76 + .1 * r) * drive, length, { accent, slide });
        previous = i;
      }
    }

    // Invert high chord voices down an octave to hold a common register.
    if (rest || build || deep || atmosphere>.67 || style === 'house' || style === 'hard' || bar % 2 === 0) {
      const voicing = harmony>.83 ? [0,2,4,6,8] : harmony<.15 ? [0,4] :
        style==='house' || harmony>.63 ? [0,2,4,6] : [0,2,4];
      const chordTones = voicing.map(d => {
        const note = pitch(chord + d) + 24;
        return note > 71 ? note - 12 : note;
      }).sort((a, b) => a - b);
      hit(0, 'pad', chordTones, (rest ? .76 : sparse ? .45 : .56)*(.37+atmosphere*1.26)*(deep?1.38:1), lastBuild ? 10 : 15.3);
    }

    const rhythm = variation(leadPatterns[style][Number(answer)],phrase+Number(answer),mutation);
    const contour = contours[style];
    const rotation = ((key >>> 9) + motif*3) % contour.length;
    const reprise = drop && sectionBar>=4;
    const strength = busy + (drop || style === 'hard' || style === 'house' ? .2 : 0) - (intro ? .09 : 0);
    const octave = (darkness < .32 || style === 'hard' || style === 'house' || rest) ? 36 : 24;
    for (const [j, i] of rhythm.entries()) {
      if (lastBuild && i >= 10) break;
      const first = j === 0;
      if (!first && random(240+i, motif*4 + bar%4)>strength) continue;
      let degree = contour[(rotation + (answer ? 8 - j : j) + (reprise ? 2 : 0)) % 8];
      if (first) degree = phrase & 16 ? 4 : 0;
      if (random(260+i)<.33*mutation && !first) degree += 1;
      if (chaos && !first && random(270+i)<.32) degree+=7;
      if (reprise && first && octave === 24) degree += 7;
      if (fill && j === rhythm.length - 1) degree = 0;
      let midi = pitch(chord + degree) + octave;
      if (midi > 82) midi -= 12;
      const gap = (rhythm[j + 1] ?? 16) - i;
      const length = gap * (rest ? .93 : gate[style]);
      const accent = first || i % 4 === 0;
      hit(i, 'lead', midi, (accent ? .79 : .59 + random(280 + i) * .14) * drive, length, { accent });
    }
    return { section, sectionBar, sectionBars, steps, root:tonic, motif,
      intensity:clamp(lift*energy), journeyProgress };
  }

  window.RaveArrangement = { styles, getBar, root, sectionAt };
})();
