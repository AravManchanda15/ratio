"""Build trivia using nflverse weekly player stats and draft picks, 2010–24."""
import csv,random,json,collections,pathlib,urllib.request
random.seed(443)
bank=[[],[],[]]
seen=set()
def add(i,topic,q,opts,why):
    if len(set(opts))!=4 or (year,q) in seen or not all(opts):return
    seen.add((year,q))
    bank[i].append('|'.join([str(year)+' • '+topic,q,*opts,why]))
def source(path,key):
    if not pathlib.Path(path).exists():
        pathlib.Path(path).parent.mkdir(exist_ok=True)
        urllib.request.urlretrieve('https://github.com/nflverse/nflverse-data/releases/download/'+key+'.csv',path)
    return list(csv.DictReader(open(path)))
draft=source('/tmp/draft.csv','draft_picks/draft_picks')
stats={'passing_yards':'passing yards','rushing_yards':'rushing yards','receiving_yards':'receiving yards','receptions':'catches','def_sacks':'sacks','def_interceptions':'interceptions on defense','receiving_tds':'TD catches','rushing_tds':'rushing TDs','passing_tds':'TD passes'}
for year in range(2010,2025):
    rows=source('/tmp/nfl/%s.csv'%year,'stats_player/stats_player_week_%s'%year)
    reg=collections.defaultdict(collections.Counter)
    team=collections.defaultdict(collections.Counter)
    games=collections.defaultdict(list)
    for r in rows:
        name=r['player_display_name']
        if not name:continue
        for k in stats:
            v=float(r[k] or 0)
            if not v: continue
            if r['season_type']=='REG':
                reg[k][name]+=v
                team[r['team'],k][name]+=v
            games[r['game_id'],r['team'],r['opponent_team'],r['season_type'],int(r['week']),k].append((v,name))
    for k,c in reg.items():
        for j in range(0,18,4):
            top=c.most_common()[j:j+4]
            if len(top)<4 or top[0][1]==top[1][1]:continue
            add(0 if j<5 else 1,'Leaderboard','Which of these four finished with the most regular-season '+stats[k]+' ('+f'{top[0][1]:g}'+' total)?',[n for n,v in top],' · '.join(f'{n} {v:g}' for n,v in top))
    for (t,k),c in sorted(team.items()):
        if k not in ['receiving_yards','receptions','def_sacks','rushing_yards','receiving_tds','def_interceptions']:continue
        top=c.most_common(5)
        if len(top)<4:continue
        rank=1 if k in ['receptions','receiving_yards','def_sacks'] and len(top)>=5 and random.random()<.65 else 0
        n,v=top[rank]
        if v<=0 or sum(u==v for _,u in top)>1:continue
        choices=top[rank:rank+4]
        if choices[-1][1]<=0:continue
        add(2 if rank else 1,t+' • Depth chart',('Behind '+top[0][0]+', who ranked second' if rank else 'Who led '+t)+' in '+('the team’s ' if rank else '')+stats[k]+' during the regular season?',[a for a,b in choices],' · '.join(f'{a} {b:g}' for a,b in choices))
    for (gid,t,opp,kind,w,k),line in games.items():
        if k!='receiving_yards' or len(line)<4:continue
        top=sorted(line,reverse=True)[:4]
        if top[0][0]==top[1][0] or top[3][0]<=0:continue
        if kind=='REG' and (top[0][0]<120 or top[1][0]<40):continue
        rnd='Week '+str(w) if kind=='REG' else ['Wild Card','Divisional','Conference title','Super Bowl'][w-(19 if year>=2021 else 18)]
        add(2 if kind=='REG' else 0,rnd+' • '+t+' vs '+opp,'Who put up '+str(int(top[0][0]))+' receiving yards to lead '+t+' against '+opp+'?',[n for v,n in top],' · '.join(f'{n} {v:g}' for v,n in top))
    picks=[r for r in draft if int(r['season'])==year]
    for r in picks:
        r['team']={'NWE':'NE','NOR':'NO','GNB':'GB','TAM':'TB','SFO':'SF','LVR':'LV','KAN':'KC','SDG':'SD','JAC':'JAX'}.get(r['team'],r['team'])
    for cat in sorted(set(r['category'] for r in picks)):
        group=[r for r in picks if r['category']==cat]
        for j,r in enumerate(group[:10]):
            if len(group)<4:continue
            peers=sorted([s for s in group if s!=r],key=lambda s:abs(int(s['pick'])-int(r['pick'])))[:3]
            add(0 if int(r['round'])==1 else 2,'Draft • '+cat,'Who did '+r['team']+' select at No. '+r['pick']+' overall?',[s['pfr_player_name'] for s in [r]+peers],' · '.join(s['team']+' #'+s['pick']+' '+s['pfr_player_name'] for s in [r]+peers))
for i,extras in enumerate(json.load(open('/tmp/scenarios.json')) if pathlib.Path('/tmp/scenarios.json').exists() else [[],[],[]]):
    bank[i].extend(extras)
    print(i,len(bank[i]),bank[i][35])
pathlib.Path('dist/bank.js').write_text('const bank='+json.dumps(bank,ensure_ascii=False).replace('<','\\u003c')+'\n')
