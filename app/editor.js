// Mysz i klawiatura na siatce: przesuwanie widoku, edycja nut, cofanie, odtwarzanie, zapis kopii.
// Korzysta ze zmiennych index.html (model, seq, rects, pitches...). Plik projektu nie jest zmieniany.
'use strict';
let picked=new Set();
let undoStack=[],redoStack=[],selected=null,drag=null,tool='',playPos=0,loop={a:0,b:0,on:false};
const EDGE=8;
const dirty=()=>undoStack.length>0;
// tracki, ktorych mute w podgladzie rozni sie od zapisanego w projekcie
// tracki z innym kolorem niz w pliku
const recoloured=()=>Object.fromEntries((model?.tracks||[]).filter(t=>t.colour!==t.file).map(t=>[t.idx,t.colour]));
const changed=()=>dirty()||Object.keys(recoloured()).length>0;
const mutedTracks=()=>Object.fromEntries((model?.tracks||[]).filter(t=>isMuted(t)!==t.muted).map(t=>[t.idx,isMuted(t)]));
function resetHistory(){undoStack=[];redoStack=[];selected=null;picked.clear();Player.stop();playPos=0;buttons()}
function buttons(){
  $('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length;
  $('export').disabled=$('discard').disabled=$('save').disabled=!changed();
  if($('save').disabled) disarm();
  $('loop').setAttribute('aria-pressed',loop.on);
  $('exportmute').disabled=!model||(!changed()&&!Object.keys(mutedTracks()).length);
  const p=$('play'),label=Player.on?'Zatrzymaj':'Graj';
  p.setAttribute('aria-label',label);p.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(Player.on?'M5 5h14v14H5z':'M6 4l14 8-14 8z')+'"/></svg>';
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
  const all=[].concat(h);
  to.push(all.map(s=>snapshot(s.events)));
  for(const s of all) s.events.splice(0,s.events.length,...structuredClone(s.copy));
  selected=null;picked.clear();rebuild();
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
  if(dlen) e.note.length=Math.max(minLength(),e.note.length+dlen);
}
const gridQ=()=>+$('snap').value;
const minLength=()=>gridQ()>1?gridQ():10;
// zaznaczone nuty (kazde zdarzenie raz, takze w zapetlonym klipie)
function chosen(){
  const events=new Set(picked);if(selected) events.add(selected);
  const out=new Map();for(const n of seq().notes) if(events.has(n.ev)&&!out.has(n.ev)) out.set(n.ev,n);
  return [...out.values()];
}
const snapshots=notes=>[...new Set(notes.map(n=>n.clip.events))].map(snapshot);
// poczatek nuty w sekwencji (w jej klipie)
const startOf=n=>n.clip.rep?n.ev.time-n.clip.start:n.ev.time;
function quantize(){
  const q=gridQ(),notes=chosen();
  if(q<=1){say('Wybierz siatkę');return}
  if(!notes.length){say('Najpierw zaznacz nuty (narzędzie Zaznacz)');return}
  const moves=notes.map(n=>[n,Math.round(startOf(n)/q)*q-startOf(n)]).filter(m=>m[1]);
  if(!moves.length){say('Zaznaczone nuty już są na siatce');return}
  const h=snapshots(moves.map(m=>m[0]));
  for(const [n,dt] of moves) change(n,dt,0,0);
  const keep=[selected,new Set(picked)];commit(h);[selected,picked]=keep;refresh();
  say('Na siatkę: '+moves.length+' nut');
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
  const h=snapshot(clip.events),len=gridQ()>1?gridQ():240;
  const e={version:2,time:clipTime(clip,at),type:3,channel:1,selected:false,muted:false,invented:false,note:{version:1,note:w,velocity:.7874015748031497,length:len}};
  clip.events.push(e);hidden.delete(armed);selected=e;
  return {h,e,clip,pitch};
}
function remove(n){
  const notes=picked.has(n.ev)?chosen():[n],h=snapshots(notes);
  for(const x of notes) x.clip.events.splice(x.clip.events.indexOf(x.ev),1);
  selected=null;picked.clear();commit(h);
}
const noteOf=e=>seq().notes.find(n=>n.ev===e);

// ---------- gumka, schowek ----------
let clipboard=[],mouseAt=null;
function selectionButtons(){
  const none=!picked.size&&!selected;
  $('copy').disabled=$('clear').disabled=$('quantize').disabled=none;
  $('paste').disabled=!clipboard.length;
}
// usuwa nuty pod kursorem (takze miedzy kolejnymi punktami ruchu); cale przeciagniecie to jeden krok cofania
function erase(x,y){
  const [x0,y0]=drag.last||[x,y],steps=Math.max(1,Math.ceil(Math.hypot(x-x0,y-y0)/4));
  drag.last=[x,y];
  for(let i=1;i<=steps;i++){
    const q=hit(x0+(x-x0)*i/steps,y0+(y-y0)*i/steps);if(!q) continue;
    const events=q.n.clip.events,at=events.indexOf(q.n.ev);if(at<0) continue;
    if(!drag.h.some(h=>h.events===events)) drag.h.push(snapshot(events));
    events.splice(at,1);picked.delete(q.n.ev);if(selected===q.n.ev) selected=null;
    rebuild();
  }
}
function copy(){
  const notes=chosen();if(!notes.length){say('Najpierw zaznacz nuty');return}
  clipboard=notes.map(n=>({track:n.t,at:startOf(n),e:structuredClone(n.ev)}));
  selectionButtons();say('Skopiowano nuty: '+notes.length);
}
// bez podanego miejsca: tuz za oryginalem, o pelne cwiercnuty albo takty, zeby rytm sie zgadzal
function paste(where){
  if(!clipboard.length) return;
  const first=Math.min(...clipboard.map(c=>c.at)),end=Math.max(...clipboard.map(c=>c.at+c.e.note.length));
  const unit=end-first>960?BAR:960,base=Math.floor(first/unit)*unit,q=gridQ();
  const offset=where==null?Math.ceil((end-base)/unit)*unit:(q>1?Math.floor(where/q)*q:Math.round(where))-first;
  const h=[],made=[];let skipped=0;
  for(const c of clipboard){
    const clip=clipFor(c.track),at=c.at+offset;
    if(!clip||at<0||at>=seq().len){skipped++;continue}
    if(!h.some(x=>x.events===clip.events)) h.push(snapshot(clip.events));
    const e=structuredClone(c.e);delete e._src;e.time=clipTime(clip,at);
    clip.events.push(e);made.push({c,e,at});
  }
  if(!made.length){say('Nie ma gdzie wkleić (koniec sekwencji albo brak klipu)');return}
  armed=made[0].c.track;selected=null;picked=new Set(made.map(m=>m.e));commit(h);
  clipboard=made.map(m=>({track:m.c.track,at:m.at,e:structuredClone(m.e)}));   // kolejne wklejenie idzie dalej
  say('Wklejono nuty: '+made.length+(skipped?' (pominięte: '+skipped+')':''));
}

// ---------- mysz ----------
sc.addEventListener('pointerdown',ev=>{
  const {x,y}=point(ev);
  if(!model||(ev.button>1&&tool!=='bend')||x>sc.clientWidth||y>sc.clientHeight) return;
  $('side').classList.remove('open');
  let q=ev.button===0&&(tool===''||tool==='draw'||tool==='select')?hit(x,y):null;
  const selecting=tool==='select'||ev.shiftKey;    // zaznaczamy tylko w edytowanym tracku
  if(selecting&&q&&q.n.t!==armed) q=null;
  drag={x:ev.clientX,y:ev.clientY,l:sc.scrollLeft,t:sc.scrollTop,lx:ev.clientX,ly:ev.clientY,ox:ev.clientX,oy:ev.clientY,mode:'pan',moved:false};
  if(y<CHORDS-16&&x>KEYW&&ev.button===0) Object.assign(drag,{mode:'loop',at:tickAt(x)});
  else if(y<RULER) drag.mode='zx';
  else if(x<KEYW) drag.mode='zy';
  else if(tool==='erase'&&ev.button===0){Object.assign(drag,{mode:'erase',h:[]});erase(x,y)}
  else if((tool==='mute'||tool==='unmute')&&ev.button===0){
    if(!armed){say('Najpierw kliknij nazwę tracka');drag=null;return}
    Object.assign(drag,{mode:'rect',x0:x,y0:y,rect:{x,y,w:0,h:0}});
  }
  else if(tool==='bend'){
    const made=bendStart(x,y,ev.button===2);
    if(!made){drag=null;return}
    Object.assign(drag,made);bendMove(x,y);
  }
  else if(q&&ev.shiftKey){                        // Shift+klik: dodaj / usun z zaznaczenia
    if(selected) picked.add(selected);
    picked.has(q.n.ev)?picked.delete(q.n.ev):picked.add(q.n.ev);selected=null;drag=null;draw();return;
  }
  else if(q){
    const n=q.n;if(!picked.has(n.ev)) picked=new Set([n.ev]);
    selected=n.ev;armed=n.t;
    const notes=chosen();
    Object.assign(drag,{mode:onEdge(q,x)?'resize':'move',n,h:snapshots(notes),group:notes.map(m=>({n:m,orig:{...m.ev.note,time:m.ev.time}})),pitch:n.n,at:startOf(n)});
    hear(n);legend();draw();
  }else if(ev.button===0&&selecting){
    if(!armed){say('Najpierw kliknij nazwę tracka, w którym chcesz zaznaczać');drag=null;return}
    if(!ev.shiftKey){picked.clear();selected=null}
    Object.assign(drag,{mode:'select',x0:x,y0:y,rect:{x,y,w:0,h:0}});draw();
  }else if(tool==='draw'&&ev.button===0){
    const q_=gridQ(),at=Math.floor(tickAt(x)/q_)*q_,made=create(at,pitchAt(y));picked.clear();
    if(made){Object.assign(drag,{mode:'new',at,...made});hear(noteOf(made.e));rebuild()}
  }else if(selected||picked.size){selected=null;picked.clear();draw()}
  sc.setPointerCapture(ev.pointerId);ev.preventDefault();
});
sc.addEventListener('pointermove',ev=>{
  const {x,y}=point(ev);
  if(!drag){
    const q=model&&hit(x,y);
    const grid=x>KEYW&&y>RULER;
    if(x>KEYW&&y<CHORDS-16){sc.style.cursor='col-resize';return}
    sc.style.cursor=tool&&tool!=='draw'&&tool!=='select'?(grid?'crosshair':''):q?(onEdge(q,x)?'ew-resize':'move'):tool==='draw'&&grid?'crosshair':'';
    return;
  }
  if(Math.abs(ev.clientX-drag.x)+Math.abs(ev.clientY-drag.y)>3) drag.moved=true;
  if(drag.mode==='pan'){sc.scrollLeft=drag.l-(ev.clientX-drag.x);sc.scrollTop=drag.t-(ev.clientY-drag.y);zoomed=true;sc.style.cursor='grabbing'}
  else if(drag.mode==='zx'){if(drag.moved) zoom(Math.exp((ev.clientY-drag.ly)*.01),1,drag.ox,drag.oy)}
  else if(drag.mode==='zy') zoom(1,Math.exp((ev.clientX-drag.lx)*.01),drag.ox,drag.oy);
  else if(drag.mode==='rect'||drag.mode==='select'){drag.rect={x:Math.min(x,drag.x0),y:Math.min(y,drag.y0),w:Math.abs(x-drag.x0),h:Math.abs(y-drag.y0)};draw()}
  else if(drag.mode==='bend') bendMove(x,y);
  else if(drag.mode==='erase') erase(x,y);
  else if(drag.mode==='loop'){if(drag.moved) setLoop(drag.at,tickAt(x))}
  else if(drag.moved&&drag.mode==='new'){
    drag.e.note.length=Math.max(minLength(),gridQ()>1?snap(tickAt(x)-drag.at):Math.round(tickAt(x)-drag.at));model=buildModel(model.data);refresh();
  }else if(drag.moved&&drag.group){
    // chwycona nuta trafia na linie siatki, reszta zachowuje odstepy; Alt = bez siatki
    const raw=Math.round((ev.clientX-drag.x)/pxq),free=ev.altKey||gridQ()<=1,dp=drag.mode==='move'?-Math.round((ev.clientY-drag.y)/rowH):0;
    const dt=free?raw:drag.mode==='move'?snap(drag.at+raw)-drag.at:snap(raw);
    for(const {n,orig} of drag.group){n.ev.time=orig.time;n.ev.note.note=orig.note;n.ev.note.length=orig.length}
    for(const {n} of drag.group) drag.mode==='move'?change(n,dt,dp,0):change(n,0,0,dt);
    model=buildModel(model.data);refresh();
    const pitch=drag.pitch+dp;if(dp&&!trackOf(drag.n.t).rhythm&&pitch!==drag.heard){drag.heard=pitch;Player.preview(pitch)}
  }
  drag.lx=ev.clientX;drag.ly=ev.clientY;
});
function release(){
  if(!drag) return;
  const d=drag;drag=null;sc.style.cursor='';
  if(d.mode==='rect') muteRect(d.rect,tool==='mute');
  else if(d.mode==='bend') commit(d.h);
  else if(d.mode==='erase'){if(d.h.length) commit(d.h)}
  else if(d.mode==='select'){
    const r=d.rect,inside=rects.filter(q=>q.x<=r.x+r.w&&q.x+q.w>=r.x&&q.y<=r.y+r.h&&q.y+q.h>=r.y);
    for(const q of inside) if(q.n.t===armed) picked.add(q.n.ev);
    say(picked.size?'Zaznaczone nuty: '+picked.size:'Nic nie zaznaczono');draw();
  }
  else if(d.mode==='new') commit(d.h);
  else if(d.group&&d.group.some(({n,orig})=>n.ev.time!==orig.time||n.ev.note.note!==orig.note||n.ev.note.length!==orig.length)){
    const keep=[selected,new Set(picked)];commit(d.h);[selected,picked]=keep;draw();
  }
  else if(d.mode==='loop'&&d.moved){loop.on=true;saveLoop();buttons();draw();Player.on&&play()}
  else if((d.mode==='zx'||d.mode==='loop')&&!d.moved){
    const b=sc.getBoundingClientRect();
    playPos=Math.max(0,Math.min(seq().len,snap(tickAt(d.x-b.left))));
    Player.on?play():draw();
  }
}
sc.addEventListener('pointerup',release);
sc.addEventListener('pointercancel',release);
sc.addEventListener('contextmenu',ev=>{
  if(tool==='bend'){ev.preventDefault();return}
  const {x,y}=point(ev),q=hit(x,y);if(!q) return;
  ev.preventDefault();armed=q.n.t;remove(q.n);
});
sc.addEventListener('dblclick',ev=>{const {x,y}=point(ev);if(model&&!tool&&!hit(x,y)) refresh(true)});

// ---------- mute nut prostokatem (uzbrojony track) ----------
function muteRect(r,on){
  const found=rects.filter(q=>q.n.t===armed&&q.x<=r.x+r.w&&q.x+q.w>=r.x&&q.y<=r.y+r.h&&q.y+q.h>=r.y&&!!q.n.ev.muted!==on);
  if(!found.length){draw();return}
  const snaps=new Map();for(const q of found) if(!snaps.has(q.n.clip.events)) snaps.set(q.n.clip.events,snapshot(q.n.clip.events));
  for(const q of found) q.n.ev.muted=on;
  Player.silence(name=>name===armed&&on);
  commit([...snaps.values()]);
}

// ---------- rysowanie pitch bendu ----------
const isBend=e=>e.type===1&&e.automation?.parameter===128&&e.automation.note>=256;
const bendValue=(events,at)=>events.filter(e=>isBend(e)&&e.time<=at).sort((a,b)=>a.time-b.time).at(-1)?.automation.value??.5;
const bendEvent=(time,value,invented=false)=>({version:2,time,type:1,channel:0,selected:false,muted:false,invented,automation:{note:256,value,parameter:128}});
// punkt wyjscia: nuta uzbrojonego tracka pod kursorem (najblizsza wysokoscia)
function bendStart(x,y,erase){
  if(!armed){say('Najpierw kliknij nazwę tracka');return null}
  if(trackOf(armed).rhythm){say('Bend rysuje się tylko na trackach melodycznych');return null}
  const at=tickAt(x),p=pitchAt(y);
  const n=seq().notes.filter(n=>n.t===armed&&at>=n.s&&at<n.e).sort((a,b)=>Math.abs(a.n-p)-Math.abs(b.n-p))[0];
  if(!n){say('Zacznij na nucie tracka '+armed);return null}
  return {mode:'bend',n,erase,h:snapshot(n.clip.events),step:Math.max(30,Math.min(120,+$('snap').value/4)),points:new Map(),last:null};
}
function bendMove(x,y){
  const d=drag,n=d.n,t=trackOf(n.t),[up,down]=rangeOf(t);
  const row=RULER+(hi-n.n+.5)*rowH-sc.scrollTop;
  let st=d.erase?0:Math.max(-down,Math.min(up,(row-y)/rowH));
  if(Math.abs(st-Math.round(st))<.2) st=Math.round(st);
  const v=Math.round((.5+(st?st/(st>0?up:down):0)/2)*1e6)/1e6;
  const at=Math.max(n.s,Math.min(n.e-1,tickAt(x))),k=Math.floor((at-n.s)/d.step),from=d.last??k;
  const fromV=d.lastV??v;
  for(let i=Math.min(from,k);i<=Math.max(from,k);i++) d.points.set(i,k===from?v:Math.round((fromV+(v-fromV)*(i-from)/(k-from))*1e6)/1e6);
  d.last=k;d.lastV=v;
  const keys=[...d.points.keys()],a=n.s+Math.min(...keys)*d.step,b=Math.min(n.e,n.s+(Math.max(...keys)+1)*d.step);
  const orig=d.h.copy,ca=clipTime(n.clip,a),cb=ca+(b-a),after=bendValue(orig,cb);
  const kept=orig.filter(e=>!(isBend(e)&&e.time>=ca&&e.time<=cb)).map(e=>structuredClone(e));
  if(!orig.some(isBend)) kept.push(bendEvent(0,.5,true));
  let prev=bendValue(orig,ca-1);
  for(const i of keys.sort((p,q)=>p-q)){const val=d.points.get(i);if(val!==prev) kept.push(bendEvent(ca+(n.s+i*d.step-a),val));prev=val}
  if(after!==prev) kept.push(bendEvent(cb,after));
  n.clip.events.splice(0,n.clip.events.length,...kept.sort((p,q)=>p.time-q.time));
  model=buildModel(model.data);refresh();
}

// ---------- petla (jak w aranzerze MPC: pasek nad siatka), cale takty ----------
const loopKey=()=>'loop:'+lastName+':'+seq().key;
function setLoop(p,q){
  const len=seq().len,a=Math.max(0,Math.floor(Math.min(p,q)/BAR)*BAR),b=Math.min(len,Math.ceil(Math.max(p,q)/BAR)*BAR);
  loop={a:Math.min(a,len-BAR),b:Math.max(b,a+BAR),on:loop.on||true};draw();
}
// bez wlasnego ustawienia: petla zapisana w sekwencji, jesli obejmuje tylko jej czesc
function loadLoop(){
  const s=seq(),own=store.get(loopKey(),null);
  if(own) loop=own;
  else{const part=s.loopEnd>s.loopStart&&(s.loopStart>0||s.loopEnd<s.len);loop={a:part?s.loopStart:0,b:part?s.loopEnd:0,on:part&&s.loopOn}}
  if(loop.b>s.len||loop.a>=loop.b) loop={a:0,b:0,on:false};
  buttons();
}
const saveLoop=()=>store.set(loopKey(),loop);
const bounds=()=>loop.on&&loop.b>loop.a?[loop.a,loop.b]:[0,seq().len];
function toggleLoop(){
  if(!model) return;
  if(!(loop.b>loop.a)){const a=Math.floor(Math.min(playPos,seq().len-1)/BAR)*BAR;loop={a,b:Math.min(seq().len,a+4*BAR),on:false}}
  loop.on=!loop.on;saveLoop();buttons();draw();Player.on&&play();
}

// ---------- odtwarzanie ----------
// perkusja dostaje rodzaj brzmienia z nazwy tracka
const drumKind=name=>/kick|stop/i.test(name)?'kick':/snare|werb|clap/i.test(name)?'snare':/tom/i.test(name)?'tom':/cym|crash|ride/i.test(name)?'cymbal':'hat';
// rowna glosnosc: ta sama nuta w tym samym momencie z kilku trackow gra raz (inaczej sie sumuje)
function single(notes){
  const m=new Map();
  for(const n of notes){
    const k=n.bend?n:n.smp?n.smp.map(s=>s.file+s.from+s.rate).join()+'|'+n.s:trackOf(n.t).rhythm?drumKind(n.t)+'|'+n.s:n.n+'|'+n.s,old=m.get(k);
    if(!old||n.e>old.e) m.set(k,n);
  }
  return [...m.values()];
}
// ---------- sample z projektu ----------
// jakie pliki i fragmenty graja dla nuty: pad programu Drum albo keygroup z samplami; null = brak (pianino / synteza)
function samplesFor(t,n){
  const p=t.prog;if(p.type!==0&&p.type!==1) return null;
  const inst=p.drum?.instruments||[];
  let i;
  if(p.type===0){const map=p.padNoteMap?.noteForPad||{};const k=Object.keys(map).find(k=>map[k]===n.w);i=k?+k.slice(5):n.w-36}
  else i=inst.slice(0,p.keygroup?.numKeygroups||1).findIndex(x=>n.w>=(x.lowNote??0)&&n.w<=(x.highNote??127));
  const x=inst[i];if(!x) return null;
  const vel=Math.round(n.v*127),tune=o=>(o?.coarseTune||0)+(o?.fineTune||0)/100+(o?.pitch||0);
  const layers=(x.layersv||x.layers||[]).filter(l=>l.active!==false&&!l.mute&&l.sampleFile&&!l.oscillatorMode&&vel>=(l.velocityStart??0)&&vel<=(l.velocityEnd??127));
  if(!layers.length) return null;
  const group=x.whichMuteGroup?'g'+x.whichMuteGroup:x.monophonic&&p.type===0?'p'+i:'';
  return layers.map(l=>{
    // Start/End pada jak w MPC; 0/0 = caly plik
    const si=l.sliceInfo||{},from=l.sampleStart||si.Start||0,to=l.sampleEnd||si.End||0;
    let semis=p.type===0?tune(p.drum)+tune(x)+tune(l):tune(x)+tune(l);
    if(p.type===1&&l.keyTrackEnable!==false){
      const root=l.rootNote?l.rootNote-1:model.data.samples?.find(s=>s.path===l.sampleFile)?.metadata?.rootNote??60;
      semis=n.n-root;
    }
    const gain=fader(x.mixable?.volume)*(l.volume?.gainCoefficient??1);
    return {project:shownId,file:l.sampleFile,from,to,gain,rate:2**(semis/12),oneShot:p.type===0&&x.triggerMode===0,choke:group&&t.name+'|'+group};
  });
}
// klipy audio z sekwencji (tracki audio i inne)
const audioClips=()=>seq().audio.filter(a=>solos.size?solos.has(a.t):!hidden.has(a.t)&&!isMuted(trackOf(a.t)))
  .map(a=>({...a,audio:true,v:1,mix:trackOf(a.t).level*a.volume,smp:[{project:shownId,file:a.file,from:a.from,to:a.to,rate:1}]}));

function withSound(n){
  const t=trackOf(n.t),smp=samplesFor(t,n);
  if(t.rhythm) return {...n,mix:t.level,drum:drumKind(t.sound),smp};
  return {...n,mix:t.level,smp,glide:n.bend?.map(p=>[p[0],semis(t,p[1])])};
}
function audible(){
  // solo gra niezaleznie od widocznosci; bez solo: to, co widac i nie jest wyciszone
  const loud=seq().notes.filter(n=>!n.mute&&(solos.size?solos.has(n.t):visible(n)&&!isMuted(trackOf(n.t))));
  return [...(Player.flat?single(loud.map(withSound)):loud.map(withSound)),...audioClips()];
}
async function hear(n){
  if(!n) return;
  const x=withSound(n);
  if(x.smp){
    await Player.prepare([x]);
    if(x.smp.filter(sp=>Player.sample(sp,Player.ctx.currentTime,.4,.7,null)).length) return;
  }
  x.drum?Player.previewDrum(x.drum):Player.preview(x.n);
}
function play(){
  const s=seq();
  windows.postMessage('gram');
  Player.prepare(s.notes.map(withSound));
  Player.start(audible,bounds,s.bpm||120,playPos,p=>{
    playPos=p;
    const x=KEYW+p*pxq-sc.scrollLeft;
    if(!drag&&(x>sc.clientWidth-24||x<KEYW)) sc.scrollLeft=p*pxq-24;
    draw();drawMeters();
  }).then(()=>{if(Player.offline) say('Brak próbek pianina (internet) – gra syntezator')});
  buttons();
}
// drugie okno aplikacji nie moze grac w tle: start w jednym zatrzymuje pozostale
const windows=new BroadcastChannel('mpc-piano-roll');
windows.onmessage=()=>{if(Player.on){Player.stop();draw();drawMeters();buttons()}};
function togglePlay(){if(!model) return;if(Player.on){Player.stop();draw();drawMeters();buttons()}else play()}

// ---------- przyciski i klawisze ----------
function setTool(name){
  tool=tool===name?'':name;
  for(const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed',b.dataset.tool===tool);
  if(tool&&tool!=='draw'&&!armed) say('Kliknij nazwę tracka, na którym chcesz pracować');
}
$('play').onclick=togglePlay;
$('quantize').onclick=quantize;
$('copy').onclick=copy;$('paste').onclick=()=>paste();
$('clear').onclick=()=>{const notes=chosen();if(!notes.length) return;picked=new Set(notes.map(n=>n.ev));remove(notes[0]);say('Usunięto nuty: '+notes.length)};
// miejsce wklejania Ctrl+V: tam, gdzie stoi kursor nad siatka
sc.addEventListener('pointermove',ev=>{const {x,y}=point(ev);mouseAt=x>KEYW&&y>RULER?tickAt(x):null});
sc.addEventListener('pointerleave',()=>mouseAt=null);
// zmiana siatki ma byc widoczna: przy zbyt duzym oddaleniu przyblizamy
$('snap').onchange=()=>{
  if(!model) return;
  const q=gridQ();
  if(q>1&&q*pxq<8){const b=sc.getBoundingClientRect();zoom(8/(q*pxq),1,b.left+KEYW,b.top+RULER)}else draw();
  $('snap').blur();
};
const fromStart=()=>{if(!model) return;playPos=bounds()[0];sc.scrollLeft=Math.max(0,playPos*pxq-24);play()};
$('loop').onclick=toggleLoop;
$('restart').onclick=fromStart;
for(const b of document.querySelectorAll('[data-tool]')) b.onclick=()=>setTool(b.dataset.tool);
$('undo').onclick=()=>restore(undoStack,redoStack);
$('redo').onclick=()=>restore(redoStack,undoStack);
$('discard').onclick=()=>{colours={};store.set('colour:'+lastName,colours);resetHistory();loadedKey='';tick()};
// bez mutow: kazda nuta dostaje mute taki, jak w pliku (nowe nuty sa niewyciszone)
function withoutMutes(data){
  const copy=structuredClone(data),orig=JSON.parse(shownText.slice(shownText.indexOf('{'))).data;
  copy.sequences.forEach((s,i)=>s.value.trackClipMaps.forEach((map,j)=>map.forEach((c,k)=>{
    const before=orig.sequences[i].value.trackClipMaps[j][k].value.eventList?.events;
    for(const e of c.value.eventList?.events||[]) if(e.note) e.muted=e._src!=null?!!before[e._src].muted:false;
  })));
  return copy;
}
// zapis w tym samym pliku: dwa klikniecia, zeby nie nadpisac przez przypadek
let armTimer=0;
function disarm(){clearTimeout(armTimer);const b=$('save');b.classList.remove('armed');b.textContent='Zapisz w tym pliku'}
async function saveHere(){
  const b=$('save');
  if(!b.classList.contains('armed')){
    b.classList.add('armed');b.textContent='Na pewno nadpisać?';armTimer=setTimeout(disarm,4000);
    say('Kliknij ponownie. Potem wczytaj projekt w MPC od nowa');return;
  }
  disarm();b.disabled=true;say('Zapisuję…');
  try{
    const text=Music.writeColours(Music.writeNotes(shownText,withoutMutes(model.data)),recoloured());
    const [id,mtime]=loadedKey.split('|');
    if(await post('/save?id='+id+'&mtime='+mtime,Music.gzipMPC(text))!=='ok') throw new Error('MPC zapisał plik w międzyczasie – odrzuć zmiany i spróbuj jeszcze raz');
    colours={};store.set('colour:'+lastName,colours);resetHistory();loadedKey='';
    say('Zapisano w tym pliku – wczytaj projekt w MPC od nowa');
  }catch(e){say('Zapis nieudany: '+e.message);buttons()}
}
async function exportCopy(mutes){
  $('export').disabled=$('exportmute').disabled=true;say('Zapisuję kopię…');
  try{
    let text=Music.writeNotes(shownText,mutes?model.data:withoutMutes(model.data));
    if(mutes) text=Music.writeMutes(text,mutedTracks());
    text=Music.writeColours(text,recoloured());
    // sam dobiera numer: edycja nut albo zapisane mute to zmiana w muzyce, same kolory to poprawka
    const music=dirty()||(mutes&&Object.keys(mutedTracks()).length>0),chosenBump=$('bump').value;
    const name=await saveCopy(text,!chosenBump||chosenBump==='auto'?(music?'minor':'patch'):chosenBump);undoStack=[];redoStack=[];say('Zapisano „'+name+'” – otwórz w MPC');
  }catch(e){say('Kopia nieudana: '+e.message)}
  buttons();
}
$('save').onclick=saveHere;$('export').onclick=()=>exportCopy(false);$('exportmute').onclick=()=>exportCopy(true);
addEventListener('keydown',ev=>{
  if(!model||ev.target.matches('input,select')) return;
  const k=ev.key.toLowerCase();
  if(k===' '){ev.preventDefault();if(ev.repeat) return;ev.shiftKey?fromStart():togglePlay()}
  else if((ev.ctrlKey||ev.metaKey)&&k==='z'){ev.preventDefault();ev.shiftKey?$('redo').click():$('undo').click()}
  else if((ev.ctrlKey||ev.metaKey)&&k==='y'){ev.preventDefault();$('redo').click()}
  else if(k==='l'&&!ev.ctrlKey&&!ev.metaKey) toggleLoop();
  else if((ev.ctrlKey||ev.metaKey)&&k==='c'){if(picked.size||selected){ev.preventDefault();copy()}}
  else if((ev.ctrlKey||ev.metaKey)&&k==='v'){if(clipboard.length){ev.preventDefault();paste(mouseAt)}}
  else if(k==='e'&&!ev.ctrlKey&&!ev.metaKey) setTool('erase');
  else if(!ev.ctrlKey&&!ev.metaKey&&'bnup'.includes(k)&&k.length===1) setTool({b:'draw',n:'mute',u:'unmute',p:'bend'}[k]);
  else if(k==='v'&&!ev.ctrlKey&&!ev.metaKey) setTool('select');
  else if(k==='q'&&!ev.ctrlKey&&!ev.metaKey) quantize();
  else if(selected||picked.size){
    const notes=chosen();if(!notes.length) return;
    const n=notes[0],q=gridQ()>1?gridQ():10,move={arrowup:[0,ev.shiftKey?12:1],arrowdown:[0,ev.shiftKey?-12:-1],arrowleft:[-q,0],arrowright:[q,0]}[k];
    if(k==='delete'||k==='backspace'){ev.preventDefault();picked=new Set(notes.map(x=>x.ev));remove(n)}
    else if(move){
      ev.preventDefault();const h=snapshots(notes),keep=[selected,new Set(picked)];
      for(const x of notes) change(x,move[0],move[1],0);
      if(move[1]&&!trackOf(n.t).rhythm)Player.preview(n.n+move[1]);
      commit(h);[selected,picked]=keep;draw();
    }
  }
});
addEventListener('beforeunload',ev=>{if(dirty()){ev.preventDefault();ev.returnValue=''}});
buttons();
