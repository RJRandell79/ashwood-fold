// Ported from the v5 prototype by tools/port-v5.mjs.
import { placeLines, showPlace } from './placecard.js';
import { eraName } from '../sim/effects.js';
import { AGES } from '../data/ages.js';
import { interludeFor } from '../data/interludes.js';
import { IDEA } from '../data/ideas.js';
import { SEASONS, TPD, YEAR_DAYS } from '../data/world.js';
import { armsOf, blazon, familyCards, familyPlural } from '../sim/heraldry.js';
import { op } from '../sim/social.js';
import { LIVE, N, S, numberWord, seasonName, seasonOf, yearOf } from '../sim/state.js';
import { armsSVG, portraitSVG } from './portraits.js';
import { G, cv3, draw3d, flyTo } from './three.js';
import { $, cap, familyLine, showBtn, traitWords } from './ui.js';
import { V } from './vstate.js';

/** The calendar year of game year y. */
export const yearName=y=>(S.years[y]&&S.years[y].cal)??(S.yearBase??1750)+y-1;
export function yearTitle(y,ents){
  const built=ents.find(e=>e.built);if(built)return `The Year of the ${IDEA[built.tech].name.replace(/\b\w/g,c=>c.toUpperCase())}`;
  const ban=ents.find(e=>e.c==='court'&&/banished/.test(e.h));if(ban)return `The Year ${S.agents[ban.ids[0]].first} Was Banished`;
  const el=ents.find(e=>e.election);if(el&&el.ids.length>1&&ents.filter(e=>e.c==='death').length===0)return `The Year ${S.agents[el.ids[0]].first} Was Elected`;
  const deaths=ents.filter(e=>e.c==='death');
  if(deaths.length){const d=S.agents[deaths[0].ids[0]];return deaths.length>2?'The Year of Many Funerals':`The Year ${d.name} Was Buried`;}
  const wed=ents.find(e=>e.c==='wedding');if(wed){const [x,y2]=wed.ids.map(i=>S.agents[i]);return `The Year ${x.first} Married ${y2.first}`;}
  const births=ents.filter(e=>e.c==='birth');if(births.length)return births.length>1?`The Year of ${births.length} Christenings`:`The Year ${S.agents[births[0].ids[0]].first} Was Born`;
  const sab=ents.find(e=>e.sabotage);if(sab)return 'The Year of the Machine Breakers';
  const thin=ents.find(e=>e.harvest==='thin');if(thin)return 'The Hungry Year';
  if(ents.some(e=>e.feud))return 'The Year of Bad Blood';
  if(ents.some(e=>e.idea))return 'The Year of New Ideas';
  return 'A Quiet Year';
}
export function yearIntro(y){
  const r=S.years[y]||{startPop:0,births:0,deaths:0,weddings:0},cur=y===yearOf();
  const endPop=cur?LIVE.length:r.startPop+r.births-r.deaths;
  const bits=[];
  bits.push(`${cur?'This year began':`${yearName(y)} began`} with ${numberWord(r.startPop)} souls in Ashwood Fold${cur?` and there are ${numberWord(LIVE.length)} now`:` and ended with ${numberWord(Math.max(0,endPop))}`}.`);
  const ev=[];if(r.births)ev.push(`${numberWord(r.births)} ${r.births>1?'births':'birth'}`);if(r.deaths)ev.push(`${numberWord(r.deaths)} ${r.deaths>1?'deaths':'death'}`);if(r.weddings)ev.push(`${numberWord(r.weddings)} ${r.weddings>1?'weddings':'wedding'}`);
  bits.push(ev.length?`There ${r.births+r.deaths+r.weddings>1?'were':'was'} ${ev.join(', ').replace(/, ([^,]*)$/,' and $1')}.`:'Nobody was born, married or buried.');
  if(r.harvest)bits.push(`The harvest was ${r.harvest}.`);
  return bits.join(' ');
}
/** One entry as the book prints it: anchored so other entries can point to it, with a link back to what
 *  led to it when that was in an earlier year (src/sim/log.js numbers entries and records their causes). */
let byN=new Map();
export function entryHTML(e,links=true){
  const y=yearOf(e.t),cause=!links?null:(e.because||[]).map(n=>byN.get(n)).filter(c=>c&&yearOf(c.t)<y).sort((a,b)=>b.t-a.t)[0];
  const link=cause?` <a class="cause" href="#" data-n="${cause.n}" title="${esc(plain(cause.h))}">see ${yearName(yearOf(cause.t))}</a>`:'';
  return `<span class="ent"${e.n?` id="a${e.n}"`:''}>${e.h}${e.place?showBtn(e.place):''}${link}</span>`;
}
const plain=h=>h.replace(/<[^>]+>/g,'');
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function paragraphs(ents){const out=[];let cur=[];for(const e of ents){cur.push(entryHTML(e));if(cur.length>=4){out.push(cur.join(' '));cur=[];}}if(cur.length)out.push(cur.join(' '));return out.map(p=>`<p>${p}</p>`).join('');}

