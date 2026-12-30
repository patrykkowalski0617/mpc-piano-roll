// Odtwarzacz: fortepian z probek Salamander (CC-BY, Alexander Holm, serwowane przez tonejs.github.io);
// bez internetu gra prosty syntezator.
'use strict';
const Player={
  BASE:'https://tonejs.github.io/audio/salamander/',
  ctx:null,out:null,timer:0,frame:0,on:false,pos:0,t0:0,from:0,next:0,buffers:new Map(),voices:new Set(),offline:false,buses:new Map(),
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
  // glosnosc nuty: w trybie rownym stala, inaczej z velocity
  loud(v){return this.flat?.7:.25+.75*v},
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
  gainFor(b){
    const d=b.getChannelData(0),n=Math.min(d.length,Math.round(b.sampleRate*.4));let sum=0;
    for(let i=0;i<n;i++) sum+=d[i]*d[i];
    return Math.max(.3,Math.min(4,.08/(Math.sqrt(sum/n)||.08)));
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
  // perkusja: proste syntetyczne brzmienia (bez sampli z projektu)
  drum(kind,when,vel,key){
    const c=this.ctx,g=c.createGain(),len={kick:.25,snare:.18,tom:.3,cymbal:.8,hat:.05}[kind];
    g.gain.setValueAtTime(vel*.9,when);g.gain.exponentialRampToValueAtTime(.001,when+len);g.connect(this.bus(key));
    const play=src=>{src.key=key;src.start(when);src.stop(when+len);this.voices.add(src);src.onended=()=>this.voices.delete(src)};
    if(kind==='kick'||kind==='tom'){
      const o=c.createOscillator(),f=kind==='kick'?150:220;o.frequency.setValueAtTime(f,when);o.frequency.exponentialRampToValueAtTime(f/3,when+len);o.connect(g);play(o);return;
    }
    if(!this.noise){this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);const d=this.noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
    const src=c.createBufferSource(),hp=c.createBiquadFilter();src.buffer=this.noise;hp.type='highpass';hp.frequency.value=kind==='snare'?1200:7000;
    src.connect(hp);hp.connect(g);play(src);
  },
  previewDrum(kind){this.init();this.drum(kind,this.ctx.currentTime,.7)},
  async preview(n){this.init();await this.load(this.root(n));this.note(n,this.ctx.currentTime,.3,.7)},
  // notes() i bounds() (poczatek i koniec petli) czytane na biezaco, wiec edycje slychac od razu
  async start(notes,bounds,bpm,pos,onFrame){
    this.stop();this.init();this.on=true;
    const perSec=()=>bpm*16;                      // 960 pulsow na cwiercnute
    await Promise.all([...new Set(notes().filter(n=>!n.drum).map(n=>this.root(n.n)))].map(r=>this.load(r)));
    if(!this.on) return;
    const [a0,b0]=bounds();
    let from=pos<a0||pos>=b0?a0:pos,t0=this.ctx.currentTime+.05,done=from;
    const schedule=()=>{
      let until=from+(this.ctx.currentTime+.2-t0)*perSec();
      for(;;){
        const [a,b]=bounds();
        for(const n of notes()) if(n.s>=done&&n.s<Math.min(until,b))
          n.drum?this.drum(n.drum,t0+(n.s-from)/perSec(),this.loud(n.v),n.t)
                :this.note(n.n,t0+(n.s-from)/perSec(),(Math.min(n.e,b)-n.s)/perSec(),this.loud(n.v),n.glide?.map(([d,st])=>[d/perSec(),st]),n.t);
        if(until<b) break;
        t0+=(b-from)/perSec();until-=b-from;from=a;done=a;          // petla
      }
      done=Math.max(done,until);
    };
    schedule();this.timer=setInterval(schedule,50);
    const tick=()=>{
      if(!this.on) return;
      let p=from+(this.ctx.currentTime-t0)*perSec();
      const [a,b]=bounds();if(p<from&&from===a&&this.ctx.currentTime<t0) p+=b-a;
      this.pos=Math.max(0,p);onFrame(this.pos);this.frame=requestAnimationFrame(tick);
    };
    tick();
  },
  silence(off){for(const v of this.voices) if(v.key&&off(v.key)){try{v.stop()}catch{}}},
  stop(){
    this.on=false;clearInterval(this.timer);cancelAnimationFrame(this.frame);
    for(const v of this.voices){try{v.stop()}catch{}}
    this.voices.clear();
  }
};
