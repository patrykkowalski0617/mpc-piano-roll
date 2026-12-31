// Dane dla skilli: to, co aplikacja juz policzyla (brzmiace wysokosci, akordy, zaznaczenie), jako tekst.
// Korzysta ze zmiennych index.html i editor.js (model, seq, harm, picked, armed, loop).
'use strict';
function skillContext(projectName){
  const s=seq(),at=t=>`${Math.floor(t/BAR)+1}.${Math.floor(t%BAR/960)+1}.${Math.round(t%960)}`;
  const signed=n=>(n>0?'+':'')+n,out=[];
  const span=notes=>{const p=notes.map(n=>n.n).sort((a,b)=>a-b);return `${noteName(p[0])}–${noteName(p.at(-1))}, środek ${noteName(p[p.length>>1])}`};
  // pad i sample nuty perkusyjnej
  const pad=(t,w)=>{
    const p=t.prog,map=p.padNoteMap?.noteForPad||{},k=Object.keys(map).find(k=>map[k]===w),i=k?+k.slice(5):w-36,x=p.drum?.instruments?.[i];
    const names=(x?.layersv||x?.layers||[]).map(l=>l.sampleName).filter(Boolean);
    return p.type===0&&i>=0?`pad ${'ABCDEFGH'[i>>4]}${String(i%16+1).padStart(2,'0')}${names.length?' '+[...new Set(names)].join(', '):''}`:'';
  };

  out.push(`# Dane z MPC Piano Roll: ${projectName}`,'',
    'Wysokości są BRZMIĄCE (jak słychać): doliczone transpozycje sekwencji, tracka, programu, keygroupu, wtyczki i ręczne poprawki z aplikacji. Nazwy jak w MPC: MIDI 60 = C3.',
    'Liczone z ustawień w pliku i ręcznych poprawek, to nie jest pomiar audio: nie obejmuje wysokości nagrania w samplu, oktaw i alikwotów wbudowanych w preset ani efektów zmieniających wysokość.',
    'Wysokość zapisana w pliku = brzmiąca minus "przesunięcie" tracka. Przesunięcie z "?" jest niepewne (nieznana wtyczka, efekt lub sampel).',
    'Pozycja: takt.ćwierćnuta.pulsy (960 pulsów = ćwierćnuta). Długość w pulsach.',
    'Czego tu nie ma, czytaj z pliku projektu.'+(changed()?' UWAGA: w aplikacji są niezapisane zmiany, plik na dysku ich nie ma.':''),'');
  out.push('## Sekwencje',...model.seqs.map(q=>`- ${q.name}${q===s?' (ta, którą widać w aplikacji)':''}: ${Math.round(q.len/BAR*100)/100} taktów, ${Math.round(q.bpm*10)/10} BPM, nut ${q.notes.length}`),'');
  for(const q of model.seqs){
    if(q===s) continue;
    const lines=model.tracks.filter(t=>!t.rhythm).map(t=>[t,q.notes.filter(n=>n.t===t.name&&!n.mute)]).filter(x=>x[1].length)
      .map(([t,notes])=>`- ${t.name}: brzmi ${span(notes.map(n=>({n:n.w+n.base+fixOf(t)})))}`);
    if(lines.length) out.push(`## Rejestry w sekwencji ${q.name}`,...lines,'');
  }
  if(harm) out.push('## Tonacja i akordy (liczone z nut tej sekwencji)',harm.key?`Tonacja: ${harm.key.label}; skala: ${harm.key.scale.join(' ')}`:'Tonacja nieustalona',
    ...harm.chords.map(c=>`- ${at(c.s)} – ${at(c.e)}: ${c.name}${c.notes.length?' ('+c.notes.join(' ')+')':''}`),'');

  out.push('## Tracki (numer jak w MPC)');
  for(const t of model.tracks){
    const notes=s.notes.filter(n=>n.t===t.name),live=notes.filter(n=>!n.mute);
    const shift=notes.length?notes[0].n-notes[0].w:t.base+fixOf(t);
    out.push(`- ${t.num}. ${t.name} [${t.type}${t.kind!==t.type?' '+t.kind:''}${t.preset?' · '+t.preset:''}${t.sound!==t.name?', gra przez: '+t.sound:''}]`
      +`, ${t.rhythm?'rytmiczny':'melodyczny'}${isMuted(t)?', WYCISZONY':''}, kolor ${t.colour}, nut ${live.length}${notes.length-live.length?` (+${notes.length-live.length} wyciszonych)`:''}`
      +(t.rhythm?'':`, przesunięcie ${signed(shift)}${unsure(t)?'?':''}, zakres bendu ±${rangeOf(t)[0]}${live.length?', brzmi '+span(live):''}`)
      +(t.fx.length?`, efekty zmieniające wysokość: ${t.fx.join(', ')}`:''));
  }
  out.push('');

  const drums=model.tracks.filter(t=>t.rhythm&&s.notes.some(n=>n.t===t.name));
  if(drums.length){
    out.push('## Perkusja: użyte nuty w pliku → pady i sample');
    for(const t of drums){
      const count=new Map();for(const n of s.notes) if(n.t===t.name&&!n.mute) count.set(n.w,(count.get(n.w)||0)+1);
      out.push(`- ${t.name}: `+[...count].sort((a,b)=>a[0]-b[0]).map(([w,c])=>[`nuta ${w}`,pad(t,w),`×${c}`].filter(Boolean).join(' ')).join('; '));
    }
    out.push('');
  }

  out.push('## Stan w aplikacji',`Edytowany track: ${armed||'brak'}.`,`Pętla: ${loop.on?at(loop.a)+' – '+at(loop.b):'wyłączona'}.`);
  const events=new Set(picked);if(selected) events.add(selected);
  const marked=[...new Map(s.notes.filter(n=>events.has(n.ev)).map(n=>[n.ev,n])).values()];
  out.push(marked.length?'Zaznaczone nuty (użytkownik wskazuje je jako "te nuty"):':'Nic nie zaznaczono.',
    ...marked.sort((a,b)=>a.s-b.s).map(n=>`- ${n.t}: ${at(n.s)} ${noteName(n.n)} (w pliku ${noteName(n.w)}, nuta ${n.w}, czas w klipie ${n.ev.time}), długość ${n.e-n.s}, velocity ${Math.round(n.v*127)}`),'');

  out.push('## Nuty melodyczne tej sekwencji (brzmiące; bez wyciszonych nut i tracków)');
  for(const t of model.tracks){
    if(t.rhythm||isMuted(t)) continue;
    const bars=new Map();
    for(const n of s.notes.filter(n=>n.t===t.name&&!n.mute).sort((a,b)=>a.s-b.s||a.n-b.n)){
      const bar=Math.floor(n.s/BAR)+1;if(!bars.has(bar)) bars.set(bar,[]);
      bars.get(bar).push(`${Math.floor(n.s%BAR/960)+1}.${Math.round(n.s%960)} ${noteName(n.n)}/${n.e-n.s}`);
    }
    if(bars.size) out.push('',`### ${t.name}`,...[...bars].map(([bar,list])=>`t${bar}: ${list.join(', ')}`));
  }
  return out.join('\n')+'\n';
}
