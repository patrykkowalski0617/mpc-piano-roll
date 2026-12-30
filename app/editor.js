// Mysz i klawiatura na siatce: przesuwanie widoku, edycja nut, cofanie, odtwarzanie, zapis kopii.
// Korzysta ze zmiennych index.html (model, seq, rects, pitches...). Plik projektu nie jest zmieniany.
'use strict';
let undoStack=[],redoStack=[],selected=null,drag=null,drawMode=false,playPos=0;
const EDGE=8;
const dirty=()=>undoStack.length>0;
function resetHistory(){undoStack=[];redoStack=[];selected=null;Player.stop();playPos=0;buttons()}
function buttons(){
  $('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length;
  $('export').disabled=$('discard').disabled=!dirty();
  $('play').textContent=Player.on?'■ Stop':'▶ Graj';
}
const snap=p=>{const q=+$('snap').value;return Math.round(p/q)*q};
const point=ev=>{const b=sc.getBoundingClientRect();return {x:ev.clientX-b.left,y:ev.clientY-b.top}};
const tickAt=x=>(x-KEYW+sc.scrollLeft)/pxq, pitchAt=y=>hi-Math.floor((y-RULER+sc.scrollTop)/rowH);
function hit(x,y){
  if(x<=KEYW||y<=RULER) return null;
  const all=rects.filter(q=>x>=q.x&&x<=q.x+q.w&&y>=q.y&&y<=q.y+q.h);
  return all.findLast(q=>q.n.t===armed)||all.at(-1)||null;
}
const onEdge=(q,x)=>x>=q.x+q.w-Math.min(EDGE,q.w/3);

// ---------- zmiany w danych projektu ----------
// historia: kopia listy zdarzen klipu sprzed zmiany; przywracamy w tej samej tablicy
const snapshot=events=>({events,copy:structuredClone(events)});
function restore(from,to){
  const h=from.pop();if(!h) return;
  to.push(snapshot(h.events));h.events.splice(0,h.events.length,...structuredClone(h.copy));
  selected=null;rebuild();
}
function rebuild(){
  model=buildModel(model.data);refresh();buttons();
}
function commit(h){undoStack.push(h);redoStack=[];rebuild()}
// czas w klipie z pozycji w sekwencji (w zapetlonym klipie zawija sie)
const clipTime=(clip,at)=>clip.rep?clip.start+((at%clip.clen)+clip.clen)%clip.clen:Math.max(0,at);
function change(n,dt,dp,dlen){
  if(trackOf(n.t).rhythm) dp=0;                 // perkusji nie przenosimy miedzy padami
  const e=n.ev,at=n.clip.rep?e.time-n.clip.start:e.time;
  e.time=clipTime(n.clip,at+dt);
  e.note.note=Math.max(0,Math.min(127,e.note.note+dp));
  e.note.length=Math.max(Math.min(+$('snap').value,120),e.note.length+dlen);
}
function clipFor(name){
  const i=model.seqs.indexOf(seq()),v=model.data.sequences[i].value,len=seq().len;
  for(const map of v.trackClipMaps) for(const c of map) if(c.key===name&&c.value.eventList){
    const cl=c.value,start=cl.startPulses||0,clen=(cl.endPulses??len)-start;
    return {events:cl.eventList.events,start,clen,rep:!!(cl.loop&&clen>0&&clen<len)};
  }
  return null;
}
function create(at,pitch){
  const row=pitch<floor?drumRows[floor-1-pitch]:null;
  if(row) armed=row.t;
  const t=trackOf(armed);if(!t){say('Najpierw kliknij nazwę tracka');return null}
  if(t.rhythm&&!row){say('Perkusję rysuj w jej wierszach pod nutami');return null}
  const clip=clipFor(armed);if(!clip){say('Ten track nie ma klipu w tej sekwencji');return null}
  const i=model.seqs.indexOf(seq()),trans=model.data.sequences[i].value.transposition||0;
  let w=row?row.w:pitch-(t.base+trans+fixOf(t));
  if(t.type==='keygroup') w-=keygroupShift(t.prog,w).st;
  w=Math.max(0,Math.min(127,w));
  const h=snapshot(clip.events),len=Math.max(+$('snap').value,120);
  const e={version:2,time:clipTime(clip,at),type:3,channel:1,selected:false,muted:false,invented:false,note:{version:1,note:w,velocity:.7874015748031497,length:len}};
  clip.events.push(e);hidden.delete(armed);selected=e;
  return {h,e,clip,pitch};
}
function remove(n){
  const h=snapshot(n.clip.events);n.clip.events.splice(n.clip.events.indexOf(n.ev),1);selected=null;commit(h);
}
const noteOf=e=>seq().notes.find(n=>n.ev===e);

// ---------- mysz ----------
sc.addEventListener('pointerdown',ev=>{
  const {x,y}=point(ev);
  if(!model||ev.button>1||x>sc.clientWidth||y>sc.clientHeight) return;
  $('side').classList.remove('open');
  const q=ev.button===0?hit(x,y):null;
  drag={x:ev.clientX,y:ev.clientY,l:sc.scrollLeft,t:sc.scrollTop,lx:ev.clientX,ly:ev.clientY,ox:ev.clientX,oy:ev.clientY,mode:'pan',moved:false};
  if(y<RULER) drag.mode='zx';
  else if(x<KEYW) drag.mode='zy';
  else if(q){
    const n=q.n;selected=n.ev;armed=n.t;
    Object.assign(drag,{mode:onEdge(q,x)?'resize':'move',n,h:snapshot(n.clip.events),orig:structuredClone(n.ev),pitch:n.n});
    hear(n);legend();draw();
  }else if(drawMode&&ev.button===0){
    const q_=+$('snap').value,at=Math.floor(tickAt(x)/q_)*q_,made=create(at,pitchAt(y));
    if(made){Object.assign(drag,{mode:'new',at,...made});hear(noteOf(made.e));rebuild()}
  }else if(selected){selected=null;draw()}
  sc.setPointerCapture(ev.pointerId);ev.preventDefault();
});
sc.addEventListener('pointermove',ev=>{
  const {x,y}=point(ev);
  if(!drag){
    const q=model&&hit(x,y);
    sc.style.cursor=q?(onEdge(q,x)?'ew-resize':'move'):drawMode&&x>KEYW&&y>RULER?'crosshair':'';
    return;
  }
  if(Math.abs(ev.clientX-drag.x)+Math.abs(ev.clientY-drag.y)>3) drag.moved=true;
  if(drag.mode==='pan'){sc.scrollLeft=drag.l-(ev.clientX-drag.x);sc.scrollTop=drag.t-(ev.clientY-drag.y);zoomed=true;sc.style.cursor='grabbing'}
  else if(drag.mode==='zx'){if(drag.moved) zoom(Math.exp((ev.clientY-drag.ly)*.01),1,drag.ox,drag.oy)}
  else if(drag.mode==='zy') zoom(1,Math.exp((ev.clientX-drag.lx)*.01),drag.ox,drag.oy);
  else if(drag.moved&&drag.mode==='new'){
    drag.e.note.length=Math.max(+$('snap').value,120,snap(tickAt(x)-drag.at));model=buildModel(model.data);refresh();
  }else if(drag.moved){
    const dt=snap((ev.clientX-drag.x)/pxq),dp=drag.mode==='move'?-Math.round((ev.clientY-drag.y)/rowH):0;
    const e=drag.n.ev;e.time=drag.orig.time;e.note.note=drag.orig.note.note;e.note.length=drag.orig.note.length;
    drag.mode==='move'?change(drag.n,dt,dp,0):change(drag.n,0,0,dt);
    model=buildModel(model.data);refresh();
    const pitch=drag.pitch+dp;if(dp&&!trackOf(drag.n.t).rhythm&&pitch!==drag.heard){drag.heard=pitch;Player.preview(pitch)}
  }
  drag.lx=ev.clientX;drag.ly=ev.clientY;
});
function release(){
  if(!drag) return;
  const d=drag;drag=null;sc.style.cursor='';
  if(d.mode==='new') commit(d.h);
  else if((d.mode==='move'||d.mode==='resize')&&JSON.stringify(d.n.ev)!==JSON.stringify(d.orig)) commit(d.h);
  else if(d.mode==='zx'&&!d.moved){
    const b=sc.getBoundingClientRect();
    playPos=Math.max(0,Math.min(seq().len,snap(tickAt(d.x-b.left))));
    Player.on?play():draw();
  }
}
sc.addEventListener('pointerup',release);
sc.addEventListener('pointercancel',release);
sc.addEventListener('contextmenu',ev=>{
  const {x,y}=point(ev),q=hit(x,y);if(!q) return;
  ev.preventDefault();armed=q.n.t;remove(q.n);
});
sc.addEventListener('dblclick',ev=>{const {x,y}=point(ev);if(model&&!drawMode&&!hit(x,y)) refresh(true)});

// ---------- odtwarzanie ----------
// perkusja dostaje rodzaj brzmienia z nazwy tracka
const drumKind=name=>/kick|stop/i.test(name)?'kick':/snare|werb|clap/i.test(name)?'snare':/tom/i.test(name)?'tom':/cym|crash|ride/i.test(name)?'cymbal':'hat';
// rowna glosnosc: ta sama nuta w tym samym momencie z kilku trackow gra raz (inaczej sie sumuje)
function single(notes){
  const m=new Map();
  for(const n of notes){
    const k=n.bend?n:trackOf(n.t).rhythm?drumKind(n.t)+'|'+n.s:n.n+'|'+n.s,old=m.get(k);
    if(!old||n.e>old.e) m.set(k,n);
  }
  return [...m.values()];
}
function audible(){
  // solo gra niezaleznie od widocznosci; bez solo: to, co widac i nie jest wyciszone
  const loud=seq().notes.filter(n=>solos.size?solos.has(n.t):visible(n)&&!isMuted(trackOf(n.t)));
  return (Player.flat?single(loud):loud).map(n=>trackOf(n.t).rhythm?{...n,drum:drumKind(n.t)}:n.bend?{...n,glide:n.bend.map(p=>[p[0],semis(trackOf(n.t),p[1])])}:n);
}
function hear(n){if(!n)return;trackOf(n.t).rhythm?Player.previewDrum(drumKind(n.t)):Player.preview(n.n)}
function play(){
  const s=seq();
  Player.init();for(const n of s.notes) if(!trackOf(n.t).rhythm) Player.load(Player.root(n.n));
  Player.start(audible,s.len,s.bpm||120,playPos,p=>{
    playPos=p;
    const x=KEYW+p*pxq-sc.scrollLeft;
    if(!drag&&(x>sc.clientWidth-24||x<KEYW)) sc.scrollLeft=p*pxq-24;
    draw();
  }).then(()=>{if(Player.offline) say('Brak próbek pianina (internet) – gra syntezator')});
  buttons();
}
function togglePlay(){if(!model) return;if(Player.on){Player.stop();draw();buttons()}else play()}

// ---------- przyciski i klawisze ----------
function setDraw(on){drawMode=on;$('draw').setAttribute('aria-pressed',on)}
$('play').onclick=togglePlay;
$('draw').onclick=()=>setDraw(!drawMode);
$('undo').onclick=()=>restore(undoStack,redoStack);
$('redo').onclick=()=>restore(redoStack,undoStack);
$('discard').onclick=()=>{resetHistory();loadedKey='';tick()};
$('export').onclick=async()=>{
  $('export').disabled=true;say('Zapisuję kopię…');
  try{const name=await saveCopy(Music.writeNotes(shownText,model.data),'edycja');undoStack=[];redoStack=[];buttons();say('Zapisano „'+name+'” – otwórz w MPC')}
  catch(e){say('Kopia nieudana: '+e.message);buttons()}
};
addEventListener('keydown',ev=>{
  if(!model||ev.target.matches('input,select')) return;
  const k=ev.key.toLowerCase();
  if(k===' '){ev.preventDefault();togglePlay()}
  else if((ev.ctrlKey||ev.metaKey)&&k==='z'){ev.preventDefault();ev.shiftKey?$('redo').click():$('undo').click()}
  else if((ev.ctrlKey||ev.metaKey)&&k==='y'){ev.preventDefault();$('redo').click()}
  else if(k==='b'&&!ev.ctrlKey) setDraw(!drawMode);
  else if(selected){
    const n=noteOf(selected);if(!n) return;
    const q=+$('snap').value>1?+$('snap').value:60,move={arrowup:[0,ev.shiftKey?12:1],arrowdown:[0,ev.shiftKey?-12:-1],arrowleft:[-q,0],arrowright:[q,0]}[k];
    if(k==='delete'||k==='backspace'){ev.preventDefault();remove(n)}
    else if(move){ev.preventDefault();const h=snapshot(n.clip.events);change(n,move[0],move[1],0);if(move[1]&&!trackOf(n.t).rhythm)Player.preview(n.n+move[1]);commit(h)}
  }
});
addEventListener('beforeunload',ev=>{if(dirty()){ev.preventDefault();ev.returnValue=''}});
buttons();
