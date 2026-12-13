"""Build dist/game/data.js, the compact fact table behind The Drive's generated formats.

Every number in the game comes from nflverse. Download into one data directory (default /tmp/nfl):
  games.csv          https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv
  players.csv        https://github.com/nflverse/nflverse-data/releases/download/players/players.csv
  reg/<year>.csv     .../releases/download/stats_player/stats_player_reg_<year>.csv   (2010-2025)
  week/<year>.csv    .../releases/download/stats_player/stats_player_week_<year>.csv  (2010-2025)
Run: python3 tools/drive_data.py [data_dir]   (pass --fetch to download missing files)
"""
import csv, json, sys, pathlib, urllib.request
from collections import Counter, defaultdict

DATA = pathlib.Path(next((a for a in sys.argv[1:] if not a.startswith('-')), '/tmp/nfl'))
FIRST, LAST = 2010, 2025
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
FILES = {'games.csv': 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',
         'players.csv': REL + 'players/players.csv'}
for y in range(FIRST, LAST + 1):
    FILES[f'reg/{y}.csv'] = REL + f'stats_player/stats_player_reg_{y}.csv'
    FILES[f'week/{y}.csv'] = REL + f'stats_player/stats_player_week_{y}.csv'
for name, url in FILES.items():
    path = DATA / name
    if not path.exists():
        if '--fetch' not in sys.argv:
            sys.exit(f'missing {path}; rerun with --fetch')
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(url, path)

TEAMS = 'ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS'.split()
ALIAS = {'STL': 'LA', 'SD': 'LAC', 'OAK': 'LV', 'LAR': 'LA', 'NWE': 'NE', 'NOR': 'NO', 'GNB': 'GB', 'TAM': 'TB', 'SFO': 'SF',
         'LVR': 'LV', 'KAN': 'KC', 'SDG': 'LAC', 'JAC': 'JAX', 'RAM': 'LA', 'RAI': 'LV', 'PHO': 'ARI', 'HOU ': 'HOU', 'SL': 'LA'}
def team(code):
    code = ALIAS.get(code, code)
    return code if code in TEAMS else None

def num(v):
    try:
        return float(v or 0)
    except ValueError:
        return 0.0

def rows(name):
    with open(DATA / name, newline='') as f:
        yield from csv.DictReader(f)

# Group by position family. Each family stores a fixed stat vector.
FAMILY = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE', 'DL': 'D', 'LB': 'D', 'DB': 'D'}
STATS = {
    'QB': [('g', 'games'), ('cmp', 'completions'), ('att', 'attempts'), ('py', 'passing_yards'), ('ptd', 'passing_tds'),
           ('int', 'passing_interceptions'), ('ry', 'rushing_yards'), ('rtd', 'rushing_tds')],
    'RB': [('g', 'games'), ('car', 'carries'), ('ry', 'rushing_yards'), ('rtd', 'rushing_tds'), ('rec', 'receptions'),
           ('wy', 'receiving_yards'), ('wtd', 'receiving_tds')],
    'WR': [('g', 'games'), ('rec', 'receptions'), ('tgt', 'targets'), ('wy', 'receiving_yards'), ('wtd', 'receiving_tds')],
    'D': [('g', 'games'), ('tk', None), ('sk', 'def_sacks'), ('di', 'def_interceptions'), ('ff', 'def_fumbles_forced'),
          ('pd', 'def_pass_defended')],
}
STATS['TE'] = STATS['WR']
# How many of each family are "notable" in a season, ranked by a headline stat.
CUTS = [('QB', 'passing_yards', 34), ('RB', 'rushing_yards', 48), ('WR', 'receiving_yards', 72), ('TE', 'receiving_yards', 24),
        ('D', 'def_sacks', 45), ('D', 'def_interceptions', 30), ('D', 'tackles', 30), ('WR', 'receptions', 50),
        ('RB', 'rushing_tds', 20), ('WR', 'receiving_tds', 30), ('QB', 'passing_tds', 30)]

bio = {}
for r in rows('players.csv'):
    bio[r['gsis_id']] = r

