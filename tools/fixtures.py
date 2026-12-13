"""Generate NFL opponent order from nflverse/nfldata data/games.csv."""
import csv,json
from pathlib import Path
rows=sorted((r for r in csv.DictReader(open('/tmp/games.csv')) if r['season']=='2025' and r['game_type']=='REG'),key=lambda r:int(r['week']))
teams={}
for r in rows:
    a,h=r['away_team'],r['home_team']
    teams.setdefault(a,[]).append('@'+h)
    teams.setdefault(h,[]).append(a)
assert len(teams)==32 and all(len(g)==17 for g in teams.values())
Path('dist/fixtures.js').write_text('const nflFixtures='+json.dumps(teams)+'\n')
