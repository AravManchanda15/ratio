// Question generators for The Drive. Pure and seeded: the same seed always gives the same question.
// Every fact is read from DRIVE_DATA (nflverse) or the legacy bank. Nothing is written from memory.
var Q=(()=>{
 const NAMES={ARI:'Cardinals',ATL:'Falcons',BAL:'Ravens',BUF:'Bills',CAR:'Panthers',CHI:'Bears',CIN:'Bengals',CLE:'Browns',DAL:'Cowboys',DEN:'Broncos',DET:'Lions',GB:'Packers',HOU:'Texans',IND:'Colts',JAX:'Jaguars',KC:'Chiefs',LA:'Rams',LAC:'Chargers',LV:'Raiders',MIA:'Dolphins',MIN:'Vikings',NE:'Patriots',NO:'Saints',NYG:'Giants',NYJ:'Jets',PHI:'Eagles',PIT:'Steelers',SEA:'Seahawks',SF:'49ers',TB:'Buccaneers',TEN:'Titans',WAS:'Washington'}
 const ROUND=['','Wild Card','Divisional round','Conference final','Super Bowl']
 const EXIT=['Missed playoffs','Lost Wild Card','Lost Divisional','Lost Conference final','Lost Super Bowl','Won Super Bowl']
 // Stat catalog: family, label, minimum value for a season to qualify, over/under spread.
 const STAT={
  py:{fam:['QB'],label:'passing yards',min:2800},ptd:{fam:['QB'],label:'TD passes',min:18},int:{fam:['QB'],label:'interceptions thrown',min:9},cmp:{fam:['QB'],label:'completions',min:280},
  ry:{fam:['RB'],label:'rushing yards',min:750},rtd:{fam:['RB'],label:'rushing TDs',min:7},
  wy:{fam:['WR','TE'],label:'receiving yards',min:750},rec:{fam:['WR','TE'],label:'catches',min:65},wtd:{fam:['WR','TE'],label:'receiving TDs',min:6},
  sk:{fam:['D'],label:'sacks',min:7},di:{fam:['D'],label:'interceptions',min:4},tk:{fam:['D'],label:'combined tackles',min:100}}
 const THRESH=[['ry',1000,'1,000+ rushing yards'],['wy',1000,'1,000+ receiving yards'],['py',4000,'4,000+ passing yards'],['ptd',30,'30+ TD passes'],
  ['sk',10,'10+ sacks'],['di',5,'5+ interceptions'],['rec',100,'100+ catches'],['wtd',10,'10+ receiving TDs'],['rtd',10,'10+ rushing TDs'],['int',15,'15+ interceptions thrown']]
 let D,ix
 const n=v=>Number(v).toLocaleString('en-US')
 function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
 function hash(...parts){let h=2166136261;for(const c of parts.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
 const pick=(r,a)=>a[Math.floor(r()*a.length)]
 function shuffle(r,a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 function index(){
  if(ix)return ix
  D=DRIVE_DATA
  const seasons=D.seasons.map(s=>{
   const o={p:s[0],y:s[1],t:s[2],fam:s[3]}
   D.stats[s[3]].forEach((k,i)=>o[k]=s[4+i])
   return o
  })
  const byYear={},byPlayer={}
  for(const s of seasons){(byYear[s.y]||=[]).push(s);(byPlayer[s.p]||=[]).push(s)}
  const players=D.players.map((p,i)=>({i,name:p[0],fam:p[1],college:p[2],dy:p[3],dr:p[4],dp:p[5],dt:p[6],pos:p[7],teams:p[9]?p[9].split('/'):[],first:p[10],last:p[11]}))
  const teams=D.teams.map(t=>({y:t[0],t:t[1],w:t[2],l:t[3],tie:t[4],pf:t[5],pa:t[6],exit:t[7],bye:t[8],coach:t[9],qb:t[10]}))
  const games=D.games.map(g=>({p:g[0],y:g[1],wk:g[2],post:g[3]==='P',t:g[4],o:g[5],kind:g[6],line:g.slice(7)}))
  const playoffs=D.playoffs.map(g=>({y:g[0],rd:g[1],a:g[2],as:g[3],h:g[4],hs:g[5],ot:!!g[6]}))
  return ix={seasons,byYear,byPlayer,players,teams,games,playoffs}
 }
 const val=(s,k)=>s[k]??0
 const code=(t,y)=>t.split('/').map(c=>c==='LV'&&y<2020?'OAK':c==='LAC'&&y<2017?'SD':c==='LA'&&y<2016?'STL':c).join('/')
 const who=s=>ix.players[s.p].name+' · '+code(s.t,s.y)
 const has=(s,team)=>!team||s.t.split('/').includes(team)
 function line(s){
  const f=s.fam
  if(f==='QB')return n(s.py)+' pass yds · '+s.ptd+' TD · '+s.int+' INT'
  if(f==='RB')return n(s.ry)+' rush yds · '+s.rtd+' TD · '+s.rec+' catches'
  if(f==='D')return [s.sk&&s.sk+' sacks',s.di&&s.di+' INT',s.tk+' tackles',s.ff&&s.ff+' FF'].filter(Boolean).slice(0,3).join(' · ')
  return s.rec+' catches · '+n(s.wy)+' yds · '+s.wtd+' TD'
 }
 const group=p=>/DE|DT|NT|DL/.test(p)?'DL':/LB/.test(p)?'LB':/CB|S|DB|FS|SAF/.test(p)?'DB':p
 const headline={QB:'py',RB:'ry',WR:'wy',TE:'wy',D:'sk'}
 function best(p){
  const list=ix.byPlayer[p]||[],k=headline[ix.players[p].fam]
  return list.reduce((a,b)=>val(b,k)>val(a,k)?b:a,list[0])
 }
 function qualified(k,year,team){
  const st=STAT[k]
  return (year?ix.byYear[year]||[]:ix.seasons).filter(s=>st.fam.includes(s.fam)&&val(s,k)>=st.min&&has(s,team))
 }
 const fmtVal=(k,v)=>k==='sk'?String(v):n(v)
 const base=(f,r,extra)=>Object.assign({f,id:f+':'+Math.floor(r()*1e9).toString(36)},extra)
 // ---------- Formats ----------
 const G={}
 G.ou=(r,o)=>{
  const k=pick(r,Object.keys(STAT)),pool=qualified(k,null,o.team)
  if(!pool.length)return null
  const s=pick(r,pool),v=val(s,k),spread=(.04+r()*.1)*(r()<.5?-1:1)
  let L=k==='sk'?Math.round(v*(1+spread)*2)/2:Math.floor(v*(1+spread))+.5
  if(L===v)L+=k==='sk'?.5:1
  if(L<=0)return null
  return base('ou',r,{tag:s.y+' · Over/Under',year:s.y,team:s.t,card:s.p,
   q:ix.players[s.p].name+' ('+code(s.t,s.y)+') · '+s.y+' regular season '+STAT[k].label,
   opts:['Over '+fmtVal(k,L),'Under '+fmtVal(k,L)],a:v>L?0:1,
   why:'Actual: '+fmtVal(k,v)+' '+STAT[k].label+' in '+s.g+' games. '+line(s)+'.'})
 }
 G.duel=(r,o)=>{
  const k=pick(r,Object.keys(STAT)),pool=qualified(k,null,o.team)
  if(pool.length<1)return null
  const a=pick(r,pool),cross=r()<.3
  const rivals=(cross?qualified(k):ix.byYear[a.y]).filter(s=>STAT[k].fam.includes(s.fam)&&s.p!==a.p&&val(s,k)>=STAT[k].min)
   .filter(s=>{const x=val(a,k),y=val(s,k),gap=Math.abs(x-y)/Math.max(x,y);return x!==y&&gap>=.03&&gap<=.2})
  if(!rivals.length)return null
  const b=pick(r,rivals),pair=shuffle(r,[a,b]),win=val(pair[0],k)>val(pair[1],k)?0:1
  const label=s=>ix.players[s.p].name+' · '+code(s.t,s.y)+(cross?' · '+s.y:'')
  return base('duel',r,{tag:(cross?'Across eras':a.y)+' · Stat duel',year:a.y,team:pair[win].t,card:pair[win].p,
   q:'More regular-season '+STAT[k].label+(cross?'':' in '+a.y)+'?',opts:pair.map(label),a:win,
   why:pair.map(s=>label(s)+': '+fmtVal(k,val(s,k))).join(' · ')})
 }
 G.team=(r,o)=>{
  const pool=ix.teams.filter(t=>!o.team||t.t===o.team),t=pick(r,pool)
  const peers=shuffle(r,ix.teams.filter(x=>x.y===t.y&&x.t!==t.t)).sort((a,b)=>Math.abs(a.w-t.w)-Math.abs(b.w-t.w)).slice(0,3)
  const rec=t.w+'–'+t.l+(t.tie?'–'+t.tie:'')
  return base('team',r,{tag:t.y+' · Scout report',year:t.y,team:t.t,
   q:t.y+' · '+rec+' · '+t.pf+' points for · '+t.pa+' against · '+EXIT[t.exit]+(t.bye?' (bye)':'')+'. Which team?',
   opts:shuffle(r,[t,...peers]).map(x=>NAMES[x.t]),aText:NAMES[t.t],
   why:t.y+' '+NAMES[t.t]+' · coach '+t.coach+' · '+t.qb+' started most games · '+peers.map(x=>NAMES[x.t]+' '+x.w+'–'+x.l+(x.tie?'–'+x.tie:'')).join(', ')})
 }
 G.score=(r,o)=>{
  const pool=ix.playoffs.filter(g=>!o.team||g.a===o.team||g.h===o.team),g=pick(r,pool)
  if(!g)return null
  const won=g.hs>g.as,W=won?g.h:g.a,L=won?g.a:g.h,ws=Math.max(g.as,g.hs),ls=Math.min(g.as,g.hs)
  const real=NAMES[W]+' '+ws+', '+NAMES[L]+' '+ls
  const other=shuffle(r,ix.playoffs.filter(x=>x!==g&&Math.abs(x.y-g.y)<=3)).map(x=>[Math.max(x.as,x.hs),Math.min(x.as,x.hs)])
   .filter(([a,b])=>a!==ws||b!==ls)
  const opts=[real]
  for(const [a,b] of other){
   const s=NAMES[W]+' '+a+', '+NAMES[L]+' '+b
   if(!opts.includes(s))opts.push(s)
   if(opts.length===4)break
  }
  if(opts.length<4)return null
  return base('score',r,{tag:g.y+' · Final score',year:g.y,team:W,
   q:g.y+' season · '+ROUND[g.rd]+' · '+NAMES[g.a]+' at '+NAMES[g.h]+'. What was the final?',
   opts:shuffle(r,opts),aText:real,why:'Final: '+real+(g.ot?' in overtime':'')+'.'})
 }
 const gameLine=g=>g.kind==='pass'?g.line[0]+'/'+g.line[1]+', '+n(g.line[2])+' pass yds, '+g.line[3]+' TD, '+g.line[4]+' INT':
  g.kind==='rush'?g.line[0]+' carries, '+n(g.line[1])+' rush yds, '+g.line[2]+' TD':g.kind==='rec'?g.line[0]+' catches, '+n(g.line[1])+' yds, '+g.line[2]+' TD':g.line[0]+' sacks'
 const when=g=>g.post?ROUND[g.wk-(g.y>=2021?18:17)]||'Postseason':'Week '+g.wk
 G.box=(r,o)=>{
  const pool=ix.games.filter(g=>!o.team||g.t===o.team),g=pick(r,pool)
  if(!g)return null
  const fam=ix.players[g.p].fam,same=f=>fam==='D'?f==='D':fam==='QB'?f==='QB':f!=='QB'&&f!=='D'
  const me0=ix.players[g.p].name,ok=(p,t)=>p!==g.p&&ix.players[p].name!==me0&&t!==g.t&&t!==g.o
  const rivals=shuffle(r,ix.games.filter(x=>x.kind===g.kind&&Math.abs(x.y-g.y)<=2&&ok(x.p,x.t))).map(x=>x.p)
  const k=headline[fam]
  const near=shuffle(r,ix.seasons.filter(s=>Math.abs(s.y-g.y)<=1&&same(s.fam)&&ok(s.p,s.t)&&!has(s,g.t)&&val(s,k)>=STAT[k].min)).map(s=>s.p)
  const names=[...new Set([...rivals,...near].map(p=>ix.players[p].name))].slice(0,3)
  if(names.length<3)return null
  const me=ix.players[g.p].name
  return base('box',r,{tag:g.y+' · Monster game',year:g.y,team:g.t,card:g.p,
   q:g.y+' '+when(g)+' against '+(g.o==='WAS'?'':'the ')+NAMES[g.o]+': '+gameLine(g)+'. Who?',opts:shuffle(r,[me,...names]),aText:me,
   why:me+' ('+code(g.t,g.y)+') · '+g.y+' '+when(g)+' vs '+code(g.o,g.y)+' · '+gameLine(g)+'.'})
 }
 G.who=(r,o)=>{
  const pool=Object.keys(ix.byPlayer).map(Number).filter(p=>ix.byPlayer[p].length>=(ix.players[p].fam==='D'?4:3)&&(!o.team||ix.players[p].teams.includes(o.team)))
  if(!pool.length)return null
  const p=pick(r,pool),me=ix.players[p],list=ix.byPlayer[p],top=best(p)
  const other=shuffle(r,list.filter(s=>s!==top))[0]
  const teams=me.teams,first=me.first,last=me.last
  const peers=Object.keys(ix.byPlayer).map(Number).filter(q=>q!==p&&ix.players[q].fam===me.fam&&group(ix.players[q].pos)===group(me.pos)&&ix.players[q].name!==me.name&&ix.byPlayer[q].length>=2&&
   ix.byPlayer[q].some(s=>Math.abs(s.y-first)<=3||Math.abs(s.y-last)<=3))
  const names=[...new Set(shuffle(r,peers).map(q=>ix.players[q].name))].slice(0,3)
  if(names.length<3)return null
  const draft=me.dr?'Drafted '+me.dy+' · round '+me.dr+', No. '+me.dp+' overall by '+me.dt:'Undrafted'
  return base('who',r,{tag:'Who am I · '+me.pos,year:top.y,team:top.t,card:p,
   q:'Who am I? Fewer clues, more yards.',
   clues:[other.y+' season: '+line(other),me.pos+' · '+(me.college||'college unknown'),draft,'Teams '+first+'–'+last+': '+teams.join(', ')+' · best year '+top.y+': '+line(top)],
   opts:shuffle(r,[me.name,...names]),aText:me.name,why:me.name+' · '+draft+' · '+me.college+'.'})
 }
 G.pick=(r,o)=>{
  for(let tries=0;tries<12;tries++){
   const [k,T,label]=pick(r,THRESH),y=2010+Math.floor(r()*16)
   const rows=(ix.byYear[y]||[]).filter(s=>STAT[k].fam.includes(s.fam))
   const yes=shuffle(r,rows.filter(s=>val(s,k)>=T&&has(s,o.team)))
   const hit=yes.length>=3?yes:shuffle(r,rows.filter(s=>val(s,k)>=T))
   const no=shuffle(r,rows.filter(s=>val(s,k)<T&&val(s,k)>=T*.72))
   if(hit.length<3||no.length<3)continue
   const chosen=[...hit.slice(0,3),...no.slice(0,3)]
   if(new Set(chosen.map(s=>ix.players[s.p].name)).size<6)continue
   const order=shuffle(r,chosen)
   return base('pick',r,{tag:y+' · Name 3 of 6',year:y,team:hit[0].t,card:hit[0].p,
    q:'Tap the 3 who had '+label+' in the '+y+' regular season.',opts:order.map(who),a:order.map((s,i)=>val(s,k)>=T?i:-1).filter(i=>i>=0),
    why:order.map(s=>ix.players[s.p].name+' '+fmtVal(k,val(s,k))).join(' · ')})
  }
  return null
 }
 G.match=(r,o)=>{
  for(let tries=0;tries<12;tries++){
   const y=2010+Math.floor(r()*16),fam=pick(r,['QB','RB','WR','WR','D','TE']),k=headline[fam]
   const rows=(ix.byYear[y]||[]).filter(s=>s.fam===fam&&val(s,k)>=STAT[k].min).sort((a,b)=>val(b,k)-val(a,k))
   if(rows.length<4)continue
   const start=Math.floor(r()*Math.max(1,rows.length-5)),chosen=shuffle(r,rows.slice(start,start+6)).slice(0,3)
   if(new Set(chosen.map(line)).size<3||new Set(chosen.map(s=>ix.players[s.p].name)).size<3)continue
   if(o.team&&!chosen.some(s=>has(s,o.team))&&tries<8)continue
   const right=shuffle(r,chosen.map(line))
   return base('match',r,{tag:y+' · Match the lines',year:y,team:chosen[0].t,card:chosen[0].p,
    q:'Match each '+(fam==='D'?'defender':fam==='WR'||fam==='TE'?'pass catcher':fam)+' to his '+y+' regular-season line.',opts:chosen.map(who),right,a:chosen.map(s=>right.indexOf(line(s))),
    why:chosen.map(s=>ix.players[s.p].name+': '+line(s)).join(' · ')})
  }
  return null
 }
 G.order=(r,o)=>{
  const kind=pick(r,['stat','stat','draft','pf','sb'])
  if(kind==='stat'){
   const k=pick(r,Object.keys(STAT)),y=2010+Math.floor(r()*16)
   const rows=qualified(k,y).sort((a,b)=>val(b,k)-val(a,k))
   const start=Math.floor(r()*Math.max(1,rows.length-8)),chosen=shuffle(r,rows.slice(start,start+8)).slice(0,4)
   if(chosen.length<4||new Set(chosen.map(s=>val(s,k))).size<4)return null
   const sorted=chosen.slice().sort((a,b)=>val(b,k)-val(a,k))
   return base('order',r,{tag:y+' · Put in order',year:y,team:sorted[0].t,q:'Order by '+y+' '+STAT[k].label+', most first.',opts:chosen.map(who),
    a:sorted.map(s=>chosen.indexOf(s)),why:sorted.map(s=>ix.players[s.p].name+' '+fmtVal(k,val(s,k))).join(' › ')})
  }
  if(kind==='draft'){
   const y=2010+Math.floor(r()*16),rows=ix.players.filter(p=>p.dy===y&&p.dr===1&&p.dp)
   const chosen=shuffle(r,rows).slice(0,4)
   if(chosen.length<4)return null
   const sorted=chosen.slice().sort((a,b)=>a.dp-b.dp)
   return base('order',r,{tag:y+' · Draft order',year:y,team:sorted[0].dt,q:'Order these '+y+' first-round picks, earliest first.',opts:chosen.map(p=>p.name+' · '+p.pos),
    a:sorted.map(p=>chosen.indexOf(p)),why:sorted.map(p=>'No. '+p.dp+' '+p.name+' ('+p.dt+')').join(' › ')})
  }
  if(kind==='pf'){
   const y=2010+Math.floor(r()*16),rows=ix.teams.filter(t=>t.y===y).sort((a,b)=>b.pf-a.pf)
   const start=Math.floor(r()*24),chosen=shuffle(r,rows.slice(start,start+8)).slice(0,4)
   if(new Set(chosen.map(t=>t.pf)).size<4)return null
   const sorted=chosen.slice().sort((a,b)=>b.pf-a.pf)
   return base('order',r,{tag:y+' · Put in order',year:y,team:sorted[0].t,q:'Order these '+y+' offenses by regular-season points scored, most first.',opts:chosen.map(t=>NAMES[t.t]),
    a:sorted.map(t=>chosen.indexOf(t)),why:sorted.map(t=>NAMES[t.t]+' '+t.pf).join(' › ')})
  }
  const sbs=shuffle(r,ix.playoffs.filter(g=>g.rd===4)).slice(0,4)
  const label=g=>{const won=g.hs>g.as;return NAMES[won?g.h:g.a]+' over '+NAMES[won?g.a:g.h]}
  if(new Set(sbs.map(label)).size<4)return null
  const sorted=sbs.slice().sort((a,b)=>a.y-b.y)
  return base('order',r,{tag:'Super Bowls · Put in order',year:sorted[0].y,q:'Order these Super Bowl results by season, earliest first.',opts:sbs.map(label),
   a:sorted.map(g=>sbs.indexOf(g)),why:sorted.map(g=>g.y+' season: '+label(g)+' '+Math.max(g.as,g.hs)+'–'+Math.min(g.as,g.hs)).join(' › ')})
 }
 // Legacy bank: "topic|question|answer|d1|d2|d3|detail". Indexed by lane and row so saves stay stable.
 G.mc=(r,o)=>{
  if(typeof bank==='undefined')return null
  const lane=Math.floor(r()*bank.length),list=bank[lane]
  let row=Math.floor(r()*list.length)
  if(o.team){for(let i=0;i<60;i++){const j=Math.floor(r()*list.length);if(list[j].includes(o.team)){row=j;break}}}
  return fromBank(lane,row,r)
 }
 function fromBank(lane,row,r=rng(lane*1e5+row)){
  const p=bank[lane][row].split('|'),year=+p[0].slice(0,4)
  const tm=(p[0].match(/\b([A-Z]{2,3})\b/)||[])[1]
  return {f:'mc',id:'bank:'+lane+':'+row,tag:p[0],year,team:NAMES[tm]?tm:undefined,q:p[1],opts:shuffle(r,p.slice(2,6)),aText:p[2],why:p[6]}
 }
 const KINDS={run:['ou','duel'],short:['mc','team','score','box','mc'],deep:['who','pick','match'],trick:['order']}
 const FORMAT_NAMES={ou:'Over/Under',duel:'Stat duel',mc:'Classic',team:'Scout report',score:'Final score',box:'Monster game',who:'Who am I',pick:'Name 3 of 6',match:'Match the lines',order:'Put in order'}
 function finish(q){
  if(!q)return null
  if(q.aText!==undefined){q.a=q.opts.indexOf(q.aText);delete q.aText}
  return valid(q)?q:null
 }
 function valid(q){
  const strings=[q.q,q.tag,q.why,...q.opts,...(q.clues||[]),...(q.right||[])]
  if(strings.some(s=>typeof s!=='string'||!s||/undefined|NaN|null/.test(s)))return false
  if(new Set(q.opts).size!==q.opts.length)return false
  if(q.year&&(q.year<2010||q.year>2025))return false
  if(['ou','duel'].includes(q.f))return q.opts.length===2&&(q.a===0||q.a===1)
  if(q.f==='pick')return q.opts.length===6&&q.a.length===3
  if(q.f==='order')return q.opts.length===4&&new Set(q.a).size===4
  if(q.f==='match')return q.opts.length===3&&new Set(q.a).size===3&&q.a.every(i=>i>=0)
  return q.opts.length===4&&q.a>=0
 }
 // Make a question of a format from a seed. Retries with derived seeds until valid.
 function make(f,seed,o={}){
  index()
  for(let i=0;i<40;i++){
   const r=rng(hash(seed,f,i,o.team||''))
   const q=finish(G[f](r,i<25?o:{}))
   if(q)return q
  }
  throw Error('no question for '+f)
 }
 // Grade a response. Returns score 0..1 and whether it counts as correct.
 function grade(q,resp){
  if(q.f==='pick'){const hits=resp.filter(i=>q.a.includes(i)).length;return {hits,score:hits===3?1:hits===2?.5:0,ok:hits===3,partial:hits===2}}
  if(q.f==='order'){const ok=resp.length===4&&resp.every((v,i)=>v===q.a[i]);return {score:ok?1:0,ok}}
  if(q.f==='match'){const hits=resp.filter((v,i)=>v===q.a[i]).length;return {hits,score:hits===3?1:hits===1?.4:0,ok:hits===3,partial:hits===1}}
  const ok=resp===q.a
  return {score:ok?1:0,ok}
 }
 function answerText(q){
  if(q.f==='pick')return q.a.map(i=>q.opts[i]).join(' · ')
  if(q.f==='order')return q.a.map(i=>q.opts[i]).join(' › ')
  if(q.f==='match')return q.opts.map((o,i)=>o+' → '+q.right[q.a[i]]).join(' · ')
  return q.opts[q.a]
 }
 return {make,grade,answerText,fromBank,rng,hash,shuffle,index,NAMES,KINDS,FORMAT_NAMES,ROUND,best:p=>(index(),best(p)),line,player:p=>index().players[p]}
})()