player_index, players = {}, []
def pid(gsis, name, fam):
    if gsis not in player_index:
        b = bio.get(gsis, {})
        dteam = team(b.get('draft_team', '')) or b.get('draft_team', '') or ''
        rnd, pick, year = b.get('draft_round', ''), b.get('draft_pick', ''), b.get('draft_year', '')
        players.append([name, fam, (b.get('college_name') or '').replace('|', ' '),
                        int(year) if year else 0, int(rnd) if rnd else 0, int(pick) if pick else 0, dteam if rnd else '',
                        b.get('position') or fam, 1 if b else 0])
        player_index[gsis] = len(players) - 1
    return player_index[gsis]

seasons = []      # [player, year, teams, family, *stats]
monster = []      # [player, year, week, kind(R/P), team, opp, type, *line]
week_teams = defaultdict(list)
for y in range(FIRST, LAST + 1):
    for r in rows(f'week/{y}.csv'):
        if r['season_type'] == 'REG':
            t = team(r['team'])
            if t:
                week_teams[r['player_id'], y].append((int(r['week']), t))
    # Single-game monster lines (regular season and playoffs).
    for r in rows(f'week/{y}.csv'):
        fam = FAMILY.get(r['position_group'])
        t, o = team(r['team']), team(r['opponent_team'])
        if not fam or not t or not o:
            continue
        py, ptd = num(r['passing_yards']), num(r['passing_tds'])
        ry, wy, wtd, sk, rec = num(r['rushing_yards']), num(r['receiving_yards']), num(r['receiving_tds']), num(r['def_sacks']), num(r['receptions'])
        kind = 'P' if r['season_type'] == 'POST' else 'R'
        line = None
        if fam == 'QB' and (py >= 425 or ptd >= 5 or (kind == 'P' and py >= 360)):
            line = ['pass', int(num(r['completions'])), int(num(r['attempts'])), int(py), int(ptd), int(num(r['passing_interceptions']))]
        elif fam != 'D' and ry >= 190 or (fam == 'RB' and kind == 'P' and ry >= 140):
            line = ['rush', int(num(r['carries'])), int(ry), int(num(r['rushing_tds']))]
        elif fam in ('WR', 'TE', 'RB') and (wy >= 200 or (kind == 'P' and wy >= 150) or (wtd >= 3 and wy >= 140)):
            line = ['rec', int(rec), int(wy), int(wtd)]
        elif fam == 'D' and sk >= 4:
            line = ['sack', sk]
        if line:
            p = pid(r['player_id'], r['player_display_name'], fam)
            monster.append([p, y, int(r['week']), kind, t, o, *line])
    # Season lines.
    reg = list(rows(f'reg/{y}.csv'))
    for r in reg:
        r['tackles'] = str(num(r['def_tackles_solo']) + num(r['def_tackle_assists']))
        r['fam'] = FAMILY.get(r['position_group'])
    keep = set()
    for fam, stat, n in CUTS:
        group = [r for r in reg if r['fam'] == fam or (fam == 'WR' and r['fam'] == 'TE' and stat != 'receiving_yards')]
        group.sort(key=lambda r: -num(r[stat]))
        for r in group[:n]:
            if num(r[stat]) > 0:
                keep.add(r['player_id'])
    for r in reg:
        if r['player_id'] not in keep or not r['fam']:
            continue
        stints = week_teams.get((r['player_id'], y))
        if not stints:
            continue
        order = []
        for _, t in sorted(stints):
            if t not in order:
                order.append(t)
        fam = r['fam']
        vec = []
        for key, col in STATS[fam]:
            v = num(r['tackles'] if key == 'tk' else r[col])
            vec.append(round(v, 1) if key == 'sk' else int(round(v)))
        seasons.append([pid(r['player_id'], r['player_display_name'], fam), y, '/'.join(order), fam, *vec])

# Career teams and span (2010-2025 regular season) for every player the game references.
career = defaultdict(list)
for (gsis, y), stints in week_teams.items():
    if gsis in player_index:
        career[gsis] += [(y, w, t) for w, t in stints]
for gsis, i in player_index.items():
    order = []
    for _, _, t in sorted(career[gsis]):
        if t not in order:
            order.append(t)
    years = [y for y, _, _ in career[gsis]]
    players[i] += ['/'.join(order), min(years) if years else 0, max(years) if years else 0]

