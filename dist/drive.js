
const main=document.querySelector('#game'),btn=(t,f,c='')=>'<button class="wide '+c+'" onclick="'+f+'">'+t+'</button>'
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const situations=[
 ['Two-minute drill',25,6,1,4],['Backed up',5,6,1,6],['Must have two',45,5,1,7],
 ['Stolen possession',55,3,2,2],['Fourth and long',30,4,4,5],['Last gasp',65,1,1,4],
 ['Red zone',80,2,3,6],['Overtime',40,4,1,0],['No timeouts',15,4,1,3],
 ['Goal line stand',90,1,4,7],['Ice the kicker',35,3,3,1],['Field position',60,2,2,5]]
let decks,pos,down,left,audible,plays,question,choices,lane,half,perks,scenario=0,practice=true,misses,correct
const seen=bank.map((a,i)=>{
 try{return new Set(JSON.parse(sessionStorage.getItem('drive-v2-'+i)||'[]'))}catch{return new Set()}
})
function modeNav(active){
 return '<h1>The Drive</h1><p class="tag">EXPERT · '+bank.flat().length.toLocaleString('en-US')+' QUESTIONS · 2010–24</p>'+
 '<div class="split" role="group" aria-label="Game mode">'+['Practice','Regular','Franchise'].map((name,i)=>
 '<button aria-pressed="'+(active===i)+'" class="'+(active===i?'primary':'')+'" onclick="'+['lobby(true)','lobby(false)','Franchise.open()'][i]+'">'+name+'</button>').join('')+'</div>'
}
function lobby(p=true){
 practice=p
 main.innerHTML=modeNav(p?0:1)+
 '<label>Game situation<select id="situation" onchange="scenario=+this.value;lobby(practice)">'+situations.map(([s],i)=>'<option value="'+i+'" '+(i===scenario?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
 '<h2>'+brief()+'</h2><p>'+ (100-situations[scenario][1])+' yards to go · Down '+situations[scenario][3]+' of 4</p>'+
 btn('Start drive','start()','primary')+btn('Surprise me','scenario=(scenario+1+Math.floor(Math.random()*(situations.length-1)))%situations.length;start()')+
 '<div id="perks">'+getPerks(p).html+'</div>'+
 '<details><summary>Rules & sources</summary><p>Outscore your opponent. Each correct answer resets downs. Each snap costs 20 seconds. Kick before time expires from the opponent’s 35 or closer. A touchdown leaves one untimed conversion.</p><p>Season years include playoffs. Stats and draft data from <a href="https://github.com/nflverse/nflverse-data">nflverse</a>. Questions rotate within this tab.</p></details>'
}
function brief(){
 const [,x,s,d,g]=situations[scenario]
 return (g?'Down '+g:'Tie game')+' · '+s+(s===1?' snap':' snaps')
}
function start(){
 perks=getPerks(practice)
 decks=bank.map((a,i)=>shuffle(a.filter(q=>!seen[i].has(q))).concat(shuffle(a.filter(q=>seen[i].has(q)))))
 ;[,pos,left,down]=situations[scenario]
 audible=perks.audible;half=perks.half;plays=[];correct=misses=0;routes()
}
function draw(content){
 main.innerHTML='<button class="textButton" onclick="lobby(practice)">‹ Modes</button>'+'<div class="tag">'+situations[scenario][0]+' · '+(situations[scenario][4]?'Started down '+situations[scenario][4]:'Tied at kickoff')+'</div>'+
 '<div class="row"><strong>'+(pos===100?'Touchdown':pos<50?'Own '+pos:pos===50?'Midfield':'Opp '+(100-pos))+'</strong><span>'+left+' snaps left</span><strong>'+Math.floor(left/3)+':'+String(left%3*20).padStart(2,'0')+'</strong></div>'+
 '<div id="field"><i style="left:65%"></i>'+[10,20,30,40,50,60,70,80,90].map(n=>'<span style="left:'+n+'%">'+Math.min(n,100-n)+'</span>').join('')+'<b style="left:'+Math.min(98,pos)+'%"></b></div><div id="plays">'+plays.join(' · ')+'</div>'+content
 scrollTo(0,0)
}
function routes(){
 if(pos===100)return draw('<h2>Touchdown! Go for two?</h2>'+btn('Try a deep question','askRoute(2)')+btn('Kick the extra point · 7 total','end(7)'))
 if(!left||down>4)return end(0)
 draw('<h2>'+['','1st','2nd','3rd','4th'][down]+' & '+(pos>=90?'goal':'10')+'</h2>'+
 decks.map((d,i)=>btn('<span>'+['Short','Medium','Deep'][i]+'<small>'+(perks.preview?d[0].split('|')[0]:'Topic hidden')+'</small></span><strong>+'+Math.min(100-pos,[10,20,35][i])+' yd</strong>','askRoute('+i+')')).join('')+
 (pos>=65&&situations[scenario][4]<=3?btn('Field goal · '+(situations[scenario][4]===3?'Tie':'Win'),'end(3)','primary'):'')+
 '<p>Audible · '+(audible?'Ready':perks.audible?'Used':'Locked')+' &nbsp; 50/50 · '+(half?'Ready':perks.half?'Used':'Locked')+'</p><small>Gold marks field goal range. Pick a route to play.</small>')
}
function askRoute(i){
 lane=i;question=decks[i][0].split('|');choices=shuffle(question.slice(2,6));showQuestion()
}
function showQuestion(){
 draw('<p class="tag">'+question[0]+'</p><h2>'+question[1]+'</h2>'+choices.map((a,j)=>btn(a,'answer('+j+')')).join('')+
 (half?btn('50/50 · Remove two','narrow()'):'')+
 (audible&&pos<100?btn('Call audible · Replace question','audible=false;decks[lane].push(decks[lane].shift());routes()'):''))
}
function narrow(){
 if(!half)return
 half=false;choices=shuffle([question[2],choices.find(c=>c!==question[2])]);showQuestion()
}
function answer(j){
 const hit=choices[j]===question[2],gain=hit?Math.min(100-pos,[10,20,35][lane]):0,conversion=pos===100
 if(seen[lane].size>=bank[lane].length)seen[lane].clear()
 seen[lane].add(decks[lane].shift())
 try{sessionStorage.setItem('drive-v2-'+lane,JSON.stringify([...seen[lane]]))}catch{}
 if(hit)correct++;else misses++
 if(!conversion){pos+=gain;left--;down=hit?1:down+1}
 plays.push(conversion?(hit?'+2 pts':'No conversion'):hit?'+'+gain:'Miss')
 draw('<h2 class="'+(hit?'yes':'no')+'">'+(hit?'Correct':'Incorrect')+' · '+(conversion?(hit?'Two points':'No points'):hit?'+'+gain+' yards':'Incomplete')+'</h2>'+
 '<p>Your answer · '+choices[j]+'</p>'+(hit?'':'<strong class="yes">Correct answer · '+question[2]+'</strong>')+
 '<p class="detail">'+question[6]+'</p>'+btn('Continue',conversion?'end('+(hit?8:6)+')':'routes()','primary'))
}
function end(score){
 const margin=score-situations[scenario][4]
 draw('<h1>'+(margin>0?'Win':margin===0?'Tie':'Loss')+' · '+score+' points</h1><p>'+ (score>=6?'Touchdown':score===3?'Field goal':down>4?'Turnover on downs':'Time expired')+' · '+correct+' of '+(correct+misses)+' correct</p>'+btn('Next situation','scenario=(scenario+1)%situations.length;start()','primary')+btn('Replay with new questions','start()')+btn('Choose situation & perks','lobby(practice)'))
}
if(location.hash==='#franchise')Franchise.open()
else lobby()
