// Odtwarzacz: fortepian z probek Salamander (CC-BY, Alexander Holm, serwowane przez tonejs.github.io);
// bez internetu gra prosty syntezator.
'use strict';
const Player={
  BASE:'https://tonejs.github.io/audio/salamander/',
  ctx:null,out:null,timer:0,frame:0,on:false,pos:0,t0:0,from:0,next:0,buffers:new Map(),voices:new Set(),offline:false,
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
        .then(b=>{this.buffers.set(root,b)}).catch(()=>{this.offline=true;this.buffers.delete(root)});
      this.buffers.set(root,p);
    }
    return this.buffers.get(root);
  },
  note(n,when,dur,vel){
    const g=this.ctx.createGain(),buf=this.buffers.get(this.root(n));
    let src;
    if(buf instanceof AudioBuffer){
      src=this.ctx.createBufferSource();src.buffer=buf;src.playbackRate.value=2**((n-this.root(n))/12);
      g.gain.setValueAtTime(vel,when);
    }else{
      src=this.ctx.createOscillator();src.type='triangle';src.frequency.value=440*2**((n-69)/12);
      g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(vel*.4,when+.01);g.gain.setTargetAtTime(vel*.1,when+.02,.4);
    }
    g.gain.setTargetAtTime(0,when+dur,.08);
    src.connect(g);g.connect(this.out);src.start(when);src.stop(when+dur+.6);
    this.voices.add(src);src.onended=()=>this.voices.delete(src);
  },
  async preview(n){this.init();await this.load(this.root(n));this.note(n,this.ctx.currentTime,.3,.7)},
  // notes(): nuty do zagrania, czytane na biezaco, wiec edycje slychac od razu
  async start(notes,len,bpm,pos,onFrame){
    this.stop();this.init();this.on=true;
    const perSec=()=>bpm*16;                      // 960 pulsow na cwiercnute
    await Promise.all([...new Set(notes().map(n=>this.root(n.n)))].map(r=>this.load(r)));
    if(!this.on) return;
    let from=pos>=len?0:pos,t0=this.ctx.currentTime+.05,done=from;
    const schedule=()=>{
      let until=from+(this.ctx.currentTime+.2-t0)*perSec();
      for(;;){
        for(const n of notes()) if(n.s>=done&&n.s<Math.min(until,len))
          this.note(n.n,t0+(n.s-from)/perSec(),(n.e-n.s)/perSec(),.25+.75*n.v);
        if(until<len) break;
        t0+=(len-from)/perSec();until-=len-from;from=0;done=0;      // petla
      }
      done=Math.max(done,until);
    };
    schedule();this.timer=setInterval(schedule,50);
    const tick=()=>{
      if(!this.on) return;
      let p=from+(this.ctx.currentTime-t0)*perSec();
      if(p<0) p+=len;
      this.pos=Math.max(0,p);onFrame(this.pos);this.frame=requestAnimationFrame(tick);
    };
    tick();
  },
  stop(){
    this.on=false;clearInterval(this.timer);cancelAnimationFrame(this.frame);
    for(const v of this.voices){try{v.stop()}catch{}}
    this.voices.clear();
  }
};
