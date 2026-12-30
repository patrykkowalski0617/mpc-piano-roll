// Pomocnik skilla mpc-kolory: opis trackow i kopia projektu z nowymi kolorami. Oryginalu nie zmienia.
//   node kolory.js opis <projekt.xpj>
//   node kolory.js proponuj <projekt.xpj> <mapa.json {"track": "#rrggbb"}>   (pokazuje kolory w MPC Piano Roll)
//   node kolory.js zastosuj <projekt.xpj> <mapa.json>                      (od razu nowa kopia projektu)
'use strict';
const fs=require('fs'),path=require('path'),zlib=require('zlib');
// music.js: obok skryptu (po instalacji) albo w app/ (w repozytorium)
const Music=require(fs.existsSync(path.join(__dirname,'music.js'))?'./music.js':'../../app/music.js');

const [cmd,project,mapFile]=process.argv.slice(2);
const text=zlib.gunzipSync(fs.readFileSync(project)).toString();
const data=JSON.parse(text.slice(text.indexOf('{'))).data;
const hex=c=>'#'+(c&0xffffff).toString(16).padStart(6,'0');

function describe(){
  const sends=new Map((data.midiSendDestinations?.destinations||[]).map(x=>[x.key,x.value]));
  const kinds={0:'drum',1:'keygroup',3:'plugin',4:'midi',5:'cv',6:'audio'};
  let number=0;const out=[];
  for(const t of data.tracks){
    const p=t.program||{};if(p.type>=7) continue;
    number++;
    const notes=[];
    for(const s of data.sequences) for(const map of s.value.trackClipMaps) for(const c of map)
      if(c.key===t.name) for(const e of c.value.eventList?.events||[]) if(e.type===3) notes.push(e);
    const starts=new Map();for(const e of notes) starts.set(e.time,(starts.get(e.time)||0)+1);
    const pitches=notes.map(e=>e.note.note).sort((a,b)=>a-b),used=new Set(pitches);
    const map=p.padNoteMap?.noteForPad||{};
    const samples=p.type<2?(p.drum?.instruments||[]).flatMap((x,i)=>p.type===1||used.has(map['value'+i])
      ?(x.layersv||x.layers||[]).map(l=>l.sampleName).filter(Boolean):[]):[];
    out.push({numer:number,nazwa:t.name,typ:kinds[p.type]||'midi',wysylaDo:sends.get(t.name),
      instrument:p.type===3?[p.plugin?.plugin?.description?.name,p.plugin?.presetName||p.plugin?.plugin?.presetName].filter(Boolean).join(' · '):p.name,
      sample:[...new Set(samples)].slice(0,6),nut:notes.length,
      naraz:starts.size?+(notes.length/starts.size).toFixed(1):0,
      wysokosc:pitches.length?{min:pitches[0],mediana:pitches[pitches.length>>1],max:pitches.at(-1)}:null,
      dlugoscCwierc:notes.length?+(notes.reduce((a,e)=>a+e.note.length,0)/notes.length/960).toFixed(2):0,
      kolor:hex(t.colour)});
  }
  console.log(JSON.stringify(out,null,1));
}

// nastepna poprawka: ta sama regula co Get-VersionName w app/server.ps1
function nextPatch(){
  const folder=path.dirname(project),base=path.basename(project,'.xpj').replace(/( (kolory|edycja)( \d+)?)+$/,'');
  const m=base.match(/^(.*(?<![A-Za-z])v-?)(\d+)(?:[.-](\d+))?(?:[.-](\d+))?(.*)$/i);
  let prefix=base+' v-',suffix='',a=1,b=0,c=0;
  if(m){prefix=m[1];suffix=m[5];[a,b,c]=m[4]!=null?[+m[2],+m[3],+m[4]]:[1,+m[2],+(m[3]||0)]}
  let name;
  do name=`${prefix}${a}-${b}-${++c}${suffix}`;
  while(fs.existsSync(path.join(folder,name+'.xpj'))||fs.existsSync(path.join(folder,name+'_[ProjectData]')));
  return name;
}

function readMap(){
  const map=JSON.parse(fs.readFileSync(mapFile,'utf8'));
  const unknown=Object.keys(map).filter(n=>!data.tracks.some(t=>t.name===n));
  if(unknown.length) throw new Error('nie ma takich trackow: '+unknown.join(', '));
  for(const c of Object.values(map)) if(!/^#[0-9a-f]{6}$/i.test(c)) throw new Error('zly kolor: '+c);
  return map;
}

function propose(){
  const map=readMap();for(const k in map) map[k]=map[k].toLowerCase();
  // nie w AppData: aplikacja Claude ze Store moze takie zapisy przekierowac
  const dir=path.join(require('os').homedir(),'.claude','skills','mpc-kolory');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'propozycja.json'),JSON.stringify({project:path.resolve(project),time:Date.now(),map}));
  console.log('Kolory pokazane w MPC Piano Roll ('+Object.keys(map).length+' trackow).');
}

function apply(){
  const map=readMap();
  let out=text,changed=0;
  for(const s of Music.colourSpans(text).sort((a,b)=>b.start-a.start)){
    const want=map[data.tracks[s.track].name];if(!want) continue;
    const next=s.value-(s.value&0xffffff)+parseInt(want.slice(1),16);
    if(next!==s.value){out=out.slice(0,s.start)+next+out.slice(s.end);changed++}
  }
  if(!changed){console.log('Kolory juz sa takie, nic nie zapisuje.');return}
  const name=nextPatch(),folder=path.dirname(project),source=project.replace(/\.xpj$/i,'_[ProjectData]');
  if(fs.existsSync(source)) fs.cpSync(source,path.join(folder,name+'_[ProjectData]'),{recursive:true,errorOnExist:true,force:false});
  fs.writeFileSync(path.join(folder,name+'.xpj'),Music.gzipMPC(out),{flag:'wx'});
  console.log('Zapisano '+path.join(folder,name+'.xpj')+' (zmienione kolory: '+changed+')');
}

if(cmd==='opis') describe();
else if(cmd==='proponuj'&&mapFile) propose();
else if(cmd==='zastosuj'&&mapFile) apply();
else{console.error('uzycie: node kolory.js opis <xpj> | proponuj <xpj> <mapa.json> | zastosuj <xpj> <mapa.json>');process.exit(1)}