/** How much an entry matters to the year's story: the year's main story is told first. */
function weight(e){
  if(e.c==='interlude'||e.c==='prologue')return 0;
  if(e.c==='era')return 100;
  if(e.condition&&/churchyard|took |died of it/.test(e.h))return 95;
  if(e.abandoned)return 88;
  if(e.condition&&e.k==='bad')return 82;
  if(e.ruledOut)return 78;
  if(e.built)return 72;
  if(e.c==='court'&&/banished/.test(e.h))return 60;
  if(e.fizzle&&e.why==='opposed')return 55;
  if(e.c==='crossroads')return 50;
  if(e.election)return /goes back to/.test(e.h)?41:0;   // only when the office changes hands
  if(e.fizzle)return 42;
  return 0;
}
export function leadOf(ents){let best=null,bw=40;for(const e of ents){const w=weight(e);if(w>bw){bw=w;best=e;}}return best;}

/** Threads: the story of each contested idea from first thought to its end, and the families that stood
 *  against new things, generation after generation. */
function threads(){
  const groups=new Map();
  for(const e of S.annals){
    if(!e.tech||!(e.idea||e.fizzle||e.built||e.abandoned||e.ruledOut||e.c==='crossroads'||/cannot yet find/.test(e.h)))continue;
    const age=(S.years[yearOf(e.t)]||{}).age||S.age,k=age+':'+e.tech;
    (groups.get(k)||groups.set(k,[]).get(k)).push(e);
  }
  const ideaThreads=[...groups.entries()].filter(([,es])=>es.some(e=>e.fizzle||e.ruledOut)).map(([k,es])=>{
    const d=IDEA[k.split(':')[1]],end=es.find(e=>e.built)?`built in ${yearName(yearOf(es.find(e=>e.built).t))}`:es.find(e=>e.ruledOut)?'never possible here':es.find(e=>e.abandoned)?`given up in ${yearName(yearOf(es.find(e=>e.abandoned).t))}`:'not yet decided';
    return `<div class="thread"><h3>The ${d?d.name.toLowerCase():k}<span>${end}</span></h3><ol>${es.map(e=>`<li><span class="ty">${yearName(yearOf(e.t))}</span> ${entryHTML(e,false)}</li>`).join('')}</ol></div>`;});
  const famThreads=Object.values(S.dynasties||{}).filter(r=>r.deeds.filter(d=>d.kind==='opposed').length>=2).map(r=>
    `<div class="thread"><h3>The ${familyPlural(r.name)}<span>against new things</span></h3><ol>${r.deeds.filter(d=>d.kind==='opposed').map(d=>{const e=d.n&&byN.get(d.n);return `<li><span class="ty">${d.year}</span> ${e?entryHTML(e,false):d.text+'.'}</li>`;}).join('')}</ol></div>`);
  if(!ideaThreads.length&&!famThreads.length)return '';
  return `<section class="chapter threads" id="ap-threads"><span class="num">Appendix</span><h2>Threads of the Story</h2><p class="intro">The ideas the village fought over, and the families that stood in their way.</p>${famThreads.join('')}${ideaThreads.join('')}</section>`;
}
/** The gazetteer: every public building and workplace standing now, with its record and where the annals
 *  speak of it; the homes and fields in a line each; and the places of earlier ages that are gone. */
