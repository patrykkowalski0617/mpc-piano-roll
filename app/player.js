// Odtwarzacz: sample z projektu (/sample), dla wtyczek fortepian z probek Salamander (CC-BY, Alexander Holm,
// serwowane przez tonejs.github.io; bez internetu prosty syntezator).
'use strict';
const Player={
  BASE:'https://tonejs.github.io/audio/salamander/',
  ctx:null,out:null,timer:0,frame:0,on:false,pos:0,t0:0,from:0,next:0,buffers:new Map(),voices:new Set(),offline:false,run:0,buses:new Map(),
  // osobna szyna na track, zeby mierzyc jego poziom
  bus(key){
    if(!key) return this.out;
    let b=this.buses.get(key);
    if(!b){b=this.ctx.createGain();b.meter=this.ctx.createAnalyser();b.meter.fftSize=512;b.data=new Float32Array(512);b.connect(this.out);b.connect(b.meter);this.buses.set(key,b)}
    return b;
  },
  // 0..1 w skali decybelowej (-48 dB .. 0 dB)
  levelOf(key){
    const b=this.buses.get(key);if(!b||!this.on) return 0;
    b.meter.getFloatTimeDomainData(b.data);
    let sum=0;for(const v of b.data) sum+=v*v;
    return Math.max(0,Math.min(1,1+10*Math.log10(sum/b.data.length||1e-9)/48));
  },flat:true,level:new Map(),
  // glosnosc nuty: rowna = stala; z projektu = velocity razy suwaki (mix)
  loud(v,mix=1){return this.flat?.7:(.25+.75*v)*mix},
  init(){
    if(!this.ctx){
      this.ctx=new AudioContext();
      const comp=this.ctx.createDynamicsCompressor();comp.connect(this.ctx.destination);
      this.out=this.ctx.createGain();this.out.gain.value=.6;this.out.connect(comp);
    }
    this.ctx.resume();
  },
  // probka co tercje mala od A0 (MIDI 21)
  root:n=>Math.max(21,Math.min(108,21+Math.round((n-21)/3)*3)),
  load(root){
    if(!this.buffers.has(root)){
      const name=['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B'][root%12]+(Math.floor(root/12)-1);
      const p=fetch(this.BASE+name+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>this.ctx.decodeAudioData(b))
        .then(b=>{this.buffers.set(root,b);this.level.set(root,this.gainFor(b))}).catch(()=>{this.offline=true;this.buffers.delete(root)});
      this.buffers.set(root,p);
    }
    return this.buffers.get(root);
  },
  // glide: [[sekundy od startu, poltony]] z pitch bendu; key: nazwa tracka (do wyciszania w locie)
  // wyrownanie probek miedzy rejestrami: poziom z pierwszych 0,4 s (RMS)
  // miara: najglosniejsze okno 50 ms w pierwszych 2 s fragmentu; ta sama dla pianina i sampli z projektu
  gainFor(b,from=0,to=b.duration){
    const d=b.getChannelData(0),sr=b.sampleRate,a=Math.floor(from*sr),z=Math.min(d.length,Math.floor(Math.min(to,from+2)*sr)),w=Math.round(sr*.05);
    let best=0,peak=0;
    for(let i=a;i<z;i+=w){let sum=0;const end=Math.min(z,i+w);for(let j=i;j<end;j++){sum+=d[j]*d[j];if(Math.abs(d[j])>peak)peak=Math.abs(d[j])}best=Math.max(best,sum/w)}
    return best?Math.min(8,.13/Math.sqrt(best),1.2/peak):1;
  },
  // ---------- sample z projektu ----------
  files:new Map(),chokes:new Map(),missing:new Set(),
  sampleKey:spec=>spec.project+'/'+spec.file,
  loadSample(spec){
    const k=this.sampleKey(spec);
    if(!this.files.has(k)){
      const p=fetch('/sample?id='+spec.project+'&file='+encodeURIComponent(spec.file)).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(async data=>{
        const rate=this.wavRate(data);                    // przed dekodowaniem: decodeAudioData zmienia czestotliwosc
        const buffer=await this.ctx.decodeAudioData(data);
        this.files.set(k,{buffer,rate:rate||buffer.sampleRate,gains:new Map()});
      }).catch(()=>{this.files.delete(k);this.missing.add(k)});
      this.files.set(k,p);
    }
    return this.files.get(k);
  },
  wavRate(data){
    const v=new DataView(data);
    for(let o=12;o+8<=v.byteLength;){const len=v.getUint32(o+4,true);if(v.getUint32(o,false)===0x666d7420) return v.getUint32(o+12,true);o+=8+len+(len&1)}
    return 0;
  },
  // spec: {project,file,from,to (ramki),rate (wysokosc),oneShot,choke,reverse}; offset: sekundy juz "zagrane"
  sample(spec,when,dur,vel,key,offset=0){
    const f=this.files.get(this.sampleKey(spec));if(!f?.buffer) return false;
    let from=spec.from/f.rate,to=spec.to>spec.from?spec.to/f.rate:f.buffer.duration;
    to=Math.min(to,f.buffer.duration);
    const gk=from+'-'+to;if(!f.gains.has(gk)) f.gains.set(gk,this.gainFor(f.buffer,from,to));
    const rate=spec.rate||1,full=(to-from)/rate-offset,len=spec.oneShot?full:Math.min(dur,full);
    if(len<=0) return true;
    const src=this.ctx.createBufferSource(),g=this.ctx.createGain();
    src.buffer=f.buffer;src.playbackRate.value=rate;
    const amp=vel*(this.flat?f.gains.get(gk):spec.gain??1);   // z projektu: surowy poziom sampla i suwaki pada
    g.gain.setValueAtTime(amp,when);
    g.gain.setValueAtTime(amp,when+Math.max(0,len-.012));
    g.gain.linearRampToValueAtTime(0,when+len);
    src.connect(g);g.connect(this.bus(key));src.start(when,from+offset*rate);src.stop(when+len+.01);
    if(spec.choke){const old=this.chokes.get(spec.choke);if(old&&old.at<when){try{old.src.stop(when)}catch{}}this.chokes.set(spec.choke,{src,at:when})}
    src.key=key;this.voices.add(src);src.onended=()=>this.voices.delete(src);
    return true;
  },
  note(n,when,dur,vel,glide,key){
    const g=this.ctx.createGain(),buf=this.buffers.get(this.root(n));
    let src;
    if(buf instanceof AudioBuffer){
      src=this.ctx.createBufferSource();src.buffer=buf;src.playbackRate.value=2**((n-this.root(n))/12);
      g.gain.setValueAtTime(vel*(this.flat?this.level.get(this.root(n))??1:1),when);
    }else{
      src=this.ctx.createOscillator();src.type='triangle';src.frequency.value=440*2**((n-69)/12);
      g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(vel*.4,when+.01);g.gain.setTargetAtTime(vel*.1,when+.02,.4);
    }
    if(glide){
      const p=src.playbackRate||src.frequency,base=p.value;
      for(const [at,st] of glide) p.setValueAtTime(base*2**(st/12),when+at);
    }
    src.key=key;
    g.gain.setTargetAtTime(0,when+dur,.08);
    src.connect(g);g.connect(this.bus(key));src.start(when);src.stop(when+dur+.6);
    this.voices.add(src);src.onended=()=>this.voices.delete(src);
  },
  // perkusja DrumSynth: proste syntetyczne brzmienia
  synth(c,dest,kind,when,amp){
    const g=c.createGain(),len={kick:.25,snare:.18,tom:.3,cymbal:.8,hat:.05}[kind];
    g.gain.setValueAtTime(amp,when);g.gain.exponentialRampToValueAtTime(amp*.001,when+len);g.connect(dest);
    const play=src=>{src.start(when);src.stop(when+len);return src};
    if(kind==='kick'||kind==='tom'){
      const o=c.createOscillator(),f=kind==='kick'?150:220;o.frequency.setValueAtTime(f,when);o.frequency.exponentialRampToValueAtTime(f/3,when+len);o.connect(g);return play(o);
    }
    const noise=c.createBuffer(1,c.sampleRate,c.sampleRate),d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const src=c.createBufferSource(),hp=c.createBiquadFilter();src.buffer=noise;hp.type='highpass';hp.frequency.value=kind==='snare'?1200:7000;
    src.connect(hp);hp.connect(g);return play(src);
  },
  // wyrownanie syntezy ta sama miara co sample: kazdy rodzaj renderowany raz na sucho
  drumLevels:{},
  calibrate(){
    return this.calibrated??=Promise.all(['kick','snare','tom','cymbal','hat'].map(async kind=>{
      const c=new OfflineAudioContext(1,this.ctx.sampleRate,this.ctx.sampleRate);
      this.synth(c,c.destination,kind,0,1);
      this.drumLevels[kind]=this.gainFor(await c.startRendering());
    }));
  },
  drum(kind,when,vel,key){
    const src=this.synth(this.ctx,this.bus(key),kind,when,vel*(this.drumLevels[kind]??1));
    src.key=key;this.voices.add(src);src.onended=()=>this.voices.delete(src);
  },
  previewDrum(kind){this.init();this.drum(kind,this.ctx.currentTime,.7)},
  async preview(n){this.init();await this.load(this.root(n));this.note(n,this.ctx.currentTime,.3,.7)},
  // notes() i bounds() (poczatek i koniec petli) czytane na biezaco, wiec edycje slychac od razu
  async start(notes,bounds,bpm,pos,onFrame){
    this.stop();this.init();this.on=true;
    const run=this.run;
    const perSec=()=>bpm*16;                      // 960 pulsow na cwiercnute
    await this.prepare(notes());
    if(run!==this.run) return;
    const [a0,b0]=bounds();
    let from=pos<a0||pos>=b0?a0:pos,t0=this.ctx.currentTime+.05,done=from;
    let entered=true;                             // poczatek lub powrot petli: dogrywamy trwajace klipy audio
    const schedule=()=>{
      if(run!==this.run) return;
      let until=from+(this.ctx.currentTime+.2-t0)*perSec();
      for(;;){
        const [a,b]=bounds();
        if(entered){entered=false;for(const n of notes()) if(n.audio&&n.s<done&&n.e>done) for(const sp of n.smp) this.sample(sp,t0+(done-from)/perSec(),(Math.min(n.e,b)-done)/perSec(),this.loud(n.v,n.mix),n.t,(done-n.s)/perSec())}
        for(const n of notes()) if(n.s>=done&&n.s<Math.min(until,b))
          if(n.smp&&n.smp.every(sp=>this.files.get(this.sampleKey(sp))?.buffer)){
            for(const sp of n.smp) this.sample(sp,t0+(n.s-from)/perSec(),(Math.min(n.e,b)-n.s)/perSec(),this.loud(n.v,n.mix)/(this.flat?Math.sqrt(n.smp.length):1),n.t);
          }else if(!n.audio)
          n.drum?this.drum(n.drum,t0+(n.s-from)/perSec(),this.loud(n.v,n.mix),n.t)
                :this.note(n.n,t0+(n.s-from)/perSec(),(Math.min(n.e,b)-n.s)/perSec(),this.loud(n.v,n.mix),n.glide?.map(([d,st])=>[d/perSec(),st]),n.t);
        if(until<b) break;
        t0+=(b-from)/perSec();until-=b-from;from=a;done=a;entered=true; // petla
      }
      done=Math.max(done,until);
    };
    schedule();this.timer=setInterval(schedule,50);
    const tick=()=>{
      if(run!==this.run) return;
      let p=from+(this.ctx.currentTime-t0)*perSec();
      const [a,b]=bounds();if(p<from&&from===a&&this.ctx.currentTime<t0) p+=b-a;
      this.pos=Math.max(0,p);onFrame(this.pos);this.frame=requestAnimationFrame(tick);
    };
    tick();
  },
  // pobiera z gory wszystko, co zaraz zagra
  prepare(notes){
    this.init();
    const jobs=[this.calibrate()];
    for(const n of notes){
      if(n.smp) for(const sp of n.smp) jobs.push(this.loadSample(sp));
      else if(!n.drum) jobs.push(this.load(this.root(n.n)));
    }
    return Promise.all(jobs);
  },
  silence(off){for(const v of this.voices) if(v.key&&off(v.key)){try{v.stop()}catch{}}},
  stop(){
    this.run++;this.on=false;clearInterval(this.timer);cancelAnimationFrame(this.frame);
    for(const v of this.voices){try{v.stop()}catch{}}
    this.voices.clear();
  }
};
