"""Build game scenarios from https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv."""
import csv
import json
import random
import sys
from collections import defaultdict

rng = random.Random(389)
bank = [[], [], []]
names = dict(zip(
    'ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ OAK PHI PIT SD SEA SF STL TB TEN WAS'.split(),
    'Cardinals Falcons Ravens Bills Panthers Bears Bengals Browns Cowboys Broncos Lions Packers Texans Colts Jaguars Chiefs Rams Chargers Raiders Dolphins Vikings Patriots Saints Giants Jets Raiders Eagles Steelers Chargers Seahawks 49ers Rams Buccaneers Titans Washington'.split()
))
rounds = {'WC':'Wild Card round','DIV':'Divisional Round','CON':'conference championship round','SB':'Super Bowl'}
seasons = defaultdict(list)
starters = defaultdict(set)
coaches = defaultdict(set)
with open(sys.argv[1] if len(sys.argv)>1 else '/tmp/games.csv') as source:
    for g in csv.DictReader(source):
        year = int(g['season'])
        if not 2010 <= year <= 2024:
            continue
        for side, other in [('away','home'),('home','away')]:
            t, o = names[g[side+'_team']], names[g[other+'_team']]
            qb, coach = g[side+'_qb_name'], g[side+'_coach']
            starters[t].add(qb)
            coaches[t].add(coach)
            seasons[year].append((t,o,int(g[side+'_score']),int(g[other+'_score']),qb,coach,g['game_type'],g['week'],g['overtime']=='1'))

def club(team):
    return 'Washington' if team=='Washington' else 'the '+team

def add(tier, topic, prompt, answer, others, detail):
    pool = sorted(set(others)-{answer})
    if len(pool)<3:
        return
    record = [f'{year} • {topic}', prompt, answer, *rng.sample(pool,3), detail]
    assert all(x and not any(c in x for c in '|<>') for x in record)
    bank[tier].append('|'.join(record))

for year, rows in sorted(seasons.items()):
    regular = [r for r in rows if r[6]=='REG']
    playoffs = [r for r in rows if r[6]!='REG']
    teams = sorted({r[0] for r in regular})
    weekly = defaultdict(list)
    for r in regular:
        weekly[r[0]].append(r)
    # Matchups, using real winners from the same postseason as decoys.
    for t,o,a,b,q,c,stage,w,ot in playoffs:
        if a<b or stage=='SB':
            continue
        detail = f'{rounds[stage]} · {t} {a}–{b} {o}'+(' in OT.' if ot else '.')
        add(0,'Playoffs',f'Who knocked out {club(o)} in the {rounds[stage]}, {a}–{b}?',t,
            [r[0] for r in playoffs if r[2]>r[3] and r[0]!=o],detail)
    # Reconstruct notable games. Limit each team to one appearance as the prompt per year.
    rng.shuffle(teams)
    for i,t in enumerate(teams):
        games=weekly[t]
        opponents=[r[1] for r in games]
        if i<10:
            best = max(r[2] for r in games)
            peaks = [r for r in games if r[2]==best]
            if len(peaks)!=1:
                continue
            _,o,a,b,q,c,stage,w,ot=peaks[0]
            add(1,'Scoring',f'{club(t)[0].upper()+club(t)[1:]} put up a season-high {a} in Week {w}. Who was the opponent?',o,opponents,
                f'{q} started for {club(t)} in Week {w}. Final score · {t} {a}–{b} {o}.')
        elif i<20:
            worst=max(r[3]-r[2] for r in games)
            lows=[r for r in games if r[3]-r[2]==worst]
            if len(lows)!=1 or worst<10:
                continue
            _,o,a,b,q,c,stage,w,ot=lows[0]
            add(2,'Blowouts',f'Which opponent handed {club(t)} their worst regular-season loss, by {worst} points?',o,
                [r[1] for r in games if r[3]>r[2]],f'Week {w} · {o} {b}–{a} {t}.')
        else:
            _,o,a,b,q,c,stage,w,ot=min(games,key=lambda r:(sum(x[4]==r[4] for x in games),abs(r[2]-r[3])))
            if len(set(x[4] for x in games))<2:
                continue
            add(2,'QB carousel',f'Week {w} · {t} {a}–{b} {o}. Which QB started for {club(t)}?',q,starters[t],
                f'{q} started {sum(x[4]==q for x in games)} regular-season games for {club(t)} that year.')
    # Close finishes with real alternative opponents.
    for t,o,a,b,q,c,stage,w,ot in regular:
        if a<=b or not ot:
            continue
        add(1,'Overtime',f'Week {w} went to overtime. Who beat {club(o)} by {a-b} points?',t,
            [r[0] for r in regular if r[1]==o],f'{q} started for {club(t)} in a {a}–{b} OT win.')
    for t in teams:
        games=weekly[t]
        if len(coaches[t])<4 or len(set(r[5] for r in games))!=1:
            continue
        c=games[0][5]
        wins=sum(r[2]>r[3] for r in games)
        losses=sum(r[2]<r[3] for r in games)
        ties=len(games)-wins-losses
        record=f'{wins}–{losses}'+(f'–{ties}' if ties else '')
        add(0,'Sidelines',f'Who coached {club(t)} to a {record} regular-season record?',c,coaches[t],
            f'{c} · {t} scored {sum(r[2] for r in games)} points and allowed {sum(r[3] for r in games)}.')
    # Use actual season totals and close-ranked alternatives.
    for topic,index in [('points scored',2),('points allowed',3),('point differential',None)]:
        scores={t:sum(r[index] if index else r[2]-r[3] for r in weekly[t]) for t in teams}
        ranked=sorted(teams,key=lambda t:scores[t],reverse=index!=3)
        for start in [0,4,8,12,16,20,24,28]:
            group=ranked[start:start+4]
            if scores[group[0]]==scores[group[1]]:
                continue
            desc={2:'scored the most points',3:'allowed the fewest points',None:'had the best point differential'}[index]
            add(2,'Standings',f'Which of these teams {desc} in the {year} regular season? ({scores[group[0]]} {topic})',
                group[0], group, ' · '.join(f'{t} {scores[t]}' for t in group))
print([len(lane) for lane in bank])
for lane in bank:
    rng.shuffle(lane)
with open('/tmp/scenarios.json','w') as out:
    json.dump(bank,out,ensure_ascii=False)
