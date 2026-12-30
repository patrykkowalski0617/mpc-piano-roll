// Logika muzyczna bez DOM: transpozycje wtyczek, akordy, tonacja, kolory. Uzywana przez index.html i testy w node.
(function(M){
'use strict';

// ---------- stan wtyczki (JUCE base64) ----------
const A='.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+';
function decodeState(state){
  const dot=state.indexOf('.'),len=+state.slice(0,dot);
  if(dot<0||!(len>0)) return new Uint8Array(0);
  const b=new Uint8Array(len);let acc=0,bits=0,o=0;
  for(const c of state.slice(dot+1)){acc|=A.indexOf(c)<<bits;bits+=6;while(bits>=8&&o<len){b[o++]=acc&255;acc>>>=8;bits-=8}}
  return b;
}
const find=(b,s)=>{outer:for(let i=0;i<=b.length-s.length;i++){for(let k=0;k<s.length;k++)if(b[i+k]!==s.charCodeAt(k))continue outer;return i}return -1};

// Hype: tablica 78 floatow po znaczniku 0x2711..0x2713 i liczbie 78. Nr 63 = Transpose (-36..+36), wg GUI wtyczki.
function hype(b){
  const dv=new DataView(b.buffer);
  for(let i=b.length-320;i>=0;i--){
    const m=dv.getUint32(i,true);
    if(m>=0x2711&&m<=0x2713&&dv.getUint32(i+4,true)===78){
      const st=Math.round((dv.getFloat32(i+8+63*4,true)-.5)*72);
      return {st,why:'Hype: Transpose '+st};
    }
  }
  return null;
}
// Odyssey: rekordy po 12 bajtow. ooct = przelacznik Transpose (-2/0/+2 oktawy), 1crs/2crs = Coarse VCO
// (1 oktawa = 0.1531, 0.4209 = bez przesuniecia), pfm2/pfm3 = glosnosc VCO1/VCO2 w filtrze.
function odyssey(b){
  const dv=new DataView(b.buffer);
  const get=t=>{const i=find(b,t);return i<0?null:dv.getFloat32(i+8,true)};
  const oct=get('ooct'),c1=get('1crs'),c2=get('2crs'),l1=get('pfm2'),l2=get('pfm3');
  if(oct==null||c1==null) return null;
  const sw=oct<.25?-24:oct>.75?24:0;
  const vco=c2!=null&&l1!=null&&l2!=null&&l2>l1?2:1;
  const coarse=Math.round(((vco===2?c2:c1)-.4209)/.1531*12);
  return {st:sw+coarse,why:`Odyssey: przełącznik ${sw}, VCO${vco} ${coarse}`};
}
M.pluginShift=function(plug,state){
  if(plug==='Electric') return {st:0,why:'Electric nie ma transpozycji'};
  const f=plug==='Hype'?hype:plug==='Odyssey'?odyssey:null;
  if(!f||!state) return null;
  try{return f(decodeState(state))}catch{return null}
};
// efekty, ktore zmieniaja wysokosc, a ktorych wartosci nie przeliczamy: tylko ostrzegamy
const PITCH_FX=/pitch ?shift|freq(uency)? ?shift|half ?speed|harmoni[sz]|vocal ?tuner|auto ?tune|transpos|granulator/i;
M.pitchEffects=program=>(program?.mixable?.inserts?.effects||[])
  .filter(e=>e.enable!==false&&PITCH_FX.test(e.plugin?.description?.name||'')).map(e=>e.plugin.description.name);

// ---------- tonacja i skala ----------
const SHARP=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const FLAT=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const MAJ_PROFILE=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const MIN_PROFILE=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
// [nazwa, stopnie, kara za egzotycznosc, czy molowa]
const SCALES=[
  ['dur',[0,2,4,5,7,9,11],0,false],['moll naturalny',[0,2,3,5,7,8,10],0,true],
  ['dorycka',[0,2,3,5,7,9,10],.02,true],['miksolidyjska',[0,2,4,5,7,9,10],.02,false],
  ['moll harmoniczny',[0,2,3,5,7,8,11],.025,true],['lidyjska',[0,2,4,6,7,9,11],.03,false],
  ['frygijska',[0,2,3,5,7,8,10].map((x,i)=>i===1?1:x),.03,true],['moll melodyczny',[0,2,3,5,7,9,11],.035,true]];
function corr(a,b){
  const ma=a.reduce((s,x)=>s+x,0)/12,mb=b.reduce((s,x)=>s+x,0)/12;let n=0,da=0,db=0;
  for(let i=0;i<12;i++){n+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2}
  return n/Math.sqrt(da*db||1);
}
function findKey(notes,chords){
  const w=Array(12).fill(0);for(const x of notes) w[x.n%12]+=x.e-x.s;
  const total=w.reduce((s,x)=>s+x,0);if(!total) return null;
  const roots=Array(12).fill(0);let span=0;
  for(const c of chords) if(c.root!=null){roots[c.bass]+=c.e-c.s;span+=c.e-c.s}
  const first=chords.find(c=>c.root!=null),last=[...chords].reverse().find(c=>c.root!=null);
  const all=[];
  for(let t=0;t<12;t++) for(const [name,steps,penalty,minor] of SCALES){
    const rot=w.map((_,i)=>w[(t+i)%12]);
    const inside=steps.reduce((s,i)=>s+rot[i],0)/total;
    const score=corr(rot,minor?MIN_PROFILE:MAJ_PROFILE)*.5+inside*1.5+(roots[t]/(span||1))*.35
      +(first?.bass===t?.08:0)+(last?.bass===t?.05:0)-penalty*3;
    all.push({tonic:t,name,steps,minor,score});
  }
  all.sort((a,b)=>b.score-a.score);
  const k=all[0];
  // bemole czy krzyzyki: wg tonacji durowej o tym samym materiale (tercja mala w gore dla molowych)
  const parent=(k.tonic+(k.minor?3:0))%12,flats=[5,10,3,8,1].includes(parent),names=flats?FLAT:SHARP;
  const pcs=k.steps.map(i=>(k.tonic+i)%12);
  const other=all.find(x=>x.tonic!==k.tonic);
  return {tonic:k.tonic,mode:k.name,minor:k.minor,pcs,flats,label:names[k.tonic]+' '+k.name,
    scale:pcs.map(p=>names[p]),unused:pcs.filter(p=>!w[p]).map(p=>names[p]),
    alt:other&&k.score-other.score<.08?names[other.tonic]+' '+other.name:null};
}

// ---------- akordy ----------
// symbol w zapisie lead sheet: C, Cm, C7, Cmaj7, Cm7♭5, C°7, C7sus4, Cadd9, C13(♯11), C/E
function describe(set){
  const has=i=>set.has(i);
  const third=has(4)?4:has(3)?3:null;
  const sus=third==null?(has(5)?'sus4':has(2)?'sus2':''):'';
  let fifth=has(7)?7:null,q='';
  if(fifth==null&&third===3&&has(6)) fifth=6;
  else if(fifth==null&&third===4&&has(8)&&!has(10)) fifth=8;
  else if(fifth==null&&third===4&&has(6)) fifth=6;
  let sev=has(11)?11:has(10)?10:null;
  if(sev==null&&third===3&&fifth===6&&has(9)) sev=9;
  const nine=has(2)&&sus!=='sus2',eleven=has(5)&&sus!=='sus4',thirteen=has(9)&&sev!==9;
  const paren=[],used=new Set([0,third,fifth,sev].filter(x=>x!=null));
  if(sus) used.add(sus==='sus4'?5:2);
  if(has(1)){paren.push('♭9');used.add(1)}
  if(third===4&&has(3)){paren.push('♯9');used.add(3)}
  if(has(6)&&!used.has(6)){paren.push('♯11');used.add(6)}
  if(has(8)&&!used.has(8)){paren.push('♭13');used.add(8)}
  if(sev!=null&&sev!==9){
    let top='7';
    if(nine){top='9';used.add(2);if(eleven){top='11';used.add(5)}if(thirteen){top='13';used.add(9)}}
    if(eleven&&!used.has(5)){paren.push('11');used.add(5)}
    if(thirteen&&!used.has(9)){paren.push('13');used.add(9)}
    if(third===3&&fifth===6){q=sev===11?'m(maj'+top+')♭5':'m'+top+'♭5'}
    else{
      q=third===3?(sev===11?'m(maj'+top+')':'m'+top):(sev===11?'maj'+top:top);
      if(fifth===6) paren.unshift('♭5');
      if(fifth===8) q=(sev===11?'+maj':'+')+top;
      q+=sus;
    }
  }else if(sev===9){q='°7';if(nine){paren.push('9');used.add(2)}if(eleven){paren.push('11');used.add(5)}}
  else{
    q=third===3?(fifth===6?'°':'m'):fifth===8?'+':'';
    if(third===4&&fifth===6) paren.unshift('♭5');
    q+=sus;
    if(thirteen){q+=nine?'6/9':'6';used.add(9);if(nine)used.add(2)}
    else if(nine){q+='add9';used.add(2)}
    if(eleven){q+=(q.includes('add')?',11':'add11');used.add(5)}
    if(third==null&&!sus&&fifth===7&&!q&&!paren.length) q='5';
  }
  if(paren.length) q+='('+paren.join(',')+')';
  return {q,third,fifth,sev,sus,alterations:paren.length};
}
function nameChord(pres,bass){
  const pcs=Object.keys(pres).map(Number);
  if(!pcs.length) return {root:null,bass:null,pcs,q:'N.C.'};
  if(pcs.length===1) return {root:pcs[0],bass:pcs[0],pcs,q:'',single:true};
  let best=null;
  for(const r of pcs){
    const d=describe(new Set(pcs.map(p=>(p-r+12)%12)));
    const score=(r===bass?3:0)+pres[r]+(d.third!=null?3:d.sus?.5:0)+(d.fifth===7?2:d.fifth!=null?.5:0)
      +(d.sev!=null?.5:0)-d.alterations*1.4-(d.sus?1:0);
    if(!best||score>best.score) best={score,root:r,bass,pcs,q:d.q};
  }
  return best;
}
// ktore dzwieki brzmia w oknie [a,b): udzial czasu kazdej klasy wysokosci (bez liczenia zdwojen podwojnie)
function window_(notes,a,b){
  const iv={},low=[];
  for(const x of notes){
    const s=Math.max(a,x.s),e=Math.min(b,x.e);if(e<=s) continue;
    (iv[x.n%12]??=[]).push([s,e]);low.push({n:x.n,d:e-s});
  }
  const pres={},passing=[];
  for(const [pc,list] of Object.entries(iv)){
    list.sort((p,q)=>p[0]-q[0]);let cov=0,end=a;
    for(const [s,e] of list){if(e>end){cov+=e-Math.max(s,end);end=e}}
    const f=cov/(b-a);
    if(f>=.18) pres[pc]=f;else passing.push(+pc);
  }
  if(!Object.keys(pres).length) for(const p of passing.splice(0)) pres[p]=.1;
  // bas: najnizszy dzwiek, ktory trwa co najmniej cwiartke okna (inaczej po prostu najnizszy z brzmiacych)
  const sounding=low.filter(x=>x.n%12 in pres);
  const long=sounding.filter(x=>x.d>=(b-a)*.25);
  const pick=(long.length?long:sounding).reduce((m,x)=>!m||x.n<m.n?x:m,null);
  return {pres,passing,bass:pick?pick.n%12:null};
}
const chordOf=(notes,a,b)=>{const w=window_(notes,a,b);return {...nameChord(w.pres,w.bass),passing:w.passing,s:a,e:b}};
const same=(a,b)=>a.root===b.root&&a.bass===b.bass&&a.q===b.q;

M.analyze=function(notes,len,bar){
  notes=notes.filter(x=>x.v>0);
  const raw=[];
  for(let a=0;a<len;a+=bar){
    const b=Math.min(len,a+bar),whole=chordOf(notes,a,b);
    if(b-a<bar){raw.push(whole);continue}
    const h1=chordOf(notes,a,a+bar/2),h2=chordOf(notes,a+bar/2,b);
    // zmiana w srodku taktu tylko wtedy, gdy zmienia sie podstawa lub bas i zadna polowka nie zawiera sie w drugiej
    const sub=(p,q)=>p.pcs.every(x=>q.pcs.includes(x));
    const split=h1.root!=null&&h2.root!=null&&!same(h1,h2)&&(h1.bass!==h2.bass||h1.root!==h2.root)&&!sub(h1,h2)&&!sub(h2,h1);
    if(split) raw.push(h1,h2);else raw.push(whole);
  }
  const chords=[];
  for(const c of raw){
    const p=chords[chords.length-1];
    if(p&&same(p,c)){p.e=c.e;p.passing=[...new Set([...p.passing,...c.passing])]}else chords.push({...c});
  }
  const key=findKey(notes,chords),names=key?.flats?FLAT:SHARP;
  for(const c of chords){
    c.name=c.root==null?'N.C.':c.single?'('+names[c.root]+')':names[c.root]+c.q+(c.bass!==c.root?'/'+names[c.bass]:'');
    c.notes=c.pcs.map(p=>names[p]);c.passingNames=c.passing.map(p=>names[p]);
    c.outside=key?c.pcs.filter(p=>!key.pcs.includes(p)).map(p=>names[p]):[];
  }
  const outside=key?notes.filter(x=>!key.pcs.includes(x.n%12)).map(x=>({bar:Math.floor(x.s/bar)+1,name:names[x.n%12],track:x.t})):[];
  return {key,chords,outside,names};
};

// ---------- gzip tak jak MPC ----------
// MPC czyta naglowek tekstowy jako osobny kawalek strumienia: po naglowku i po JSON musi byc sync flush,
// inaczej czasem odmawia otwarcia pliku. CompressionStream tego nie umie, stad wlasny deflate (LZ77 + stale kody).
const LBASE=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEXT=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DBASE=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DEXT=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
M.gzipMPC=function(text){
  const data=new TextEncoder().encode(text),split=new TextEncoder().encode(text.slice(0,text.indexOf('{'))).length;
  let out=new Uint8Array(1<<16),len=0,acc=0,n=0;
  const byte=b=>{if(len===out.length){const o=new Uint8Array(len*2);o.set(out);out=o}out[len++]=b};
  const bits=(v,c)=>{acc|=v<<n;n+=c;while(n>=8){byte(acc&255);acc>>>=8;n-=8}};
  const huff=(code,c)=>{let r=0;for(let i=0;i<c;i++)r|=((code>>i)&1)<<(c-1-i);bits(r,c)};
  const sym=s=>s<144?huff(48+s,8):s<256?huff(400+s-144,9):s<280?huff(s-256,7):huff(192+s-280,8);
  for(const b of [31,139,8,0,0,0,0,0,0,10]) byte(b);
  const head=new Int32Array(1<<15).fill(-1),prev=new Int32Array(32768);
  const hash=i=>((data[i]<<10)^(data[i+1]<<5)^data[i+2])&32767;
  const insert=i=>{if(i+2<data.length){const h=hash(i);prev[i&32767]=head[h];head[h]=i}};
  const block=(from,to)=>{
    bits(0,1);bits(1,2);
    for(let i=from;i<to;){
      let best=0,dist=0;const max=Math.min(258,to-i);
      if(max>=3) for(let j=head[hash(i)],tries=64;j>=0&&i-j<=32768&&tries--;j=prev[j&32767]){
        let l=0;while(l<max&&data[j+l]===data[i+l]) l++;
        if(l>best){best=l;dist=i-j;if(l===max) break}
      }
      if(best>=3){
        let c=28;while(LBASE[c]>best) c--;sym(257+c);bits(best-LBASE[c],LEXT[c]);
        let d=29;while(DBASE[d]>dist) d--;huff(d,5);bits(dist-DBASE[d],DEXT[d]);
        while(best--) insert(i++);
      }else{sym(data[i]);insert(i++)}
    }
    sym(256);
    bits(0,3);if(n) bits(0,8-n);for(const b of [0,0,255,255]) byte(b);       // sync flush
  };
  block(0,split);block(split,data.length);
  byte(3);byte(0);
  let crc=-1;const table=new Int32Array(256).map((_,i)=>{for(let k=0;k<8;k++) i=i&1?0xedb88320^(i>>>1):i>>>1;return i});
  for(let i=0;i<data.length;i++) crc=table[(crc^data[i])&255]^(crc>>>8);
  for(const v of [(crc^-1)>>>0,data.length>>>0]) for(let k=0;k<32;k+=8) byte(v>>>k&255);
  return out.slice(0,len);
};

// ---------- kolory ----------
// pozycje wartosci w tekscie JSON (sciezka np. data.tracks.3.colour); plik zmieniamy tylko w tych miejscach
M.scan=function(text,want){
  const spans=[],stack=[];let i=text.indexOf('{');
  const path=()=>stack.map(f=>f.arr?f.i:f.key).join('.');
  while(i<text.length){
    const c=text[i];
    if(c==='"'){
      let j=i+1;while(text[j]!=='"') j+=text[j]==='\\'?2:1;
      let k=j+1;while(' \t\r\n'.includes(text[k])) k++;
      const top=stack[stack.length-1];
      if(top&&!top.arr&&text[k]===':'){top.key=text.slice(i+1,j);i=k+1;continue}
      i=j+1;continue;
    }
    if(c==='t'||c==='f'){const len=c==='t'?4:5,p=path();if(want.test(p)) spans.push({path:p,start:i,end:i+len});i+=len;continue}
    if(c==='{'||c==='['){const p=path();stack.push({arr:c==='[',i:0,key:null,hit:want.test(p)?{path:p,start:i}:null})}
    else if(c==='}'||c===']'){const f=stack.pop();if(f.hit){f.hit.end=i+1;spans.push(f.hit)}if(!stack.length) break}
    else if(c===','){const top=stack[stack.length-1];if(top?.arr) top.i++}
    else if(c==='-'||c>='0'&&c<='9'){
      let j=i+1;while(/[0-9.eE+-]/.test(text[j])) j++;
      const p=path();if(want.test(p)) spans.push({path:p,start:i,end:j});
      i=j;continue;
    }
    i++;
  }
  return spans.sort((x,y)=>x.start-y.start);
};
const splice=(text,edits)=>{let out=text;for(const e of edits.slice().sort((x,y)=>y.start-x.start)) out=out.slice(0,e.start)+e.next+out.slice(e.end);return out};
M.colourSpans=text=>M.scan(text,/^data\.tracks\.\d+\.colour$/).map(s=>({...s,track:+s.path.split('.')[2],value:+text.slice(s.start,s.end)}));

// mutes: {indeks tracka w data.tracks: true/false}; jak M w MPC ustawia mute tracka i programu
M.writeMutes=function(text,mutes){
  const edits=M.scan(text,/^data\.tracks\.\d+(\.program\.mixable)?\.mute$/).filter(s=>s.path.split('.')[2] in mutes)
    .map(s=>({...s,next:String(!!mutes[s.path.split('.')[2]])}));
  return splice(text,edits);
};

// ---------- zapis nut ----------
// data: obiekt po edycjach. Niezmienione zdarzenia zachowuja oryginalny tekst, w zmienionych podmieniamy tylko liczby.
const clean=e=>JSON.stringify(e,(k,v)=>k==='_src'?undefined:v);
const float=v=>Number.isInteger(v)?v+'.0':String(v);
// nowy punkt automatyki (pitch bend); wartosc zawsze z kropka, bo MPC inaczej czyta 0
const automation=e=>`{"version": 2, "time": ${e.time}, "type": ${e.type}, "channel": 0, "selected": false, "muted": false, "invented": ${!!e.invented}, "automation": {"note": ${e.automation.note}, "value": ${float(e.automation.value)}, "parameter": ${e.automation.parameter}}}`;
function patchNote(slice,e){
  return slice.replace(/("muted":\s*)(true|false)/,(_,p)=>p+!!e.muted).replace(/("time":\s*)\d+/,(_,p)=>p+e.time).replace(/("note":\s*)\d+/,(_,p)=>p+e.note.note)
    .replace(/("length":\s*)\d+/,(_,p)=>p+e.note.length).replace(/("velocity":\s*)[\d.eE+-]+/,(_,p)=>p+float(e.note.velocity));
}
// nowa nuta: wzor z istniejacej, bez jej mikrotonow, ratchetu i prawdopodobienstwa
const blank=slice=>slice.replace(/("modifierActiveState\d+":\s*)true/g,'$1false').replace(/("probability":\s*)\d+/,'$1100')
  .replace(/("ratchet":\s*)\d+/,'$11').replace(/("muted":\s*)true/,'$1false').replace(/("selected":\s*)true/,'$1false');
const clipsOf=data=>data.sequences.flatMap((s,i)=>s.value.trackClipMaps.flatMap((map,j)=>map.map((c,k)=>
  ({path:`data.sequences.${i}.value.trackClipMaps.${j}.${k}.value.eventList.events`,events:c.value.eventList?.events}))));
M.tagEvents=data=>{for(const c of clipsOf(data)) c.events?.forEach((e,i)=>e._src=i)};
M.writeNotes=function(text,data){
  const before=clipsOf(JSON.parse(text.slice(text.indexOf('{'))).data),after=clipsOf(data);
  const changed=after.filter((c,i)=>c.events&&JSON.stringify(c.events.map(clean))!==JSON.stringify(before[i].events.map(clean)));
  if(!changed.length) return text;
  const spans=M.scan(text,/\.eventList\.events(\.\d+)?$/),byPath=new Map(spans.map(s=>[s.path,s]));
  const slice=s=>text.slice(s.start,s.end);
  const sample=spans.map(s=>/\.\d+$/.test(s.path)?slice(s):'').find(t=>/"type":\s*3\b/.test(t));
  const edits=changed.map(c=>{
    const orig=before[after.indexOf(c)].events,own=i=>slice(byPath.get(c.path+'.'+i));
    const template=orig.findIndex(e=>e.type===3);
    const items=c.events.slice().sort((x,y)=>x.time-y.time||(x.note?1:0)-(y.note?1:0)).map(e=>{
      const i=e._src;
      if(i==null&&e.automation) return automation(e);
      if(i!=null) return clean(orig[i])===clean(e)?own(i):patchNote(own(i),e);
      const base=template>=0?own(template):sample;
      if(!base) throw new Error('brak wzoru nuty w projekcie');
      return patchNote(blank(base),e);
    });
    return {...byPath.get(c.path),next:items.length?'[\n'+items.join(',\n')+'\n]':'[]'};
  });
  return splice(text,edits);
};
const rgb=c=>[c>>16&255,c>>8&255,c&255];
const dist=(a,b)=>{const [r,g,u]=rgb(a),[x,y,z]=rgb(b),m=(r+x)/2;return (2+m/256)*(r-x)**2+4*(g-y)**2+(2+(255-m)/256)*(u-z)**2};
function hsv(h,s,v){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))};return f(5)<<16|f(3)<<8|f(1)}
const PALETTE=[];for(const [s,v] of [[1,1],[.55,1],[1,.65],[.3,1]]) for(let h=0;h<360;h+=15) PALETTE.push(hsv(h,s,v));
// wybrane tracki (po nazwach) dostaja rozne kolory: pierwszy z danym kolorem go zachowuje, kolejne dostaja najdalszy wolny
M.uniqueColours=function(text,names){
  const tracks=JSON.parse(text.slice(text.indexOf('{'))).data.tracks,want=new Set(names);
  const spans=M.colourSpans(text).filter(s=>want.has(tracks[s.track].name));
  const used=spans.map(s=>s.value&0xffffff),seen=new Set(),edits=[];
  for(const s of spans){
    const c=s.value&0xffffff;
    if(!seen.has(c)){seen.add(c);continue}
    let best=null,bd=-1;
    for(const p of PALETTE){const d=Math.min(...used.map(u=>dist(p,u)));if(d>bd){bd=d;best=p}}
    used.push(best);seen.add(best);
    edits.push({...s,next:best+(s.value-c)});
  }
  return {text:splice(text,edits),changed:edits.length};
};
})(typeof module!=='undefined'?module.exports:(window.Music={}));