# Team seasons and playoff games from games.csv.
ROUND = {'WC': 1, 'DIV': 2, 'CON': 3, 'SB': 4}
team_rows = defaultdict(lambda: {'w': 0, 'l': 0, 't': 0, 'pf': 0, 'pa': 0, 'exit': 0, 'coach': Counter(), 'qb': Counter(), 'bye': False})
playoffs = []
for g in rows('games.csv'):
    y = int(g['season'])
    if not FIRST <= y <= LAST or g['away_score'] == '':
        continue
    a, h = team(g['away_team']), team(g['home_team'])
    asc, hsc = int(g['away_score']), int(g['home_score'])
    if g['game_type'] == 'REG':
        for me, op, ms, os_, side in [(a, h, asc, hsc, 'away'), (h, a, hsc, asc, 'home')]:
            t = team_rows[y, me]
            t['pf'] += ms; t['pa'] += os_
            t['w' if ms > os_ else 'l' if ms < os_ else 't'] += 1
            t['coach'][g[side + '_coach']] += 1
            t['qb'][g[side + '_qb_name']] += 1
    else:
        rd = ROUND[g['game_type']]
        playoffs.append([y, rd, a, asc, h, hsc, int(g['overtime'] == '1')])
        win, lose = (a, h) if asc > hsc else (h, a)
        team_rows[y, lose]['exit'] = rd
        if rd == 4:
            team_rows[y, win]['exit'] = 5
team_seasons = []
for (y, t), v in sorted(team_rows.items()):
    played = [p for p in playoffs if p[0] == y and t in (p[2], p[4])]
    exitv = v['exit'] or 0
    bye = bool(played) and min(p[1] for p in played) == 2
    team_seasons.append([y, t, v['w'], v['l'], v['t'], v['pf'], v['pa'], exitv if played else 0, int(bye),
                         v['coach'].most_common(1)[0][0], v['qb'].most_common(1)[0][0]])

# League rates used by the game engine (not shown as trivia).
made, miss, pat, patt, pnet, patts = Counter(), Counter(), 0, 0, 0, 0
for y in range(2015, LAST + 1):
    for r in rows(f'reg/{y}.csv'):
        for b in ['0_19', '20_29', '30_39', '40_49', '50_59', '60_']:
            made[b] += num(r['fg_made_' + b]); miss[b] += num(r['fg_missed_' + b])
        pat += num(r['pat_made']); patt += num(r['pat_att'])
        pnet += num(r['pt_net_yards']); patts += num(r['pt_att'])
rates = {'fg': [[int(b.split('_')[0]), round(made[b] / (made[b] + miss[b]), 3), int(made[b] + miss[b])] for b in made],
         'pat': round(pat / patt, 3), 'punt': round(pnet / patts, 1), 'span': '2015-' + str(LAST)}

# Validation: years, uniqueness of season rows, families, no separators in text.
assert all(FIRST <= s[1] <= LAST for s in seasons + monster)
assert all(FIRST <= s[0] <= LAST for s in team_seasons + playoffs)
assert len({(s[0], s[1]) for s in seasons}) == len(seasons), 'duplicate player-season'
assert all(len(s) == 4 + len(STATS[s[3]]) for s in seasons)
assert len(team_seasons) == 32 * (LAST - FIRST + 1)
for y in range(FIRST, LAST + 1):
    assert sum(1 for p in playoffs if p[0] == y) in (11, 13), y
assert all(p[0] and '|' not in p[0] for p in players)
out = {'v': 1, 'span': [FIRST, LAST], 'stats': {k: [a for a, _ in v] for k, v in STATS.items()},
       'players': players, 'seasons': seasons, 'teams': team_seasons, 'playoffs': playoffs, 'games': monster, 'rates': rates}
text = 'var DRIVE_DATA=' + json.dumps(out, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c') + '\n'
dest = pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'game' / 'data.js'
dest.parent.mkdir(exist_ok=True)
dest.write_text(text)
print(f'{len(players)} players, {len(seasons)} seasons, {len(team_seasons)} team seasons, {len(playoffs)} playoff games, '
      f'{len(monster)} monster games, {len(text)//1024} KB → {dest}')
print(rates)