function gazetteer(){
  const year=e=>yearName(yearOf(e.t));
  const ref=e=>`<a class="cause" href="#" data-n="${e.n}" title="${esc(plain(e.h))}">${year(e)}</a>`;
  const places=Object.values(S.places).filter(p=>p.def!=='ruin'&&!p.home&&p.kind!=='field').sort((a,b)=>(a.record&&a.record.year||0)-(b.record&&b.record.year||0)||a.name.localeCompare(b.name));
  const entry=p=>{
    const r=p.record||{},since=r.keptFrom||r.year||-1e9;
    // the annals that name it, from when it was built (an id can be reused by a later age's building)
    const ents=S.annals.filter(e=>e.n&&e.place===p.id&&year(e)>=since);
    const said=ents.length?` The annals name it ${ents.length===1?'once':numberWord(ents.length)+' times'}: first in ${ref(ents[0])}${ents.length>1?`, last in ${ref(ents[ents.length-1])}`:''}.`:'';
    return `<div class="gaz"><h3>${cap(p.name)}${showBtn(p.id)}</h3><p>${placeLines(p).join(' ')}${said}</p></div>`;
  };
  const homes=Object.values(S.places).filter(p=>p.home&&p.def!=='ruin'),fields=Object.values(S.places).filter(p=>p.kind==='field'),ruins=Object.values(S.places).filter(p=>p.def==='ruin');
  const oldest=homes.map(p=>p.record&&(p.record.keptFrom||p.record.year)).filter(Boolean).sort((a,b)=>a-b)[0];
  const rest=[];
  if(homes.length)rest.push(`${cap(numberWord(homes.length))} houses and cottages${oldest?`, the oldest standing since ${oldest}`:''}.`);
  if(fields.length)rest.push(`${cap(numberWord(fields.length))} fields: ${fields.map(p=>p.name.replace(/^the /,'')).join(', ')}.`);
  if(ruins.length)rest.push(`${cap(numberWord(ruins.length))} ruins: ${ruins.map(p=>p.wasName||'an older building').join(', ')}.`);
  const lostHTML=((S.history&&S.history.ages)||[]).map(h=>{
    const gone=[...(h.places.gone||[]),...(h.places.ruined||[])].filter(f=>!f.home&&f.kind!=='field');
    return gone.length?`<h3>Gone by ${h.endYear}</h3><p>From ${((AGES[h.id]&&AGES[h.id].name)||'the old village').replace(/^The /,'the ')}: ${gone.map(f=>`${f.name}${f.year?`, built ${f.year}`:''}`).join('; ')}.</p>`:'';}).join('');
  if(!places.length)return '';
  return `<section class="chapter gazetteer" id="ap-places"><span class="num">Appendix</span><h2>A Gazetteer of Ashwood Fold</h2><p class="intro">The places of the village as they stand, and where the annals speak of them.</p>${places.map(entry).join('')}${rest.length?`<p>${rest.join(' ')}</p>`:''}${lostHTML}</section>`;
}
export function castEntry(a){
  const life=a.born!=null?`born ${seasonName(a.born)}`:a.arrivedAt!=null?`came to the village ${seasonName(a.arrivedAt)}`:`aged ${Math.floor(a.dead?a.dead.age-(a.dead.t-36)/TPD/YEAR_DAYS:a.age-(S.tick-36)/TPD/YEAR_DAYS)} when this chronicle begins`;
  const end=a.dead?(a.dead.longAgo?`; lived in the days of ${a.dead.ageName.replace(/^The /,'the ')}`:a.dead.exiled?`; ${a.dead.cause}, ${seasonName(a.dead.t)}`:`; died ${seasonName(a.dead.t)}, ${a.dead.cause}, aged ${Math.floor(a.dead.age)}`):`; ${Math.floor(a.age)} years old now`;
  const others=S.agents.filter(b=>b!==a);
  const best=others.filter(b=>op(a,b)>50).sort((x,y)=>op(a,y)-op(a,x))[0],worst=others.filter(b=>op(a,b)<-40).sort((x,y)=>op(a,x)-op(a,y))[0];
  const fam=familyLine(a);
  const bits=[];if(best)bits.push(`Closest to ${N(best)}.`);if(worst)bits.push(`Never got on with ${N(worst)}.`);
  const tr=traitWords(a.tr).slice(0,2).join(' and ');
  return `<div>${portraitSVG(a,64)}<span><b>${a.name}</b><em>${cap(a.job==='child'&&a.dead?'child':a.job==='child'?(a.age<4?'baby':'child'):a.job)}, ${life}${end}</em>${fam?fam+'. ':''}${cap(tr)}. ${bits.join(' ')}</span></div>`;
}
export function snapshot(){
  try{
    if(!G)return null;draw3d(1,0);return cv3.toDataURL('image/jpeg',.85);
  }catch(e){return null;}
}
/** The title of the interlude that closed an age. */
function interludeTitle(age){const a=AGES[age];const I=a&&a.next?interludeFor(age,a.next):null;return I?I.title:'The Years Between';}
export function buildStory(focus=null){
  byN=new Map(S.annals.filter(e=>e.n).map(e=>[e.n,e]));
  const img=snapshot(),y0=yearOf(S.annals.length?S.annals[0].t:S.tick),y1=yearOf();
  let html=`<h1>The Annals of Ashwood Fold</h1><p class="sub">A true account of the village, from the spring of ${yearName(1)} to ${seasonName().replace(/^\w/,c=>c.toLowerCase())}</p>`;
  if(img)html+=`<figure><img src="${img}" alt="Ashwood Fold in ${SEASONS[seasonOf()].toLowerCase()}, as it stands today"><figcaption>Ashwood Fold as it stands, ${seasonName()}</figcaption></figure>`;
  const first=y0,prologue=S.annals.filter(e=>e.c==='prologue'&&yearOf(e.t)===first);
  if(prologue.length)html+=`<p class="intro">${prologue.map(e=>e.h).join(' ')}</p><p class="orn">· · ·</p>`;
  let prev=null,book=0,last=null;const roman=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
  const toc=[];let cur=null;
  for(let y=Math.min(y0,1);y<=y1;y++){
    const rec=S.years[y],era=rec&&rec.era!=null?rec.era:(prev?prev.era:0),age=(rec&&rec.age)||(prev?prev.age:S.age);
    if(!prev||era!==prev.era||age!==prev.age){prev={era,age};const num=roman[book++]||book;cur={id:'b'+book,num,label:eraName(era,age),decades:[],from:yearName(y)};toc.push(cur);html+=`<div class="bookhead" id="${cur.id}"><span class="num">Book ${num}</span><h2>${cur.label}</h2></div>`;}
    const all=S.annals.filter(e=>yearOf(e.t)===y&&!(e.c==='prologue'&&y===first));
    const between=all.filter(e=>e.c==='interlude'),ents=all.filter(e=>e.c!=='interlude');
    if(ents.length||S.years[y]){
    const lead=leadOf(ents);
    const cal=yearName(y),dec=Math.floor(cal/10)*10;
    if(!cur.decades.some(d=>d.dec===dec))cur.decades.push({dec,id:'y'+y});
    if(ents.length>=3||!last)last={y};
    html+=`<section class="chapter" id="y${y}"><span class="num">${cal}</span><h2>${yearTitle(y,ents)}</h2><p class="intro">${yearIntro(y)}</p>${lead?`<p class="lead">${entryHTML(lead)}</p>`:''}`;
    for(let s=0;s<4;s++){
      const capN={friend:1,fight:2,feud:2,rumour:2,crime:3,court:3,politics:3,letter:1,departure:3},seen={};
      const se=ents.filter(e=>e!==lead&&seasonOf(e.t)===s&&!(e.c==='season'&&e.season===0)&&!/Now for the money|talks .* round to/.test(e.h)).filter(e=>{const c=capN[e.c];if(!c||e.n===focus)return true;seen[e.c]=(seen[e.c]||0)+1;return seen[e.c]<=c;});
      if(!se.length)continue;
      html+=`<h3>${SEASONS[s]}</h3>${paragraphs(se)}`;
    }
    html+=`</section>`;
    }
    // the centuries between two ages: one chapter of their own
    if(between.length){const nx=S.years[y+1];toc.push({id:'i'+y,interlude:true,label:interludeTitle(rec&&rec.age),span:`${yearName(y)}–${nx&&nx.cal?nx.cal:''}`});html+=`<section class="chapter interlude" id="i${y}"><span class="num">${yearName(y)}–${nx&&nx.cal?nx.cal:''}</span><h2>${interludeTitle(rec&&rec.age)}</h2>${between.map(e=>`<p>${entryHTML(e)}</p>`).join('')}</section><p class="orn">· · ·</p>`;}
  }
  const cast=[...S.agents].sort((a,b)=>(a.born??-1e9)-(b.born??-1e9)||b.age-a.age);
  const fams=familyCards();
  html+=threads();
  html+=gazetteer();
  html+=`<section class="chapter" id="ap-arms"><span class="num">Appendix</span><h2>The Arms of the Families</h2><div class="armorial">${fams.map(({k,live,members})=>{const ar=armsOf(k);return `<div>${armsSVG(ar,96,'Arms of the '+familyPlural(k))}<b>${familyPlural(k)}</b><span>“${ar.motto}”</span><i>${blazon(ar)}</i><i>${live.length?`${live.length} living, ${members.length-live.length} departed`:'The line has ended'}</i></div>`;}).join('')}</div></section>`;
  html+=`<section class="chapter" id="ap-folk"><span class="num">Appendix</span><h2>The Folk of Ashwood Fold</h2><div class="cast">${cast.map(castEntry).join('')}</div></section><p class="orn">· · ·</p>`;
  $('book').innerHTML=html;
  $('storyMeta').textContent=`${S.annals.length} entries · ${S.agents.length} lives`;
  $('toc').innerHTML=tocHTML(toc,last);
  return last;
}
/** The contents strip: every book with its decades, the interludes between ages, and the appendices. */
export function tocHTML(toc,last){
  const go=(id,t,cls='')=>`<a href="#${id}" data-go="${id}"${cls?` class="${cls}"`:''}>${t}</a>`;
  const rows=toc.map(b=>b.interlude
    ?`<li class="int">${go(b.id,`<i>${b.label}</i> <span>${b.span}</span>`)}</li>`
    :`<li><b>${go(b.id,`<span>Book ${b.num}</span> ${b.label}`)}</b>${b.decades.length>1?`<span class="decs">${b.decades.map(d=>go(d.id,d.dec+'s')).join('')}</span>`:''}</li>`).join('');
  return `<div class="tocin"><p class="ends">${go('top','The beginning')}${last?go('y'+last.y,'The latest year','now'):''}</p><ol>${rows}</ol>`+
    `<p class="aps">${go('ap-threads','Threads')}${go('ap-places','Gazetteer')}${go('ap-arms','Arms')}${go('ap-folk','Folk')}</p></div>`;
}
export let storySpeed=1;
// The book opens at the latest year worth reading (this year, or last year if this one has barely begun);
// each chapter still reads forwards, and the contents strip goes back to any book or decade.
function openStory(focus=null){const last=buildStory(focus);showToc(false);$('story').hidden=false;$('story').scrollTop=0;document.body.style.overflow='hidden';storySpeed=V.speed;V.speed=0;
  if(focus==null&&last)goTo('y'+last.y,'auto');$('closeStory').focus({preventScroll:true});}
function goTo(id,behavior='smooth'){if(id==='top'){$('story').scrollTo({top:0,behavior});return;}const t=document.getElementById(id);if(t)t.scrollIntoView({behavior,block:'start'});}
function showToc(on){$('toc').hidden=!on;$('storyToc').setAttribute('aria-expanded',on?'true':'false');}
$('storyToc').onclick=()=>showToc($('toc').hidden);
$('toc').addEventListener('click',e=>{const a=e.target.closest('[data-go]');if(!a)return;e.preventDefault();showToc(false);goTo(a.dataset.go,'auto');});
$('openStory').onclick=()=>openStory();
// "The annals tell why" on a card in the valley: open the book at the entry that answers it
document.addEventListener('click',e=>{const a=e.target.closest('.toannals');if(!a)return;e.preventDefault();
  const n=+a.dataset.n;openStory(n);
  requestAnimationFrame(()=>{const t=document.getElementById('a'+n);if(!t)return;t.scrollIntoView({block:'center'});t.classList.remove('flash');void t.offsetWidth;t.classList.add('flash');});});
export function closeStory(){$('story').hidden=true;document.body.style.overflow='';V.speed=storySpeed;$('openStory').focus();}
$('closeStory').onclick=closeStory;
// "Show" on a chronicle or annals entry: close the book if it is open, then go to the place in the valley.
document.addEventListener('click',e=>{const b=e.target.closest('.show');if(!b)return;e.preventDefault();
  if(!$('story').hidden)closeStory();
  if(flyTo(b.dataset.place)){cv3.scrollIntoView({behavior:'smooth',block:'center'});if(b.dataset.place!=='crossing')showPlace(b.dataset.place);}});
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||$('story').hidden)return;if(!$('toc').hidden){showToc(false);$('storyToc').focus();}else closeStory();});
$('copyStory').onclick=()=>{
  const book=$('book').cloneNode(true);book.querySelectorAll('figure').forEach(f=>f.remove());
  const text=[...book.querySelectorAll('h1,.sub,h2,.num,h3,p,.cast div')].map(el=>el.matches('h1,h2')?'\n'+el.textContent.toUpperCase():el.matches('h3')?'\n'+el.textContent:el.textContent).join('\n');
  const done=()=>{$('copyStory').textContent='Copied';setTimeout(()=>$('copyStory').textContent='Copy as text',1800);};
  try{navigator.clipboard.writeText(text).then(done,()=>{$('copyStory').textContent='Copy failed: select the text instead';});}catch(e){$('copyStory').textContent='Copy failed: select the text instead';}
};

// a "see 1764" link: find the earlier entry in the book, bring it into view and mark it for a moment
document.addEventListener('click',e=>{const a=e.target.closest('.cause');if(!a)return;e.preventDefault();
  const t=document.getElementById('a'+a.dataset.n);if(!t)return;t.scrollIntoView({behavior:'smooth',block:'center'});
  t.classList.remove('flash');void t.offsetWidth;t.classList.add('flash');});
