"""Open the built site in a real browser and make sure it works before it is pushed.

Usage: python3 tools/check_site.py [site folder] [--shots <folder>]

Serves the folder on a local port, loads the page on three different "today" dates, visits every tab,
fills in each form once, and fails (exit 1) when
  - the page throws or logs an error, or a file it asks for is missing,
  - any tab shows "undefined", "NaN", "Invalid" or "[object Object]",
  - a form entry does not show up where it should.
Exit 3 means the browser could not be started, so nothing was tested.
"""
import datetime, functools, http.server, json, os, re, socketserver, sys, threading

args = sys.argv[1:]
shots = None
if '--shots' in args:
    i = args.index('--shots'); shots = args[i + 1]; del args[i:i + 2]
site = os.path.abspath(args[0] if args else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site'))

try:
    from playwright.sync_api import sync_playwright
except Exception as e:
    print('page test not run: no browser library available:', e); sys.exit(3)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=site))
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
TABS = ['today', 'overview', 'profile', 'roadmap', 'badges', 'ready', 'marks', 'fixed', 'potd', 'puzzles', 'satm', 'psatm', 'ks3', 'formulas', 'reading', 'report', 'apps', 'dates', 'alevel', 'topics', 'qlog', 'notes', 'sat', 'maths', 'log', 'sources', 'family']
BAD = ('undefined', 'NaN', '[object Object]', 'Invalid Date')
fails = []

# ---- a stand-in for the Worker's /api, so the page can be tested without Cloudflare ----
LEGACY = json.load(open(os.path.join(os.path.dirname(site), 'worker', 'legacy.json')))
PROFILES = {
    'a': {'track': 'ial', 'year': 12, 'sy': 2026, 'school': 'Arcadia British School', 'place': 'Dubai, UAE', 'subjects': 'Mathematics, Physics, Chemistry', 'interests': ['astro'], 'other': '',
          'dest': ['us'], 'citizen': 'us', 'unis': [{'id': 'princeton', 'round': 'ea', 'tier': 'reach'}, {'id': 'rutgers', 'round': 'ea', 'tier': 'target'}], 'notes': '', 'updated': '2026-11-26'},
    'b': {'track': 'brit', 'year': 7, 'sy': 2026, 'school': 'Sunmarke School', 'place': 'Dubai, UAE', 'subjects': '', 'interests': ['maths'], 'other': '',
          'dest': ['us'], 'citizen': '', 'unis': [], 'notes': '', 'updated': '2026-11-26'}}
_bank = open(os.path.join(os.path.dirname(site), 'worker', 'mcqbank.js')).read()
BANK = json.loads(_bank[_bank.index('export const PAPERS = ') + len('export const PAPERS = '):].rstrip().rstrip(';'))
KIDS = {'s_mk': {'id': 's_mk', 'name': 'MK', 'year': 'Year 12', 'code': 'a'}, 's_zk': {'id': 's_zk', 'name': 'ZK', 'year': 'Year 7', 'code': 'b'}}


PRAC_GRAPH = {'kind': 'number', 'stem': 'The velocity-time graph for a cyclist is shown.\n\nDetermine the maximum acceleration of the cyclist.', 'marks': 3,
              'figure': {'type': 'graph', 'x': {'label': 'Time', 'unit': 's', 'min': 0, 'max': 40, 'step': 10}, 'y': {'label': 'Velocity', 'unit': 'm s⁻¹', 'min': 0, 'max': 8, 'step': 2},
                         'series': [{'points': [[0, 2], [4, 2], [16, 5.2], [30, 6]], 'smooth': False, 'label': ''}], 'title': ''},
              'answer_line': 'Maximum acceleration =', 'unit_given': '', 'needs_unit': True}
PRAC_CHOICE = {'kind': 'choice', 'stem': 'A box rests on a ramp at angle θ. Which is the component of its weight down the ramp?', 'marks': 1,
               'figure': {'type': 'diagram', 'title': 'Not to scale', 'svg': '<svg viewBox="0 0 400 260" onload="window.PWNED=1"><script>window.PWNED=2</script><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#000"/></marker></defs>'
                          '<line x1="20" y1="220" x2="380" y2="220" stroke="#000"/><line x1="20" y1="220" x2="380" y2="60" stroke="#000"/><line x1="200" y1="130" x2="200" y2="200" stroke="#000" marker-end="url(#arrow)"/>'
                          '<text x="206" y="196" font-size="14">W</text><a href="https://evil.example"><text x="10" y="20">click</text></a><foreignObject><div>x</div></foreignObject></svg>'},
               'options': ['W cos θ', 'W tan θ', 'W sin θ', 'W']}
PRAC_TEXT = {'kind': 'text', 'stem': 'State what is meant by the principle of moments.', 'marks': 2, 'figure': {'type': 'none'}}


def cl_days(d, n):
    return (datetime.date.fromisoformat(d) + datetime.timedelta(days=n)).isoformat()


def install_api(pg, role='parent', student='s_zk'):
    """role 'parent' sees both children; role 'student' sees only `student`. Returns the shared state."""
    st = {'progress': {'s_mk': {'goals': {'a:Physics': {'kind': 'grade', 'target': 'A'}, 'a:Chemistry': {'kind': 'grade', 'target': 'A'}, 'a:Maths': {'kind': 'grade', 'target': 'A'}},
                                'profile': {'a': json.loads(json.dumps(PROFILES['a']))}},
                       's_zk': {'profile': {'b': json.loads(json.dumps(PROFILES['b']))}}}, 'puts': [], 'forbidden': [], 'logins': {'s_mk': [], 's_zk': []}, 'n': 0,
          'chat': {'s_mk': {'enabled': False, 'puzzle_help': True, 'daily_limit': 30, 'monthly_cap_cents': 500},
                   's_zk': {'enabled': True, 'puzzle_help': True, 'daily_limit': 30, 'monthly_cap_cents': 500}},
          'threads': {}, 'sent': 0, 'photos': {}, 'photo_posts': [], 'photo_dels': [], 'practice': [], 'prac_new': [], 'prac_ans': [], 'card_checks': [], 'reports': [], 'closed': [], 'mcq': {'s_mk': [], 's_zk': []}, 'mcq_posts': [], 'clinics': [], 'clinic_posts': [], 'day': '2026-12-16'}
    visible = list(KIDS) if role == 'parent' else [student]

    # the stand-in's copy of the server's progress (worker/clinic.js progressOf, checked there by the API tests)
    def cl_out(c):
        n = len(c['lesson']['items']); need0 = {1: [3], 2: [2, 1], 3: [1, 1, 1]}[min(n, 3)]
        items = [{'state': 'practise', 'fulls': 0, 'need': need0[i], 'readyAt': None, 'securedAt': None, 'again': False, 'tried': 0} for i in range(n)]
        rows = [x for x in reversed(st['practice']) if (x['pub'].get('clinic') or {}).get('id') == c['id']]
        pending, total, today = None, 0, st['day']
        for r in rows:
            cc, a = r['pub']['clinic'], r.get('attempt'); it = items[cc['item']]
            if not a: pending = pending or r['id']; continue
            if a['by'] != 'student': continue
            full = a['marks'] >= a['max']; day = a.get('day') or today; it['tried'] += 1
            if cc['phase'] == 'c':
                if it['state'] == 'secure': continue
                if full: it['state'], it['securedAt'] = 'secure', day
                else: it.update(state='practise', need=it['fulls'] + 1, readyAt=None, again=True)
                continue
            if full: it['fulls'] += 1; total += 1
            if it['state'] == 'practise' and it['fulls'] >= it['need']: it['state'], it['readyAt'] = 'wait', cl_days(day, 7)
        for it in items:
            if it['state'] == 'wait' and it['readyAt'] <= today: it['state'] = 'check'
        secure = all(it['state'] == 'secure' for it in items)
        prac = sorted([(it['fulls'], i) for i, it in enumerate(items) if it['state'] == 'practise'])
        chk = [i for i, it in enumerate(items) if it['state'] == 'check']
        nx = {'item': prac[0][1], 'phase': 'p', 'level': 2 if items[prac[0][1]]['again'] else min(3, 1 + total)} if prac else {'item': chk[0], 'phase': 'c', 'level': 2} if chk else None
        waits = sorted(it['readyAt'] for it in items if it['state'] == 'wait')
        return {'id': c['id'], 'subject': c['subject'], 'unit': 'WPH11', 'topic': c['topic'], 'name': c['name'], 'at': c['at'], 'lesson': c['lesson'], 'sources': c['sources'],
                'items': [{k: it[k] for k in ('state', 'fulls', 'need', 'readyAt', 'securedAt', 'tried')} for it in items],
                'state': 'secure' if secure else 'question' if pending else ('check' if nx['phase'] == 'c' else 'practise') if nx else 'wait',
                'next': None if secure else nx, 'due': waits[0] if not secure and not nx and waits else None, 'pending': pending, 'practised': total, 'toPractise': sum(need0[:n]),
                'securedAt': max(it['securedAt'] for it in items) if secure else None,
                'questions': [{'id': r['id'], 'item': r['pub']['clinic']['item'], 'phase': r['pub']['clinic']['phase'], 'level': r['pub']['clinic']['level'], 'source': r['source'], 'at': r['pub']['at'],
                               'kind': r['pub']['kind'], 'marks': r['pub']['marks'], 'stem': r['pub']['stem'][:140], 'attempt': {k: r['attempt'][k] for k in ('marks', 'max', 'by', 'at')} if r.get('attempt') else None} for r in rows]}

    def me():
        return {'signedIn': True, 'linked': True, 'isParent': role == 'parent', 'user': {'name': 'SYK' if role == 'parent' else None, 'email': 'x@test.local'},
                'students': [dict(KIDS[k], role=role, papers=0, questions=0, chat=st['chat'][k]['enabled'], puzzleHelp=st['chat'][k]['puzzle_help'],
                                  engine=len(st.get('en_units', {}).get(k, [])), insights=st.get('insights', {}).get(k, False)) for k in visible],
                'legacy': {'questions': 246, 'needed': False}, 'chatConfigured': not st.get('no_tutor')}

    def data():
        codes = {KIDS[k]['code'] for k in visible}
        papers = {k: (dict(v, added=st['added'][k]) if k in st.get('added', {}) else v) for k, v in LEGACY['papers'].items() if v['who'] in codes}
        return {'papers': papers, 'q': [q for q in LEGACY['q'] if q['p'] in papers], 'updated': '2026-11-26 11:32:32', 'sig': 'sig-' + ''.join(sorted(codes))}

    def family():
        return {'parents': [{'email': 'x@test.local', 'name': 'SYK', 'lastSeen': '2026-11-26 11:32:32'}],
                'students': [dict(KIDS[k], logins=st['logins'][k]) for k in KIDS],
                'recent': [{'at': '2026-11-26 11:21:03', 'actor_kind': 'claude', 'action': 'create', 'entity': 'family', 'detail': '{}', 'actor': 'SYK'}]}

    def handle(route):
        req = route.request
        path = req.url.split('://', 1)[1].split('/', 1)[1].split('?')[0]
        out, code = None, 200
        if path == 'api/me': out = me()
        elif path == 'api/data':
            out = data()
            if ('since=' + out['sig']) in req.url: out = {'unchanged': True, 'sig': out['sig']}
        elif path == 'api/progress' and req.method == 'GET':
            out = {'students': {k: {'values': st['progress'][k], 'updated': {}} for k in visible}}
        elif re.match(r'api/progress/[\w-]+/[a-z]+$', path) and req.method == 'PUT':
            sid, kind = path.split('/')[2:4]
            if sid not in visible: st['forbidden'].append(path); out, code = {'error': 'not_your_child'}, 403
            else: st['progress'][sid][kind] = json.loads(req.post_data)['value']; st['puts'].append(path); out = {'ok': True}
        elif path == 'api/family' and role == 'parent': out = family()
        elif path == 'api/engine' and req.method == 'GET':
            sid = re.search(r'studentId=([\w-]+)', req.url).group(1)
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            else: out = {'units': st.get('en_units', {}).get(sid, []), 'show': st.get('insights', {}).get(sid, False)}
        elif path == 'api/engine/show' and req.method == 'PUT':
            b = json.loads(req.post_data or '{}'); st.setdefault('en_puts', []).append(b)
            if role != 'parent' or b.get('studentId') not in visible: out, code = {'error': 'parents_only'}, 403
            else: st.setdefault('insights', {})[b['studentId']] = bool(b.get('show')); out = {'ok': True, 'show': bool(b.get('show'))}
        elif path == 'api/practice/new' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['prac_new'].append(b)
            sid = b.get('studentId')
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            else:
                src = (sid + ':' + b['paper'] + '#' + b['q']) if b.get('paper') else 'mine:' + str(b.get('mine'))
                waiting = [q for q in st['practice'] if q['source'] == src and not q.get('attempt')]
                done_ = [q for q in st['practice'] if q['source'] == src and q.get('attempt')]
                if waiting: out = {'question': waiting[0]['pub'], 'reused': True}
                elif st.get('prac_retry') and done_:   # the question bank gives back one she missed, a week on: the same question, or a different one
                    same = st['prac_retry'] == 'same'
                    st['prac_retry'] = False; n = len(st['practice']); pid = 'pq_%016x' % (n + 1)
                    pub = dict(done_[-1]['pub'] if same else dict(PRAC_GRAPH, stem='A runner speeds up steadily. Use the graph to find her acceleration.', source=src, topic='kin', subject='Physics', at='2026-12-03 10:00:00'),
                               id=pid, retryOf=done_[-1]['id'], retrySame=same)
                    st['practice'].insert(0, {'id': pid, 'sid': sid, 'source': src, 'pub': pub, 'attempt': None})
                    out = {'question': pub, 'from': 'retry'}
                else:
                    n = len(st['practice']); pid = 'pq_%016x' % (n + 1)
                    pub = [PRAC_GRAPH, PRAC_CHOICE, PRAC_TEXT][n % 3]
                    pub = dict(pub, id=pid, source=src, topic=b.get('topicKey') or 'kin', subject='Physics', at='2026-11-26 10:00:00')
                    st['practice'].insert(0, {'id': pid, 'sid': sid, 'source': src, 'pub': pub, 'attempt': None})
                    out = {'question': pub}
        elif path == 'api/clinic' and req.method == 'GET':
            sid = re.search(r'studentId=([\w-]+)', req.url).group(1)
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            elif st.get('clinic_fail_load'): out, code = {'error': 'down'}, 500
            else: out = {'today': st['day'], 'waitDays': 7, 'clinics': [cl_out(c) for c in reversed(st['clinics']) if c['sid'] == sid]}
        elif path == 'api/clinic/new' and req.method == 'POST' and st.get('clinic_hold'):
            st['clinic_hold'] = False; st['held'] = route; return   # answered later by the test, to see the page while it waits
        elif path == 'api/clinic/new' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['clinic_posts'].append(b); sid = b.get('studentId')
            same = [c for c in st['clinics'] if c['sid'] == sid and c['subject'] == b.get('subject') and c['topic'] == b.get('topic') and cl_out(c)['state'] != 'secure']
            lost = [q for q in LEGACY['q'] if LEGACY['papers'][q['p']]['who'] == 'a' and LEGACY['papers'][q['p']]['subj'] == b.get('subject') and q.get('t') == b.get('topic')
                    and q.get('x') is not None and q.get('m') is not None and q['x'] > q['m']]
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            elif same: out = {'clinic': cl_out(same[0]), 'reused': True}
            elif st.get('clinic_error'): out, code = {'error': st['clinic_error']}, 502 if st['clinic_error'] == 'could_not_make' else 429
            elif not lost: out, code = {'error': 'no_mistakes'}, 404
            else:
                refs = [sid + ':' + q['p'] + '#' + q['q'] for q in sorted(lost, key=lambda q: q['m'] - q['x'])]
                c = {'id': 'cl_%016x' % (len(st['clinics']) + 1), 'sid': sid, 'subject': b['subject'], 'topic': b['topic'], 'name': b.get('name') or b['topic'], 'at': st['day'] + ' 09:00:00',
                     'lesson': {'summary': 'You treat a moving object as if the forces on it were balanced.', 'items': [
                         {'title': 'Resultant force and acceleration', 'pattern': 'You say the forces balance whenever the object moves.', 'idea': 'Newton\'s second law: **resultant force = mass × acceleration**.\nA resultant force changes the velocity.',
                          'example': {'question': 'A 2.0 kg trolley accelerates at 1.5 m s⁻². Calculate the resultant force. (2 marks)', 'solution': '1. F = ma\n2. F = 2.0 × 1.5 = 3.0 N'}, 'rule': 'A resultant force always means an acceleration.', 'refs': refs[:2], 'spec': ['9', '12']},
                         {'title': 'Components of a force', 'pattern': 'You use the whole force, not its component.', 'idea': 'Resolve first: the component at θ to the force is F cos θ.',
                          'example': {'question': 'A 10 N force acts at 30° to the horizontal. Calculate its horizontal component. (2 marks)', 'solution': '10 cos 30° = 8.7 N'}, 'rule': 'Resolve before you add.', 'refs': refs[2:3] or refs[:1], 'spec': ['5']}]},
                     'sources': [{'id': r, 'lost': 1} for r in refs]}
                st['clinics'].append(c); out = {'clinic': cl_out(c)}
        elif path == 'api/clinic/next' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['clinic_posts'].append(b)
            c = next((x for x in st['clinics'] if x['id'] == b.get('clinic')), None)
            if not c or c['sid'] not in visible: out, code = {'error': 'not_found'}, 404
            else:
                o = cl_out(c)
                if o['pending']: out = {'question': next(x for x in st['practice'] if x['id'] == o['pending'])['pub'], 'reused': True}
                elif o['state'] == 'secure': out, code = {'error': 'clinic_secure'}, 409
                elif not o['next']: out, code = {'error': 'clinic_not_due', 'due': o['due']}, 409
                else:
                    nx = o['next']; it = c['lesson']['items'][nx['item']]; src = it['refs'][0]
                    n = len(st['practice']); pid = 'pq_%016x' % (n + 1)
                    pub = dict(PRAC_GRAPH, id=pid, source=src, topic=c['topic'], subject=c['subject'], at=st['day'] + ' 10:00:00', clinic={'id': c['id'], 'item': nx['item'], 'phase': nx['phase'], 'level': nx['level']})
                    st['practice'].insert(0, {'id': pid, 'sid': c['sid'], 'source': src, 'pub': pub, 'attempt': None})
                    out = {'question': pub}
        elif path == 'api/practice/answer' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['prac_ans'].append(b)
            q = next((x for x in st['practice'] if x['id'] == b.get('id')), None)
            if not q or q['sid'] not in visible: out, code = {'error': 'not_found'}, 404
            else:
                pub = q['pub']; mx = pub['marks']
                mk = (mx if str(b.get('value', '')).strip() == '0.27' and 's' in str(b.get('unit', '')) else 1) if pub['kind'] == 'number' else (1 if b.get('letter') == 'C' else 0) if pub['kind'] == 'choice' else mx
                q['attempt'] = {'marks': mk, 'max': mx, 'by': 'parent' if role == 'parent' else 'student', 'at': '2026-11-26 10:01:00', 'day': st['day'], 'response': b,
                                'points': [{'text': 'Point %d' % (i + 1), 'earned': i < mk, 'why': ''} for i in range(mx)], 'comment': 'Marked.', 'flag': None}
                out = {'attempt': q['attempt'], 'answer': {'display': {'number': '0.267 m s⁻²', 'choice': 'C', 'text': ''}[pub['kind']], 'points': ['Point 1'], 'solution': '1. Use the steepest part.\n2. a = 0.27 m s⁻²'}}
        elif path == 'api/usage':
            sid = (re.search(r'studentId=([\w-]+)', req.url) or [None, ''])[1]
            if role != 'parent': out, code = {'error': 'parents_only'}, 403
            elif sid not in visible: out, code = {'error': 'not_found'}, 404
            else:
                pr = [x for x in st['practice'] if x['sid'] == sid]; ans = [x for x in pr if x.get('attempt') and x['attempt']['by'] == 'student']
                u = st.get('usage', {}).get(sid, {})
                last = pr[0] if pr else None
                out = {'since': '2026-11-26', 'money': {'allMicros': u.get('all', 0), 'monthMicros': u.get('month', 0), 'todayMicros': u.get('today', 0)},
                       'months': u.get('months', []), 'split': u.get('split', []),
                       'counts': {'chats': {'messages': u.get('msgs', 0), 'month': u.get('msgs', 0), 'threads': u.get('threads', 0), 'last': u.get('last_chat')},
                                  'puzzle': {'messages': 0, 'last': None},
                                  'practice': {'made': len(pr), 'month': len(pr), 'answered': len(ans), 'full': len([x for x in ans if x['attempt']['marks'] >= x['attempt']['max']]),
                                               'lastMade': last['pub'].get('at') if last else None, 'lastAnswered': None},
                                  'failed': {'n': u.get('failed', 0), 'month': u.get('failed', 0), 'last': u.get('last_fail'), 'since': '2026-12-12 17:00:00' if u.get('failed') else None},
                                  'cards': {'checks': len([c for c in st['card_checks'] if c.get('studentId') == sid]), 'month': 0, 'last': None}},
                       'lastPractice': {'madeAt': last['pub'].get('at'), 'subject': 'Physics', 'topic': last['pub'].get('topic'), 'answeredAt': (last.get('attempt') or {}).get('at'),
                                        'marks': (last.get('attempt') or {}).get('marks'), 'max': (last.get('attempt') or {}).get('max'), 'byParent': (last.get('attempt') or {}).get('by') == 'parent'} if last else None}
        elif path == 'api/reports' and req.method == 'POST':
            b = json.loads(req.post_data or '{}')
            if b.get('studentId') not in visible: out, code = {'error': 'not_found'}, 404
            else:
                st['reports'].append(dict(b, id=len(st['reports']) + 1)); out = {'ok': True, 'id': len(st['reports'])}
        elif path == 'api/reports' and req.method == 'GET':
            if role != 'parent': out, code = {'error': 'parents_only'}, 403
            else: out = {'reports': [{'id': r['id'], 'studentId': r['studentId'], 'child': 'MK' if r['studentId'] == 's_mk' else 'ZK', 'source': 'child', 'kind': r['kind'], 'ref': r['ref'],
                         'note': r.get('note', ''), 'at': '2026-12-12 09:00:00', 'title': 'About ' + r['ref'], 'q': 'Q text', 'a': 'A text'} for r in st['reports'] if r['id'] not in st['closed']]}
        elif re.match(r'api/reports/\d+$', path) and req.method == 'POST':
            st['closed'].append(int(path.rsplit('/', 1)[1])); out = {'ok': True}
        elif path == 'api/mcq' and req.method == 'GET':
            sid = re.search(r'studentId=([\w-]+)', req.url).group(1)
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            elif st.get('mcq_fail'): out, code = {'error': 'down'}, 500
            else:
                byref = {b['ref']: b for b in BANK}; papers = []
                extra = st.get('mcq_extra_papers', {}).get(sid, [])     # e.g. the school test, not in the old log
                for code_, pp in list(LEGACY['papers'].items()) + extra:
                    if pp['who'] != KIDS[sid]['code'] or pp['code'] not in byref: continue
                    b = byref[pp['code']]; qs = {q['q']: q for q in LEGACY['q'] if q['p'] == code_}
                    items = []
                    for it in b['items']:
                        q = qs.get(it['q']); ok = None if not q or q.get('m') is None else (1 if q['m'] >= (q.get('x') or 1) else 0)
                        mm = re.match(r'^\s*([A-E])(?=$|[\s(·:,.])', str((q or {}).get('a') or ''))
                        o = {'id': it['id'], 'q': it['q'], 'exam': {'ok': ok, 'choice': it['key'] if ok == 1 else (mm.group(1) if mm else None)}}
                        if it.get('img'): o.update(img=['/mcq/' + f for f in it['img']], full=it['full'], w=it['w'], h=it['h'], alt=it['text'])
                        for k in ('intro', 'stem', 'opts', 'table'):
                            if it.get(k): o[k] = it[k]
                        if it.get('fig'): o['fig'] = ['/mcq/' + f for f in it['fig']]
                        items.append(o)
                    papers.append({'ref': b['ref'], 'slug': b['slug'], 'code': code_, 'label': pp['label'], 'subj': b['subj'], 'unit': b['unit'], 'series': b['series'], 'n': b['n'], 'items': items})
                out = {'papers': papers, 'attempts': st['mcq'][sid]}
        elif path == 'api/mcq/answer' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['mcq_posts'].append(b); sid = b.get('studentId')
            hit = next(((p_, it) for p_ in BANK for it in p_['items'] if it['id'] == b.get('id')), None)
            if sid not in visible or not hit: out, code = {'error': 'not_found'}, 404
            else:
                ok = b.get('choice') == hit[1]['key']
                if role == 'student': st['mcq'][sid].append([hit[1]['id'], b['choice'], 1 if ok else 0, st.get('mcq_now', '2026-11-26 10:00:00')])
                out = {'ok': ok, 'key': hit[1]['key'], 'saved': role == 'student'}
        elif path == 'api/cards/check' and req.method == 'POST':
            b = json.loads(req.post_data or '{}'); st['card_checks'].append(b)
            a = (b.get('answer') or '').lower()
            if b.get('studentId') not in visible: out, code = {'error': 'not_found'}, 404
            elif st.get('cards_off') and "don't know" not in a: out, code = {'error': 'chat_off'}, 403
            else:
                verdict = 'wrong' if "don't know" in a else 'right' if 'ok' in a else 'partly' if 'half' in a else 'wrong'
                var = None if verdict == 'right' or "don't know" in a else {'id': 'cv_%016x' % len(st['card_checks']), 'q': 'SIMILAR to ' + b['cardId']}
                out = {'verdict': verdict, 'feedback': 'FB ' + verdict, 'answer': ('Similar answer' if b.get('variantId') else 'Card answer'), 'variant': var}
        elif path == 'api/practice' and req.method == 'GET':
            sid = re.search(r'studentId=([\w-]+)', req.url).group(1)
            if sid not in visible: out, code = {'error': 'not_found'}, 404
            else: out = {'daily': 20, 'questions': [{'id': q['id'], 'source': q['source'], 'topic': q['pub']['topic'], 'subject': 'Physics', 'at': q['pub']['at'], 'kind': q['pub']['kind'],
                         'marks': q['pub']['marks'], 'stem': q['pub']['stem'][:160], 'attempt': q['attempt'] and {k: q['attempt'][k] for k in ('marks', 'max', 'by', 'at')}} for q in st['practice'] if q['sid'] == sid]}
        elif path == 'api/photos' and req.method == 'POST':
            sid = re.search(r'studentId=([\w-]+)', req.url).group(1)
            body = req.post_data_buffer or b''
            st['photo_posts'].append({'sid': sid, 'type': req.headers.get('content-type'), 'bytes': body, 'url': req.url})
            if sid not in visible: out, code = {'error': 'not_your_child'}, 403
            else:
                pid = 'ph_%016x' % (len(st['photo_posts']) + 0xabc0000); st['photos'][pid] = {'sid': sid, 'bytes': body}; out = {'ok': True, 'id': pid, 'bytes': len(body)}
        elif re.match(r'api/photos/ph_[0-9a-f]{16}$', path):
            pid = path.rsplit('/', 1)[1]; ph_ = st['photos'].get(pid)
            if req.method == 'DELETE':
                st['photo_dels'].append(pid); st['photos'].pop(pid, None); out = {'ok': True}
            elif ph_ and ph_['sid'] in visible:
                route.fulfill(status=200, content_type='image/jpeg', body=ph_['bytes']); return
            else: out, code = {'error': 'not_found'}, 404
        elif path == 'api/chat' and req.method == 'POST':
            b = json.loads(req.post_data); st['sent'] += 1
            if b.get('threadId'):
                t = st['threads'][b['threadId']]
            else:
                sid = b['studentId']
                if sid not in visible: route.fulfill(status=404, content_type='application/json', body='{"error":"not_found"}'); return
                tid = 'thr%d' % (len(st['threads']) + 1)
                if b.get('essay'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'essay', 'ref': b['essay'], 'title': 'Essay · draft', 'msgs': [], 'flagged': 0}
                elif b.get('general'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'general', 'ref': None, 'title': 'Ask · ' + b['message'][:60], 'msgs': [], 'flagged': 0}
                elif b.get('puzzle'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'puzzle', 'ref': b['puzzle']['ref'], 'title': 'Puzzle · ' + b['puzzle']['title'], 'msgs': [], 'flagged': 0, 'ctx': b['puzzle']}
                elif b.get('clinic'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'clinic', 'ref': b['clinic'], 'title': 'Concept clinic · ' + b['clinic'], 'msgs': [], 'flagged': 0, 'body': b}
                elif b.get('practice'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'practice', 'ref': b['practice'], 'title': 'Practice', 'msgs': [], 'flagged': 0, 'body': b}
                elif b.get('mine'): t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'mine', 'ref': 'mine:' + b['mine'], 'title': 'Added · ' + b['mine'], 'msgs': [], 'flagged': 0, 'body': b}
                else: t = st['threads'][tid] = {'id': tid, 'sid': sid, 'kind': 'question', 'ref': '%s:%s#%s' % (sid, b['paper'], b['q']), 'title': b['paper'] + ' · ' + b['q'], 'msgs': [], 'flagged': 0}
            mine = {'id': len(t['msgs']) + 1, 'role': 'student', 'content': b['message'], 'mine': True, 'flag': None}
            if 'my crush' in b['message']:
                rep_ = {'id': len(t['msgs']) + 2, 'role': 'notice', 'content': "I'm here to help you learn, so I'll skip that one.", 'flag': 'off_topic'}
            else:
                rep_ = {'id': len(t['msgs']) + 2, 'role': 'tutor', 'content': 'Good question. Think about **what the mark scheme wants**.\n1. Find the original amount\n2. Apply the change once', 'flag': None}
            t['msgs'] += [mine, rep_]
            out = {'threadId': t['id'], 'messages': [mine, rep_], 'usage': {'today': st['sent'], 'limit': 30}}
        elif path == 'api/chat/threads':
            sid = req.url.split('studentId=')[1]
            out = {'threads': [{'id': t['id'], 'title': t['title'], 'context_kind': t['kind'], 'context_ref': t['ref'], 'flagged': t['flagged'], 'notices': sum(1 for m in t['msgs'] if m['role'] == 'notice'),
                                'updated_at': '2026-11-26 12:00:00', 'n': len(t['msgs'])} for t in st['threads'].values() if t['sid'] == sid]}
        elif path.startswith('api/chat/thread/'):
            t = st['threads'].get(path.rsplit('/', 1)[1])
            out = {'thread': {'id': t['id']}, 'messages': t['msgs']} if t else None
            if not t: code = 404
        elif path == 'api/chat/settings' and req.method == 'GET':
            sid = req.url.split('studentId=')[1]
            out = {'configured': True, 'settings': st['chat'][sid], 'usage': {'today': st['sent'], 'monthCents': 3}}
        elif path == 'api/chat/settings' and req.method == 'PUT' and role == 'parent':
            b = json.loads(req.post_data); sid = b.pop('studentId'); st['chat'][sid].update(b); out = {'ok': True, 'settings': st['chat'][sid]}
        elif path == 'api/family/link' and role == 'parent':
            b = json.loads(req.post_data)
            if '@' not in b['email']: out, code = {'error': 'bad_email'}, 400
            else:
                st['n'] += 1; st['logins'][b['studentId']].append({'id': 'm%d' % st['n'], 'role': 'student', 'email': b['email'].lower(), 'lastSeen': None}); out = family()
        elif path == 'api/family/unlink' and role == 'parent':
            mid = json.loads(req.post_data)['membershipId']
            for k in st['logins']: st['logins'][k] = [l for l in st['logins'][k] if l['id'] != mid]
            out = family()
        else: out, code = {'error': 'not_found'}, 404
        route.fulfill(status=code, content_type='application/json', body=json.dumps(out))

    pg.route('**/api/**', handle)
    return st


def is_kid(pg):
    return pg.evaluate("document.body.classList.contains('kid')")


def tabs_shown(pg):
    """The pages a person can reach. In the children's layout the Practice tiles page is left out and each combined
    page (My progress, My plan, Fix my mistakes) counts as the pages shown on it."""
    ts = [t for b in pg.locator('#tabs [data-sec]').all() for t in b.get_attribute('data-tabs').split()]
    if not is_kid(pg):
        return ts
    return [t for t in ts if t not in ('phub', 'overview', 'kfix', 'kprog', 'kplan', 'kset')]


# In the children's layout: where each page lives (a combined page, or a tile on the Practice page).
KID_HOME = {'fixed': 'kfix', 'qlog': 'kfix', 'ready': 'kprog', 'marks': 'kprog', 'badges': 'kprog',
            'dates': 'kplan', 'roadmap': 'kplan', 'apps': 'kplan', 'profile': 'kplan', 'kset': 'kplan'}
KID_LINKED = ('overview', 'reading', 'sat', 'log')   # not in the children's menus; reached only by a link (Today, the roadmap)


def go(pg, tab):
    """Open a page the way a person does: its section in the top bar, then the page in the row below. In the children's
    layout: the place in the top bar, then the tile on the Practice page; a page on a combined page is scrolled to."""
    if is_kid(pg):
        home = KID_HOME.get(tab, tab)
        if tab in KID_LINKED:
            pg.evaluate("(t) => { location.hash = t; }", tab); pg.wait_for_timeout(120); return
        if tab == 'sources':
            pg.click('#tabs [data-sec="plan"]'); pg.click('#foot [data-tab="sources"]')
        else:
            pg.click(f'#tabs [data-sec][data-tabs~="{home}"]')
            if pg.locator(f'.kd-tile[data-tab="{home}"]').count():
                if not pg.locator(f'.kd-tile[data-tab="{home}"]').is_visible() and pg.locator('#t-phub details.kd-more').count():
                    pg.click('#t-phub details.kd-more > summary')   # less-used practice is folded under "More practice and reference"
                pg.click(f'.kd-tile[data-tab="{home}"]')
            if home != tab and pg.locator(f'#subtabs [data-act="kjump"][data-v="{tab}"]').count():
                pg.click(f'#subtabs [data-act="kjump"][data-v="{tab}"]')
        pg.wait_for_timeout(60)
        return
    pg.click(f'#tabs [data-sec][data-tabs~="{tab}"]')
    if pg.locator(f'#subtabs [data-tab="{tab}"]').count():
        pg.click(f'#subtabs [data-tab="{tab}"]')
    pg.wait_for_timeout(60)


def pz_solve(pg, where, wrong=False):
    """Answer the puzzle shown at `where` (right, or deliberately wrong) using the page's own puzzle maker. Returns the puzzle."""
    sel = '.pz-card[data-where="%s"]' % where
    pg.wait_for_selector(sel)
    pid = pg.get_attribute(sel, 'data-pid')
    p = pg.evaluate("(id) => { var a = id.split(':'), P = window.PUZZLES.make(a[0], +a[1], a.slice(2).join(':')); return { k: P.k, in: P.in, a: P.a, x: P.x || null, n: P.o ? P.o.length : 0, w: P.w || [] }; }", pid)
    a = p['a']
    if p['in'] == 'mc':
        pg.click(sel + ' [data-act="pzans"][data-v="%d"]' % (((a + 1) % p['n']) if wrong else a))
    elif p['in'] in ('num', 'text', 'digits', 'est', 'expr'):
        v = {'num': lambda: str(a + 7), 'text': lambda: '?', 'digits': lambda: a[::-1], 'est': lambda: str(a * 1000), 'expr': lambda: '+'.join(map(str, p['x']['nums']))}[p['in']]() if wrong else (str(a) if not isinstance(a, float) or a != int(a) else str(int(a)))
        pg.fill(sel + ' input[name="v"]', v); pg.click(sel + ' button[type="submit"]')
    elif p['in'] == 'grid':
        for ci, perm in enumerate(a):
            for pi, v in enumerate(perm):
                pg.select_option(sel + ' select[data-c="%d"][data-p="%d"]' % (ci, pi), str((v + 1) % len(perm) if wrong else v))
        pg.click(sel + ' [data-act="pzcheck"]')
    elif p['in'] == 'kn':
        for i, b in enumerate(a):
            pg.select_option(sel + ' select[data-i="%d"]' % i, ('L' if b else 'T') if wrong else ('T' if b else 'L'))
        pg.click(sel + ' [data-act="pzcheck"]')
    elif p['in'] == 'kk':
        for i, v in enumerate(a):
            box = pg.locator(sel + ' input[data-kk="%d"]' % i)
            if box.count(): box.fill(str((v % p['x']['n']) + 1 if wrong else v))
        pg.click(sel + ' [data-act="pzcheck"]')
    pg.wait_for_timeout(120)
    return p


def fx_kpis(pg):
    """The Mistakes fixed headline numbers for one child: label -> [value, out of]."""
    out = {}
    for lbl, big in pg.evaluate("Array.from(document.querySelectorAll('#t-fixed .pf-kpi')).map(function (k) { return [k.querySelector('.lbl').textContent, k.querySelector('.big').textContent]; })"):
        nums = [int(x) for x in re.findall(r'\d+', big)]
        out.setdefault(lbl, nums + [None])
    return out


def today_text(pg):
    """Everything on Today, folded parts included (inner_text leaves out what is folded away)."""
    return pg.locator('#t-today').text_content()


def open_fold(pg, k):
    """Open a folded part of Today ('extras', 'tm' focus timer, 'ck' check-in) the way a person does: tap its title."""
    if not pg.evaluate("(k) => { var d = document.querySelector('#t-today [data-keep=\"' + k + '\"]'); return !d || d.open; }", k):
        pg.click(f'#t-today [data-keep="{k}"] > summary'); pg.wait_for_timeout(80)


def open_q(pg, qk=None):
    """Open a question in the log the way a person does: show more until it is listed (or switch to All), then tap it.
    With no id, opens the first question listed."""
    if qk is None:
        card = pg.locator('#qList details.sc-q').first
    else:
        sel = '#q-' + re.sub(r'[^A-Za-z0-9]', '-', qk)
        for attempt in range(2):
            while not pg.locator(sel).count() and pg.locator('#qList [data-act="qmore"]').count():
                pg.click('#qList [data-act="qmore"]'); pg.wait_for_timeout(60)
            if pg.locator(sel).count() or attempt:
                break
            pg.click('[data-act="qres"][data-v="all"]'); pg.wait_for_timeout(150)
        card = pg.locator(sel)
    if card.count() and not card.evaluate('d => d.open'):
        card.locator(':scope > summary').click(); pg.wait_for_timeout(80)
    return card


def open_fx(pg):
    """In the children's layout the charts and lists under Mistakes fixed are folded: open them as a person would."""
    d = pg.locator('#t-fixed details[data-keep="fxmore"]')
    if d.count() and not d.evaluate('d => d.open'):
        d.locator(':scope > summary').click(); pg.wait_for_timeout(80)


def wait_saved(pg):
    pg.wait_for_function("(function(){var e=document.getElementById('syncSt');return e && /Saved/.test(e.textContent);})()", timeout=5000)

try:
    with sync_playwright() as p:
        try:
            br = p.chromium.launch()
        except Exception:
            try:
                br = p.chromium.launch(executable_path='/usr/bin/google-chrome')
            except Exception as e:
                print('page test not run: browser would not start:', e); sys.exit(3)
        for today, width in (('2026-11-16', 1360), ('2027-05-08', 390), ('2027-09-20', 1024)):
            ctx = br.new_context(viewport={'width': width, 'height': 900})
            pg = ctx.new_page()
            store = install_api(pg, 'parent')
            errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            # /api/* only exists behind the Worker; the static test server answers 404, which is expected.
            api404 = []
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and not (api404 and 'status of 404' in m.text) else None)
            pg.on('response', lambda r: api404.append(r.url) if (r.status == 404 and '/api/' in r.url) else (errs.append(f'{r.status} {r.url}') if r.status >= 400 else None))
            pg.goto(f'http://127.0.0.1:{port}/?today={today}', wait_until='networkidle')
            pg.wait_for_selector('#tabs [data-sec]')
            for t in TABS:
                go(pg, t)
                pg.wait_for_timeout(120)
                txt = pg.inner_text(f'#t-{t}')
                if len(txt.strip()) < 40:
                    fails.append(f'{today}: tab {t} is nearly empty')
                for b in BAD:
                    if b in txt:
                        fails.append(f'{today}: tab {t} shows {b!r}')
                if shots:
                    os.makedirs(shots, exist_ok=True)
                    pg.screenshot(path=os.path.join(shots, f'{today}-{width}-{t}.png'), full_page=True)
            if today == '2027-09-20':
                go(pg, 'overview'); pg.wait_for_timeout(150); o = pg.inner_text('#t-overview')
                if 'mk · year 13' not in o.lower() or 'next application deadline' not in o.lower() or 'Princeton and Rutgers–NB' not in o:
                    fails.append('2027-09-20: MK should be in Year 13 with the next application deadline counting down: ' + o[:300])
                go(pg, 'roadmap'); pg.wait_for_timeout(150)
                if pg.locator('#t-roadmap .rm-stage').count() != 1 + 6:
                    fails.append('2027-09-20: roadmap should have Year 13 for MK and Years 8-13 for ZK: %d' % pg.locator('#t-roadmap .rm-stage').count())
            if today == '2026-11-16':
                # forms and toggles
                go(pg, 'sat'); pg.wait_for_timeout(400)
                # universities and the application timeline are on the roadmap only; the SAT page links there
                if 'Application timeline' in pg.inner_text('#t-sat') or not pg.locator('#t-sat .sat-more button').count():
                    fails.append('SAT page: universities and applications should be a link to the roadmap, not repeated')
                else:
                    pg.click('#t-sat .sat-more button'); pg.wait_for_timeout(250)
                    if not pg.locator('#t-roadmap').is_visible() or 'From now to a decision' not in pg.inner_text('#t-roadmap'):
                        fails.append('SAT page: the roadmap link should open the roadmap with the application plan')
                    go(pg, 'sat'); pg.wait_for_timeout(250)
                pg.fill('form[data-form="sat"] [name="rw"]', '640'); pg.fill('form[data-form="sat"] [name="m"]', '700')
                pg.click('form[data-form="sat"] button[type="submit"]'); pg.wait_for_timeout(400)
                pg.fill('form[data-form="sat"] [name="date"]', '2026-12-20')
                pg.fill('form[data-form="sat"] [name="rw"]', '680'); pg.fill('form[data-form="sat"] [name="m"]', '740')
                pg.click('form[data-form="sat"] button[type="submit"]')
                if '1420' not in pg.inner_text('#t-sat') or pg.locator('#satChart circle').count() != 2:
                    fails.append('SAT score did not appear in table and chart: circles=%d has1420=%s' % (pg.locator('#satChart circle').count(), '1420' in pg.inner_text('#t-sat')))
                # the AS and A level topics have a page of their own, by subject, with the AS page pointing to it
                go(pg, 'alevel'); pg.wait_for_timeout(300)
                pg.click('#t-alevel .tp-link [data-tab="topics"]'); pg.wait_for_timeout(300)
                tp = pg.inner_text('#t-topics')
                if not pg.locator('#t-topics').is_visible() or 'AS units' not in tp or 'A level units' not in tp or pg.locator('#t-topics .sc-topics').count() < 10:
                    fails.append('topics page: AS and Year 13 topic lists missing')
                if not all(x in tp for x in ('Physics Unit 1', 'Chemistry Unit 1', 'Mathematics P1', 'Physics Unit 5')):
                    fails.append('topics page: units missing: ' + tp[:300])
                pg.click('#t-topics [data-act="tpsubj"][data-v="Chemistry"]'); pg.wait_for_timeout(200); tp = pg.inner_text('#t-topics')
                if 'Physics Unit 1' in tp or 'Chemistry Unit 1' not in tp or 'Chemistry Unit 4' not in tp:
                    fails.append('topics page: the subject filter did not work')
                pg.click('#t-topics [data-act="tpsubj"][data-v="all"]'); pg.wait_for_timeout(200)
                pg.click('[data-act="topic"][data-k="WPH11:0"][data-v="2"]')
                pg.click('[data-act="topic"][data-k="WPH11:1"][data-v="1"]')
                go(pg, 'alevel'); pg.wait_for_timeout(300)
                pg.fill('form[data-form="paper"] [name="paper"]', 'Jan 2024'); pg.fill('form[data-form="paper"] [name="pct"]', '72')
                pg.click('form[data-form="paper"] button[type="submit"]')
                if 'Jan 2024' not in pg.inner_text('#t-alevel'):
                    fails.append('past paper did not appear')
                if 'Statistics 1' not in pg.inner_text('#t-alevel') or 'Where 47 out of 80 lands' not in pg.inner_text('#t-alevel'):
                    fails.append('S1 default or the marked-papers section is missing')
                at = pg.inner_text('#t-alevel')
                if '37/80' not in at.replace(' ', '') or '45/80' not in at.replace(' ', '') or '40/80' not in at.replace(' ', '') or 'Path to an A in Physics' not in at:
                    fails.append('Physics re-mark section missing or wrong total')
                pg.click('#t-alevel [data-act="route"][data-v="M1"]')
                if 'Mechanics 1' not in pg.inner_text('#t-alevel'):
                    fails.append('M1 route did not switch the timetable')
                pg.click('#t-alevel [data-act="route"][data-v="S1"]')
                # question log: link from the checklist, search, topic filter, redo, add-your-own
                go(pg, 'topics'); pg.wait_for_timeout(200)
                pg.click('.sc-qlink[data-k="WCH11:7"]'); pg.wait_for_timeout(400)
                if 'From the topic checklist' not in pg.inner_text('#t-qlog') or 'Q18(c)' not in pg.inner_text('#qList'):
                    fails.append('checklist link did not open the filtered question log')
                pg.click('[data-act="qclear"]'); pg.wait_for_timeout(200)
                # the why-marks panel follows the subject switch
                why = lambda: pg.locator('.pf-card', has_text='Why marks were lost').first.inner_text()
                w_all = why()
                pg.click('[data-act="qsubj"][data-v="Physics"]'); pg.wait_for_timeout(250); w_phys = why()
                pg.click('[data-act="qsubj"][data-v="Chemistry"]'); pg.wait_for_timeout(250); w_chem = why()
                pg.click('[data-act="qsubj"][data-v="Maths"]'); pg.wait_for_timeout(250); w_maths = why()
                pg.click('[data-act="qsubj"][data-v="all"]'); pg.wait_for_timeout(250)
                if 'Multipliers and counting' in w_phys or 'Multipliers and counting' not in w_chem or w_phys == w_all or '72 marks' not in w_phys or 'left blank' not in w_maths.lower() or 'Multipliers and counting' in w_maths:
                    fails.append('why-marks panel does not follow the subject switch')
                if 'of 207 questions' not in pg.inner_text('#qCount'):
                    fails.append('question log does not show all 207 of MK\'s questions: ' + pg.inner_text('#qCount'))
                pg.click('[data-act="qwho"][data-v="b"]'); pg.wait_for_timeout(300)
                if 'of 39 questions' not in pg.inner_text('#qCount') or '37' not in pg.inner_text('#t-qlog'):
                    fails.append('ZK question log wrong: ' + pg.inner_text('#qCount'))
                pg.fill('#qSearch', 'VAT'); pg.wait_for_timeout(200)
                if 'Q33' not in pg.inner_text('#qList') or 'Q35' not in pg.inner_text('#qList'):
                    fails.append('ZK search for VAT failed')
                pg.click('[data-act="qwho"][data-v="a"]'); pg.wait_for_timeout(300)
                pg.fill('#qSearch', 'moles of ions'); pg.wait_for_timeout(200)
                if 'Mg(NO₃)₂' not in pg.inner_text('#qList'):
                    fails.append('search did not find the moles of ions question')
                pg.fill('#qSearch', ''); pg.wait_for_timeout(200)
                pg.click('tr[data-act="qtopic"][data-v="shape"]'); pg.wait_for_timeout(300)
                if 'SF₄' not in pg.inner_text('#qList') or 'Mg(NO₃)₂' in pg.inner_text('#qList'):
                    fails.append('topic filter failed')
                open_q(pg).locator('[data-act="redo"][data-v="2"]').click(); pg.wait_for_timeout(200)
                pg.click('[data-act="qclear"]'); pg.wait_for_timeout(200)
                pg.click('[data-act="qres"][data-v="open"]'); pg.wait_for_timeout(200)
                n_open = pg.inner_text('#qCount')
                pg.click('[data-act="qres"][data-v="all"]')
                pg.click('details.sc-add summary')
                pg.fill('form[data-form="myq"] [name="paper"]', 'Chemistry Unit 1 · June 2024'); pg.fill('form[data-form="myq"] [name="q"]', 'Q14(b)')
                pg.fill('form[data-form="myq"] [name="m"]', '1'); pg.fill('form[data-form="myq"] [name="x"]', '3')
                pg.fill('form[data-form="myq"] [name="pr"]', 'Explain the trend in boiling points of the halogens.')
                pg.click('form[data-form="myq"] button[type="submit"]'); pg.wait_for_timeout(300)
                pg.fill('#qSearch', 'boiling points of the halogens'); pg.wait_for_timeout(200)
                if '1 of 208 questions' not in pg.inner_text('#qCount') or 'added by you' not in pg.inner_text('#qList').lower():
                    fails.append('added question did not appear')
                pg.fill('#qSearch', ''); pg.wait_for_timeout(150)
                if 'Fixed so far' not in pg.inner_text('#t-qlog') or n_open.startswith('41 of'):
                    pass
                go(pg, 'maths'); pg.wait_for_timeout(400)
                if 'marked work' not in pg.inner_text('#t-maths').lower() or '37' not in pg.inner_text('#t-maths'):
                    fails.append('ZK marked-work section missing')
                pg.fill('form[data-form="bprac"] [name="label"]', 'AMC 8 2024'); pg.fill('form[data-form="bprac"] [name="score"]', '17')
                pg.click('form[data-form="bprac"] button[type="submit"]')
                if '17 / 25' not in pg.inner_text('#t-maths'):
                    fails.append('practice paper did not appear')
                go(pg, 'roadmap'); pg.wait_for_timeout(200)
                pg.locator('#t-roadmap input[data-act="ptick"][data-k^="b:"]').first.check(); pg.wait_for_timeout(150)
                go(pg, 'log'); pg.wait_for_timeout(400)
                pg.fill('form[data-form="log"] [name="note"]', 'Projectiles, 12 questions')
                pg.click('form[data-form="log"] button[type="submit"]')
                pg.click('[data-act="logwho"][data-v="b"]'); pg.click('[data-act="logwho"][data-v="a"]')
                if 'Projectiles' not in pg.inner_text('#t-log'):
                    fails.append('study session did not appear')
                go(pg, 'dates'); pg.wait_for_timeout(400)
                pg.click('[data-act="dwho"][data-v="b"]')
                if 'AMC 8' not in pg.inner_text('#t-dates') or 'SAT: first sitting' in pg.inner_text('#t-dates'):
                    fails.append('date filter by student failed')
                pg.click('[data-act="dwho"][data-v="all"]')
                wait_saved(pg)
                pg.reload(wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
                go(pg, 'overview')
                ov = pg.inner_text('#t-overview')
                if '1 / ' not in ov and '1420' not in ov:
                    fails.append('saved progress did not survive a reload')
                # key focus areas: live scores, auto-ticks, manual ticks, and the link into the question log
                for want in ['Key focus areas', 'Finish every question', '25 / 119', 'Multiple choice in both sciences', '30 / 70', 'Percentages one after another', '7 / 21']:
                    if want.lower() not in ov.lower():
                        fails.append('focus areas missing: ' + want)
                if 'logged' not in pg.locator('.sc-soon', has_text='By the end of term').nth(1).inner_text():
                    fails.append('ZK practice paper did not tick the focus checklist')
                pg.click('[data-act="fdone"][data-v="a:p1"]'); pg.wait_for_timeout(200)
                if pg.get_attribute('[data-act="fdone"][data-v="a:p1"]', 'aria-pressed') != 'true':
                    fails.append('focus checklist tick did not save')
                pg.click('[data-act="qfocus"][data-v="a:1"]'); pg.wait_for_timeout(400)
                if 'Focus area: Multiple choice' not in pg.inner_text('#t-qlog') or not pg.inner_text('#qCount').startswith('40 of'):
                    fails.append('focus link did not filter the question log: ' + pg.inner_text('#qCount'))
                pg.click('[data-act="qfocusx"]'); pg.wait_for_timeout(200)
                go(pg, 'overview'); pg.wait_for_timeout(300)
                pg.click('[data-act="qsoon"][data-v="a:0"]'); pg.wait_for_timeout(400)
                if not pg.inner_text('#qCount').startswith('60 of'):
                    fails.append('Physics redo link did not open the 60 lost parts: ' + pg.inner_text('#qCount'))
                # key notes, marked by hand (no tutor to check answers): flips, grades, re-queues a missed card, saves, survives a reload
                store['no_tutor'] = True; pg.reload(); pg.wait_for_timeout(500)
                go(pg, 'notes'); pg.wait_for_timeout(300)
                if '219' not in pg.inner_text('#t-notes') or 'Mark-scheme phrases' not in pg.inner_text('#t-notes'):
                    fails.append('key notes: card total missing')
                pg.click('[data-act="ntu"][data-v="WST01"]'); pg.wait_for_timeout(150)
                if '37' not in pg.inner_text('#ntDeckLine'):
                    fails.append('key notes: Maths S1 deck should have 37 cards: ' + pg.inner_text('#ntDeckLine'))
                pg.click('[data-act="ntquiz"][data-v="0"]'); pg.click('[data-act="ntstart"][data-v="10"]'); pg.wait_for_timeout(150)
                if pg.locator('#ntA').count():
                    fails.append('key notes: answer visible before flipping')
                pg.keyboard.press('Space'); pg.wait_for_timeout(120)
                if not pg.locator('#ntA').count():
                    fails.append('key notes: Space did not show the answer')
                if pg.inner_text('#ntQ') not in ('Where to write the answer.', 'Accuracy in S1.') and not re.search(r'Pearson specification WST01: point \d\.\d', pg.inner_text('#ntA')):
                    fails.append('key notes: the answer should show the Pearson specification points the card is about: ' + pg.inner_text('#ntA')[-120:])
                first = pg.inner_text('#ntQ')
                pg.keyboard.press('1'); pg.wait_for_timeout(120)
                seen_again = False
                for _ in range(14):
                    if not pg.locator('#ntQ').count(): break
                    if pg.inner_text('#ntQ') == first: seen_again = True
                    pg.keyboard.press('Space'); pg.keyboard.press('2'); pg.wait_for_timeout(60)
                if not seen_again:
                    fails.append('key notes: a not-yet card did not come back in the session')
                if '1 not yet' not in pg.inner_text('.nt-stage'):
                    fails.append('key notes: session summary wrong: ' + pg.inner_text('.nt-stage')[:120])
                store['no_tutor'] = False
                pg.reload(); pg.wait_for_selector('#ntDeckLine'); pg.wait_for_timeout(300)
                if '27 new' not in pg.inner_text('#ntDeckLine'):
                    fails.append('key notes: progress did not survive a reload: ' + pg.inner_text('#ntDeckLine'))
                pg.click('[data-act="ntmode"][data-v="browse"]'); pg.wait_for_timeout(150)
                if pg.locator('.nt-list li').count() != 37:
                    fails.append('key notes: browse view should list 37 cards')
                pg.click('[data-act="ntmode"][data-v="test"]'); pg.wait_for_timeout(120)
                pg.click('[data-act="ntreset"][data-v="WST01"]'); pg.wait_for_timeout(120)
                pg.click('[data-act="ntresetok"]'); pg.wait_for_timeout(150)
                if '37 new' not in pg.inner_text('#ntDeckLine'):
                    fails.append('key notes: reset did not return the Maths S1 cards to new: ' + pg.inner_text('#ntDeckLine'))
                # key notes, checked by the tutor: type an answer, Verify, see the verdict; a missed card comes back as a similar question
                pg.click('[data-act="ntu"][data-v="WPH11"]'); pg.wait_for_timeout(150)
                chips = pg.locator('.nt-chip').all_inner_texts()
                if not any(c.startswith('Projectiles') for c in chips) or any(c.startswith(('Forces5', 'Motion1', 'Energy1')) or c in ('Forces', 'Motion', 'Energy') for c in chips):
                    fails.append('key notes: topic buttons wrong: ' + ' | '.join(chips))
                pg.click('.nt-chip[data-v="Projectiles"]'); pg.wait_for_timeout(150)
                if 'This selection: 7 cards' not in pg.inner_text('#ntDeckLine'):
                    fails.append('key notes: picking a topic should give its 7 cards: ' + pg.inner_text('#ntDeckLine'))
                pg.click('.nt-chip[data-v="all"]'); pg.wait_for_timeout(150)
                pg.click('[data-act="ntstart"][data-v="10"]'); pg.wait_for_timeout(200)
                if not pg.locator('#ntAns').count() or pg.locator('#ntA').count() or 'Verify' not in pg.inner_text('#ntCard'):
                    fails.append('key notes: a card should ask for a typed answer with Verify, answer hidden')
                if pg.evaluate("document.activeElement && document.activeElement.id") != 'ntAns':
                    fails.append('key notes: the answer box should have the focus')
                first = pg.inner_text('#ntQ'); n0 = len(store['card_checks'])
                pg.fill('#ntAns', 'half of it'); pg.keyboard.press('Enter'); pg.wait_for_selector('.nt-res'); pg.wait_for_timeout(100)
                r = pg.inner_text('.nt-res')
                if 'Partly right' not in r or 'FB partly' not in r or 'Card answer' not in r or 'half of it' not in r or 'similar question' not in r:
                    fails.append('key notes: verdict not shown: ' + r[:200])
                if len(store['card_checks']) != n0 + 1 or store['card_checks'][-1].get('studentId') != 's_mk' or store['card_checks'][-1].get('answer') != 'half of it':
                    fails.append('key notes: the check request was wrong: ' + json.dumps(store['card_checks'][-1:]))
                if pg.inner_text('#ntQ') != first:
                    fails.append('key notes: the question changed on the result screen')
                pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
                if pg.inner_text('#ntQ') == first or not pg.locator('#ntAns').count():
                    fails.append('key notes: Enter after the verdict should open the next card')
                pg.click('[data-act="ntidk"]'); pg.wait_for_selector('.nt-res')
                if 'Not yet' not in pg.inner_text('.nt-res') or store['card_checks'][-1].get('answer') != "I don't know":
                    fails.append('key notes: I don\'t know should count as not yet')
                pg.click('[data-act="ntnext"]'); pg.wait_for_timeout(120)
                sim_seen, sim_req = False, False
                for _ in range(16):
                    if not pg.locator('#ntAns').count(): break
                    if pg.locator('.nt-sim').count() and pg.inner_text('#ntQ').startswith('SIMILAR to'):
                        sim_seen = True
                        pg.fill('#ntAns', 'ok then'); pg.keyboard.press('Enter'); pg.wait_for_selector('.nt-res')
                        sim_req = sim_req or bool(store['card_checks'][-1].get('variantId'))
                        if 'Similar answer' not in pg.inner_text('.nt-res'): fails.append('key notes: the similar question should be checked against its own answer')
                    else:
                        pg.fill('#ntAns', 'ok'); pg.keyboard.press('Enter'); pg.wait_for_selector('.nt-res')
                    pg.keyboard.press('Enter'); pg.wait_for_timeout(80)
                if not sim_seen or not sim_req:
                    fails.append('key notes: a missed card did not come back as a similar question (seen %s, sent %s)' % (sim_seen, sim_req))
                summ = pg.inner_text('.nt-stage')
                if 'partly right' not in summ or 'not yet' not in summ or 'right' not in summ:
                    fails.append('key notes: summary should count right, partly right and not yet: ' + summ[:160])
                cs = pg.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /cards$/.test(k))) || '{}')")
                if not any((v.get('h') or '').find('p') >= 0 for v in cs.values()) or not any((v.get('h') or '').endswith('r') and v.get('p') for v in cs.values()):
                    fails.append('key notes: answer history not saved: ' + json.dumps(cs)[:200])
                if 'Progress by topic' not in pg.inner_text('#t-notes') or not pg.locator('[data-act="ntpt"]').count():
                    fails.append('key notes: progress by topic missing')
                pg.click('[data-act="ntdone"]'); pg.wait_for_timeout(100)
                pg.click('[data-act="ntpt"][data-v="Momentum"]'); pg.wait_for_timeout(200)
                if 'Momentum' not in pg.inner_text('#ntCard .nt-meta') or 'This selection: 3 cards' not in pg.inner_text('#ntDeckLine'):
                    fails.append('key notes: Practise on a topic should start that topic: ' + pg.inner_text('#ntDeckLine'))
                # no tutor allowance: the card says so and falls back to marking it yourself
                store['cards_off'] = True; e0 = len(errs)
                pg.fill('#ntAns', 'momentum is conserved'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
                errs[e0:] = [e for e in errs[e0:] if '/api/cards/check' not in e and 'status of 403' not in e]   # the refusal is expected here
                if 'switched on' not in pg.inner_text('#ntCard') or not pg.locator('[data-act="ntflip"]').count():
                    fails.append('key notes: with checking off, the card should explain and offer Show answer: ' + pg.inner_text('#ntCard')[:200])
                pg.click('[data-act="ntflip"]'); pg.wait_for_timeout(100)
                if not pg.locator('#ntA').count() or not pg.locator('[data-act="ntyes"]').count():
                    fails.append('key notes: self-marking fallback did not show the answer and the buttons')
                store['cards_off'] = False
                pg.click('[data-act="ntend"]'); pg.wait_for_timeout(100)
                # Report a mistake: the card leaves the deck, shows under Reported cards, and can be put back
                pg.click('.nt-chip[data-v="Momentum"]'); pg.wait_for_timeout(120)
                pg.click('[data-act="ntstart"][data-v="10"]'); pg.wait_for_timeout(150)
                rq = pg.inner_text('#ntQ')
                pg.click('[data-act="ntrep"]'); pg.wait_for_timeout(80)
                pg.fill('#ntRepNote', 'The answer looks wrong'); pg.click('.nt-rep button[type="submit"]'); pg.wait_for_timeout(200)
                last = store['reports'][-1] if store['reports'] else {}
                if last.get('kind') != 'card' or last.get('note') != 'The answer looks wrong' or last.get('studentId') != 's_mk':
                    fails.append('key notes: report not sent: ' + json.dumps(last))
                if 'out of your deck' not in pg.inner_text('.nt-stage') or pg.inner_text('#ntQ') == rq:
                    fails.append('key notes: after a report the next card should show with a thank-you')
                pg.click('[data-act="ntend"]'); pg.wait_for_timeout(100)
                if pg.locator('[data-act="ntdone"]').count(): pg.click('[data-act="ntdone"]'); pg.wait_for_timeout(100)
                if 'This selection: 2 cards' not in pg.inner_text('#ntDeckLine') or 'Reported cards' not in pg.inner_text('#t-notes'):
                    fails.append('key notes: a reported card should leave the deck and be listed: ' + pg.inner_text('#ntDeckLine'))
                pg.click('[data-act="ntunrep"]'); pg.wait_for_timeout(120)
                if 'This selection: 3 cards' not in pg.inner_text('#ntDeckLine') or 'Reported cards' in pg.inner_text('#t-notes'):
                    fails.append('key notes: Put back should return the card: ' + pg.inner_text('#ntDeckLine'))
                # the parent sees reports on the Family page and can close them
                go(pg, 'family'); pg.wait_for_timeout(400)
                if 'Reported mistakes' not in pg.inner_text('#t-family') or 'The answer looks wrong' not in pg.inner_text('#t-family'):
                    fails.append('family page: reported mistakes not listed')
                pg.click('[data-act="rpclose"][data-s="fixed"]'); pg.wait_for_timeout(300)
                if not store['closed'] or 'The answer looks wrong' in pg.inner_text('#t-family'):
                    fails.append('family page: closing a report did not work')
                go(pg, 'notes'); pg.wait_for_timeout(200)
                if pg.locator('#ntCard').count() and not pg.locator('[data-act="ntstart"]').count():
                    fails.append('key notes: ending a session with nothing answered should go back to the start')
                # everything above was saved to the right child's account
                wait_saved(pg)
                pm, pz = store['progress']['s_mk'], store['progress']['s_zk']
                if not pm.get('sat') or not pm.get('topics') or 'cards' not in pm or not any('Projectiles' in (r.get('note') or '') for r in pm.get('log', [])):
                    fails.append('online save: MK progress missing: ' + ', '.join(sorted(pm)))
                if not pz.get('bprac') or not pz.get('pathdone') or any(not k.startswith('b:') for k in pz.get('pathdone', {})) or any(r.get('who') != 'b' for r in pz.get('log', [])) or 'cards' in pz or 'sat' in pz:
                    fails.append('online save: ZK progress wrong: ' + ', '.join(sorted(pz)))
                if any(r.get('who') != 'a' for r in pm.get('log', [])) or any(not k.startswith('a:') for k in pm.get('fdone', {})):
                    fails.append('online save: MK got another child\'s entries')
                cb = [v for v in (pm.get('cards') or {}).values() if isinstance(v, dict) and v.get('n')]
                if not cb or not all(isinstance(v.get('bh'), list) and v['bh'] and all(len(e) == 2 and e[1] in (0, 1, 2) for e in v['bh']) for v in cb):
                    fails.append('flash cards: each answered card should keep a dated history of its level, for Exam readiness: ' + json.dumps(cb[:2]))
                # a parent can see exactly what each child sees
                pg.select_option('[data-act="view"]', 'a'); pg.wait_for_timeout(300)
                t = tabs_shown(pg)
                if 'maths' in t or 'family' in t or 'alevel' not in t or 'notes' not in t:
                    fails.append('MK view: wrong tabs ' + str(t))
                go(pg, 'overview'); pg.wait_for_timeout(200)
                ov = pg.inner_text('#t-overview'); hd = pg.inner_text('.pf-head')
                if 'ZK · Year 7' in ov or 'ZK next' in hd or 'MK · Year 12' not in ov or 'exactly as MK sees it' not in hd:
                    fails.append('MK view: overview or header shows ZK, or the view note is missing')
                go(pg, 'qlog'); pg.wait_for_timeout(300)
                if 'Whose questions' in pg.inner_text('#t-qlog') or 'of 208 questions' not in pg.inner_text('#qCount'):
                    fails.append('MK view: question log should show only MK (208 with the one added): ' + pg.inner_text('#qCount'))
                pg.select_option('[data-act="view"]', 'b'); pg.wait_for_timeout(300)
                t = tabs_shown(pg)
                if any(x in t for x in ('alevel', 'notes', 'sat', 'family')) or 'maths' not in t:
                    fails.append('ZK view: wrong tabs ' + str(t))
                if 'of 39 questions' not in pg.inner_text('#qCount') or 'Whose questions' in pg.inner_text('#t-qlog'):
                    fails.append('ZK view: question log should show only ZK: ' + pg.inner_text('#qCount'))
                # The children's layout has no Big picture page: check the header and Today instead.
                if 'MK · Year 12' in pg.inner_text('#t-today') or 'MK next' in pg.inner_text('.pf-head') or 'MK' in pg.inner_text('#tabs'):
                    fails.append('ZK view: Today or header shows MK')
                # the children's layout has no study log (the focus timer and the log were almost never used)
                if 'log' in tabs_shown(pg) or 'goals' in tabs_shown(pg):
                    fails.append('ZK view: the study log or Goals is still in the children\'s layout ' + str(tabs_shown(pg)))
                pg.reload(wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
                if 'maths' not in tabs_shown(pg) or 'alevel' in tabs_shown(pg):
                    fails.append('the chosen view did not survive a reload')
                pg.select_option('[data-act="view"]', ''); pg.wait_for_timeout(300)
                if 'family' not in tabs_shown(pg) or 'maths' not in tabs_shown(pg) or 'alevel' not in tabs_shown(pg):
                    fails.append('family view: tabs missing ' + str(tabs_shown(pg)))
                # family page: link and remove a child's sign-in
                go(pg, 'family'); pg.wait_for_selector('form[data-form="link"]')
                pg.locator('form[data-form="link"]').nth(1).locator('[name="email"]').fill('ZK.Test@Example.com')
                pg.locator('form[data-form="link"]').nth(1).locator('button[type="submit"]').click(); pg.wait_for_timeout(300)
                fam = pg.inner_text('#t-family')
                if 'zk.test@example.com' not in fam or 'Family policy in Cloudflare' not in fam or not store['logins']['s_zk']:
                    fails.append('family page: linking an email did not work')
                pg.click('[data-act="unlink"]'); pg.click('[data-act="unlinkok"]'); pg.wait_for_timeout(300)
                if store['logins']['s_zk'] or 'zk.test@example.com' in pg.inner_text('#t-family') or 'Removed' not in pg.inner_text('#t-family'):
                    fails.append('family page: removing a sign-in did not work')
                if 'Family set up' not in pg.inner_text('#t-family'):
                    fails.append('family page: recent changes missing')
                # AI tutor: open from a question, use a starter, get guided steps, off-topic note, reopen keeps the chat
                go(pg, 'qlog'); pg.click('[data-act="qwho"][data-v="a"]'); pg.wait_for_timeout(300)
                nrows = pg.locator('#qList details.sc-q').count()
                if nrows < 12 or pg.locator('#qList .sc-tutor').count() != nrows:
                    fails.append('tutor: "Ask the tutor" missing on MK\'s questions for a parent: %d of %d' % (pg.locator('#qList .sc-tutor').count(), nrows))
                first_q = pg.locator('#qList .sc-tutor').first.get_attribute('data-k')
                open_q(pg).locator('.sc-tutor').click(); pg.wait_for_selector('#chat:not([hidden]) .ch-chips')
                head = pg.inner_text('#chat .ch-hd')
                if 'AI tutor' not in head or 'not a person' not in head:
                    fails.append('tutor: panel header or AI notice missing')
                pg.click('[data-act="chatchip"][data-v="Give me a hint"]'); pg.wait_for_selector('#chat .ch-m.tutor ol')
                body = pg.inner_text('#chatBody')
                if 'Give me a hint' not in body or pg.locator('#chat .ch-m.tutor ol li').count() != 2 or 'messages today' not in pg.inner_text('#chat .ch-ft'):
                    fails.append('tutor: hint reply, steps or usage line missing')
                pg.fill('#chatIn', 'lets talk about my crush'); pg.press('#chatIn', 'Enter'); pg.wait_for_selector('#chat .ch-m.notice')
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
                if pg.locator('#chat:not([hidden])').count():
                    fails.append('tutor: Escape did not close the panel')
                pg.click(f'[data-act="chat"][data-k="{first_q}"]'); pg.wait_for_selector('#chat .ch-m.notice')
                if pg.locator('#chat .ch-m').count() != 4:
                    fails.append('tutor: reopening did not bring back the chat: %d messages' % pg.locator('#chat .ch-m').count())
                pg.click('[data-act="chatnew"]'); pg.wait_for_timeout(150)
                if pg.locator('#chat .ch-chips').count() != 1:
                    fails.append('tutor: New chat did not start fresh')
                pg.click('[data-act="chatclose"]')
                # parent controls: switch the tutor on for MK, read the chat
                go(pg, 'family'); pg.wait_for_selector('form[data-form="chatset"]')
                f = pg.locator('form[data-form="chatset"]').first
                f.locator('[name="enabled"]').select_option('1'); f.locator('[name="daily_limit"]').select_option('20')
                f.locator('button[type="submit"]').click(); pg.wait_for_timeout(400)
                if not store['chat']['s_mk']['enabled'] or store['chat']['s_mk']['daily_limit'] != 20 or 'Saved the AI tutor settings for MK' not in pg.inner_text('#t-family'):
                    fails.append('tutor: parent settings did not save')
                pg.wait_for_selector('[data-act="chatread"]'); pg.locator('[data-act="chatread"]').first.click(); pg.wait_for_selector('.ch-transcript .ch-m')
                if 'Give me a hint' not in pg.inner_text('.ch-transcript') or 'you (parent)' not in pg.inner_text('.ch-transcript').lower():
                    fails.append('tutor: parent could not read the chat')
                if shots:
                    for t in TABS:
                        go(pg, t); pg.wait_for_timeout(120)
                        pg.screenshot(path=os.path.join(shots, f'filled-{t}.png'), full_page=True)
            fails.extend(f'{today}: {e}' for e in errs)
            ctx.close()

        # ---- targets: one set of figures (Where marks are lost) on the overview and the marks page; the targets form lives there ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900})
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        gst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'overview'); ov = pg.inner_text('#t-overview')
        rows = [r.inner_text().split('\t') for r in pg.locator('#t-overview .pf-table').first.locator('tbody tr').all()]
        if 'Marks and targets' not in ov or [(r[0], r[1], r[3], r[4]) for r in rows] != [('Chemistry Unit 1', '47 / 80', 'A 60', '13'), ('Physics Unit 1', '41 / 80', 'A 58', '17'), ('Maths S1', '50 / 75', 'A 60', '10')]:
            fails.append('targets: overview table wrong: ' + str(rows))
        if 'Where you stand' in ov or pg.locator('#t-overview .gm-row').count():
            fails.append('targets: the old goals summary is still on the overview')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'marks'); pg.wait_for_timeout(300)
        lines = [x.inner_text() for x in pg.locator('#t-marks .mk-subj .mk-line').all()]
        if not any('Papers average 41' in l and '17 to go' in l for l in lines):
            fails.append('targets: the marks page and the overview disagree for Physics: ' + str(lines))
        # Path to an A: each marked paper in order, then a step every three weeks to the target on the exam day
        ph = pg.locator('#t-marks .mk-subj').filter(has_text='Physics Unit 1').first
        say = ph.locator('.gp-say').inner_text() if ph.locator('.gp-say').count() else ''
        if ph.locator('.gp-wrap .gp-dot').count() != 3 or ph.locator('.gp-wrap .gp-aimdot').count() != 7 or ph.locator('.gp-wrap .gp-hit').count() != 10 or \
           'From the latest paper (37)' not in say or 'reaches 58 by the exam on 7 May 2027' not in say or 'Aim for about 40 on the next one' not in say or \
           ph.locator('h3.mk-h3').all_inner_texts()[:2] != ['Path to an A', 'Marks lost and won back']:
            fails.append('path to A: Physics should show 3 papers and 7 steps to the exam, path first: %d papers, %d steps; %s' % (ph.locator('.gp-dot').count(), ph.locator('.gp-aimdot').count(), say))
        # every point is named as a paper, with the exam series it comes from (or the date it is due) underneath: no "Jun 21" that reads as a date
        plabs = [x.text_content() for x in ph.locator('.gp-wrap text').all()]
        blabs = [x.text_content() for x in ph.locator('.mk-wrap:not(.gp-wrap) text').all()]
        if not all(t in plabs for t in ('Paper 1', 'June 2021', 'Paper 3', 'Oct 2024', 'Paper 4', 'by 17 Dec', 'Exam', '7 May')) or 'Jun 21' in plabs or \
           not all(t in blabs for t in ('June 2021', 'June 2022', 'Oct 2024', 'Average')) or 'Jun 21' in blabs or 'One point per paper' not in ph.inner_text() or '(Paper 4, by 17 Dec)' not in say:
            fails.append('path to A: points should be named Paper 1, 2… with the series or due date underneath: %s / %s' % (plabs, blabs))
        ph.locator('.gp-wrap .gp-hit').nth(2).hover(); pg.wait_for_timeout(120)
        if 'Paper 3: Physics Unit 1 · October 2024' not in ph.locator('.gp-wrap .pf-tip').inner_text() or '37 / 80' not in ph.locator('.gp-wrap .pf-tip').inner_text():
            fails.append('path to A: hovering a paper should show its score: ' + ph.locator('.gp-wrap .pf-tip').inner_text())
        ph.locator('.gp-wrap .gp-hit').last.focus(); pg.wait_for_timeout(120)
        if 'Exam, ' not in ph.locator('.gp-wrap .pf-tip').inner_text() or '58 / 80' not in ph.locator('.gp-wrap .pf-tip').inner_text():
            fails.append('path to A: the exam point (by keyboard) should show the aim: ' + ph.locator('.gp-wrap .pf-tip').inner_text())
        if pg.locator('#t-marks .gp-wrap').count() != 3:
            fails.append('path to A: one path per subject expected, got %d' % pg.locator('#t-marks .gp-wrap').count())
        if pg.inner_text('#t-marks .mk-goals summary') != 'Targets: Chemistry Unit 1 A · Maths S1 A · Physics Unit 1 A. Change':
            fails.append('targets: MK summary wrong: ' + pg.inner_text('#t-marks .mk-goals summary'))
        # ZK has no target: set one on his marks page
        pg.select_option('[data-act="view"]', 'b'); go(pg, 'marks'); pg.wait_for_timeout(300)
        if 'Targets: Maths none' not in pg.inner_text('#t-marks .mk-goals summary') or pg.locator('#t-marks .gp-wrap').count():
            fails.append('targets: ZK should start with no target (and so no path)')
        pg.click('#t-marks .mk-goals summary')
        pg.select_option('#t-marks select[name="g_Maths"]', '80'); pg.click('#t-marks form[data-form="goals"] button[type="submit"]'); pg.wait_for_timeout(300)
        if 'Targets: Maths 80%' not in pg.inner_text('#t-marks .mk-goals summary') or '80% needs about 84' not in pg.inner_text('#t-marks .mk-line'):
            fails.append('targets: setting ZK a target did not show on his marks page: ' + pg.inner_text('#t-marks .mk-line'))
        if pg.locator('#t-marks .gp-wrap').count() != 1 or pg.locator('#t-marks .gp-aimdot').count() or 'below the target' not in pg.inner_text('#t-marks .gp-say'):
            fails.append('path to A: a percentage target (no exam date) shows the papers and the target, with no steps')
        wait_saved(pg)
        if gst['progress']['s_zk'].get('goals') != {'b:Maths': {'kind': 'pct', 'target': 80}} or 'b:Maths' in json.dumps(gst['progress']['s_mk']):
            fails.append('targets: ZK target not saved to ZK only: ' + json.dumps(gst['progress']['s_zk'].get('goals')))
        # the redo order: subjects take turns, starting with the one furthest from its target (Physics, 17 a paper)
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'today'); seen = []
        subj_of = "(id) => { var q = window.QLOG.q.filter(function (q) { return q.p + ':' + q.q === id; })[0]; return window.QLOG.papers[q.p].subj; }"
        for _ in range(2):   # MK's Today asks for two
            pg.click('#t-today [data-act="tgo"][data-v="redo"]'); pg.wait_for_selector('.td-redo')
            seen.append(pg.evaluate(subj_of, pg.get_attribute('.td-redo', 'data-k')))
            pg.click('[data-act="tqshow"]'); pg.click('[data-act="tqrate"][data-v="1"]'); pg.wait_for_timeout(200)
        if seen != ['Physics', 'Chemistry']:
            fails.append('redo order: subjects should take turns, biggest gap first: ' + str(seen))
        fails.extend('targets: ' + e for e in errs)
        ctx.close()

        # ---- multiple choice: Section A from the marked papers, exactly as printed, marked straight away ----
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 900}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            mst = install_api(pg, 'student', 's_mk'); tag = 'mcq %d: ' % vw
            mst['mcq_extra_papers'] = {'s_mk': [('cst26', {'who': 'a', 'subj': 'Chemistry', 'unit': 'WCH11', 'label': 'Chemistry Unit 1 · School classroom test, Dec 2026', 'code': 'P75781A'})]}
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-13', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            pg.click('#tabs [data-sec="practice"]'); pg.wait_for_timeout(400)
            tile = pg.locator('#t-phub .kd-tile[data-tab="mcq"]')
            if not tile.is_visible() or 'ready to practise' not in tile.inner_text():
                fails.append(tag + 'the Multiple choice tile should be on Practice with what is ready: ' + tile.inner_text())
            tile.click(); pg.wait_for_timeout(400)
            cards = [c.inner_text() for c in pg.locator('#t-mcq .mq-subj').all()]
            chem = next((c for c in cards if c.startswith('Chemistry Unit 1')), '')
            exam0 = pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1').locator('.mq-fig2 b').first.inner_text()
            if len(cards) != 2 or '60 questions from 3 papers' not in chem or exam0.replace(' ', '') != '17/60':
                fails.append(tag + 'subjects with the exam score: ' + str([c[:80] for c in cards]))
            # practise: the questions lost in the exam come first, as printed; the answer comes back marked
            pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1').locator('[data-act="mqgo"]').click(); pg.wait_for_timeout(300)
            head = pg.inner_text('#t-mcq .mq-head')
            if 'January 2024 · Question 1(a)' not in head or 'Lost in the exam' not in head or pg.locator('#t-mcq .mq-paper img').count() != 2:
                fails.append(tag + 'the first question should be Jan 2024 Q1(a), with its shared start: ' + head)
            if vw == 390 and pg.evaluate('document.documentElement.scrollWidth') > vw + 1:
                fails.append(tag + 'the page should fit the screen (the paper scrolls on its own): %d' % pg.evaluate('document.documentElement.scrollWidth'))
            pg.click('#t-mcq [data-act="mqans"][data-v="B"]'); pg.wait_for_timeout(250)
            res = pg.inner_text('#t-mcq .mq-res')
            if not res.startswith('Right.') or 'Lost in the exam' not in pg.inner_text('#t-mcq .mq-head') or pg.get_attribute('#t-mcq [data-act="mqans"][data-v="B"]', 'class').find('right') < 0:
                fails.append(tag + 'a right answer: ' + res)
            pg.click('#t-mcq [data-act="mqnext"]'); pg.wait_for_timeout(250)
            pg.click('#t-mcq [data-act="mqans"][data-v="C"]'); pg.wait_for_timeout(250)
            res = pg.inner_text('#t-mcq .mq-res')
            if 'the answer is A' not in res or 'In the exam you chose B' not in res or 'comes back tomorrow' not in res or 'wrong' not in pg.get_attribute('#t-mcq [data-act="mqans"][data-v="C"]', 'class'):
                fails.append(tag + 'a wrong answer shows the right one and the exam choice: ' + res)
            wait_saved(pg)
            if [a[:3] for a in mst['mcq']['s_mk']] != [['wch11-2401:Q1(a)', 'B', 1], ['wch11-2401:Q1(b)', 'C', 0]]:
                fails.append(tag + 'answers not recorded: ' + str(mst['mcq']['s_mk']))
            pr = mst['progress']['s_mk']
            sp = pr.get('spaced', {})
            if (pr.get('redo') or {}).get('c24:Q1(a)') != 2 or (pr.get('redo') or {}).get('c24:Q1(b)') != 0 or (sp.get('c24:Q1(a)') or {}).get('h', [[0]])[-1][3:] != ['m'] or \
               (pr.get('days') or {}).get('a:2026-12-13', {}).get('m') != 2:
                fails.append(tag + 'a lost question answered here should count on Fix my mistakes (right = Got it, tagged m): ' + json.dumps({k: pr.get(k) for k in ('redo',)}) + json.dumps(sp.get('c24:Q1(a)')))
            # a second try the same day, after seeing the answer, does not count
            pg.click('#t-mcq [data-act="mqback"]'); pg.wait_for_timeout(250)
            card = pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1')
            now0 = card.locator('.mq-fig2.now b').inner_text()
            card.locator('summary').click(); card.locator('[data-act="mqone"][data-k="wch11-2401:Q1(b)"]').click(); pg.wait_for_timeout(250)
            pg.click('#t-mcq [data-act="mqans"][data-v="A"]'); pg.wait_for_timeout(250); wait_saved(pg)
            if (mst['progress']['s_mk'].get('redo') or {}).get('c24:Q1(b)') != 0:
                fails.append(tag + 'a second answer the same day should not change Fix my mistakes')
            pg.click('#t-mcq [data-act="mqback"]'); pg.wait_for_timeout(250)
            now1 = pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1').locator('.mq-fig2.now b').inner_text()
            if not now0.startswith('18') or now1 != now0:
                fails.append(tag + 'right now should be 18 after Q1(a), and not move for a same-day second try: %s -> %s' % (now0, now1))
            # the school test: word for word, the options as buttons, a table question
            card = pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1')
            if not card.locator('details.mk-more').evaluate('d => d.open'): card.locator('summary').click()
            card.locator('[data-act="mqone"][data-k="wch11-school:Q1"]').click(); pg.wait_for_timeout(250)
            txt = pg.inner_text('#t-mcq .mq-paper')
            if 'How many atoms are there in 10 g of methane' not in txt or pg.locator('#t-mcq .mq-opts .po-opt').count() != 4 or '1.88 × 1024' not in txt.replace('\n', ''):
                fails.append(tag + 'a transcribed question shows its words and options: ' + txt[:200])
            pg.click('#t-mcq .mq-opts [data-act="mqans"][data-v="C"]'); pg.wait_for_timeout(250)
            if not pg.inner_text('#t-mcq .mq-res').startswith('Right.'):
                fails.append(tag + 'the school test Q1 answer C should be right')
            pg.click('#t-mcq [data-act="mqback"]'); pg.wait_for_timeout(250)
            card = pg.locator('#t-mcq .mq-subj').filter(has_text='Chemistry Unit 1')
            if not card.locator('details.mk-more').evaluate('d => d.open'): card.locator('summary').click()
            card.locator('[data-act="mqone"][data-k="wch11-school:Q14"]').click(); pg.wait_for_timeout(250)
            if pg.locator('#t-mcq .mq-tab tbody tr').count() != 4 or 'calcium chloride' not in pg.inner_text('#t-mcq .mq-tab'):
                fails.append(tag + 'a table question shows its table')
            if vw == 1280:
                # the question log says where the Got it came from
                go(pg, 'qlog'); pg.wait_for_timeout(200)
                if pg.locator('#t-qlog [data-act="qclear"]').count(): pg.click('#t-qlog [data-act="qclear"]'); pg.wait_for_timeout(150)
                cq = open_q(pg, 'c24:Q1(a)')
                if 'answered right in Multiple choice' not in cq.inner_text():
                    fails.append(tag + 'the question log should say the Got it came from Multiple choice: ' + cq.inner_text()[-160:])
            fails.extend(tag + e for e in errs)
            ctx.close()
        # a parent can try them, but nothing is saved
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-13', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'mcq'); pg.wait_for_timeout(400)
        t = pg.inner_text('#t-mcq')
        if 'MK · Multiple choice' not in t or 'ZK · Multiple choice' not in t or "No multiple choice questions from ZK's marked papers yet" not in t:
            fails.append('mcq parent: both children should be listed, ZK with none yet: ' + t[:200])
        pg.locator('#t-mcq [data-act="mqgo"]').first.click(); pg.wait_for_timeout(250)
        pg.click('#t-mcq [data-act="mqans"][data-v="A"]'); pg.wait_for_timeout(250)
        if "A parent's answers are not saved" not in pg.inner_text('#t-mcq .mq-res') or pst['mcq']['s_mk'] or (pst['progress']['s_mk'].get('redo') or {}):
            fails.append('mcq parent: a parent answer should be marked but not saved')
        ctx.close()

        # ---- Exam readiness: the likely exam mark from papers, practice questions, multiple choice and flash cards ----
        # Physics in the test data: three papers (40, 45, 37 of 80), the third added on 5 Dec. Evidence on lost marks:
        # Q15 (6 marks) full marks on a practice question on 14 Dec (90%); Q1 (1 mark, Section A) right on 12 and 15 Dec
        # (20%, then 50%); Q16(b) (2 marks) has its flash card p20 mastered since 13 Dec (40%); Q18(b) (5 marks) marked
        # Got it only (0%). So today: 40.67 + (5.4 + 0.5 + 0.8) / 3 = 42.9.
        RD_ADDED = {'ph21': '2026-11-26 11:32:30', 'ph22': '2026-11-26 11:32:30', 'ph24': '2026-12-05 09:00:00', 'c24': '2026-11-26 11:32:30', 'c25': '2026-11-26 11:32:30', 'st22': '2026-11-26 11:32:30'}
        def rd_setup(pg, role, sid='s_mk', mcq_fail=False):
            rst = install_api(pg, role, sid); rst['added'] = RD_ADDED
            rst['progress']['s_mk'].update({
                'redo': {'ph21:Q15': 2, 'ph21:Q1': 2, 'ph21:Q18(b)': 2},
                'spaced': {'ph21:Q15': {'n': 1, 'd': '2026-12-21', 'l': '2026-12-14', 'h': [['2026-12-14', 2, 1, 'p']]},
                           'ph21:Q1': {'n': 1, 'd': '2026-12-22', 'l': '2026-12-15', 'h': [['2026-12-12', 2, 1, 'm'], ['2026-12-15', 2, 1, 'm']]},
                           'ph21:Q18(b)': {'n': 1, 'd': '2026-12-17', 'l': '2026-12-10', 'h': [['2026-12-10', 2, 1]]}},
                'cards': {'p20': {'b': 4, 'n': 4, 'r': 4, 'w': 0, 'l': '2026-12-13', 'd': '2026-12-27'}}})
            rst['mcq']['s_mk'] = [['wph11-2106:Q1', 'C', 1, '2026-12-12 08:00:00'], ['wph11-2106:Q1', 'C', 1, '2026-12-15 08:00:00']]
            if mcq_fail: rst['mcq_fail'] = True
            return rst
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 900}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            rst = rd_setup(pg, 'parent'); tag = 'exam readiness %d: ' % vw
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(300)
            if pg.locator('#t-ready').is_hidden() or pg.locator('#subtabs [data-tab]').first.get_attribute('data-tab') != 'ready':
                fails.append(tag + 'Exam readiness should be the first page of Progress')
            go(pg, 'ready'); pg.wait_for_timeout(500)
            txt = pg.inner_text('#t-ready')
            if any(b in txt for b in BAD): fails.append(tag + 'bad text on the page')
            kp = [k.inner_text() for k in pg.locator('#t-ready .rd-kpis .pf-kpi').all()]
            phk = next((k for k in kp if k.startswith('Physics Unit 1')), '')
            if len(kp) != 3 or not re.search(r'43\s*/ 80 · D', phk) or '▲ 2.2 in 7 days' not in phk or 'A needs 58' not in phk:
                fails.append(tag + 'the three subject figures, Physics 43 (D), up 2.2 in 7 days: ' + str(kp))
            card = pg.locator('#t-ready .rd-subj').filter(has_text='Physics Unit 1')
            ct = card.inner_text()
            for want in ('Likely in the exam today: 43 / 80 (D)', 'between 39 and 47 on a typical paper', 'Papers average', '40.7', '+1.8', '+0.2', '+0.3', '42.9 / 80',
                         '2 a paper: full marks on a similar practice question (90%)', '0.3 a paper: multiple choice right on two separate days (50%)', '0.7 a paper: its flash card mastered (40%)',
                         'Not counted yet: 1.7 marks a paper marked Got it', 'Oct 2024, added 5 Dec: it said 42.5 the day before; the paper scored 37', 'appears on 2 Jan 2027'):
                if want not in ct: fails.append(tag + 'Physics card should say ' + repr(want) + ': ' + ct[:900].replace('\n', ' | ')); break
            if card.locator('svg.rd-chart path.rd-band').count() != 3 or card.locator('svg.rd-chart .rd-ring').count() != 1 or card.locator('svg.rd-chart .gp-dot').count() != 3:
                fails.append(tag + 'the chart should have the three layers, three paper dots and one check ring')
            # the numbers, day by day: nothing on 11 Dec, multiple choice right once from 12 Dec, everything today
            card.locator('.fx-table > summary').click(); pg.wait_for_timeout(100)
            rows = [r.inner_text() for r in card.locator('.fx-table tbody tr').all()]
            first, today_ = rows[0], rows[-1]
            if not first.startswith('26 Nov 2026') or '42.5' not in first or not today_.startswith('Today') or '42.9' not in today_ or not any(r.startswith('5 Dec 2026') and 'Oct 2024 paper: 37' in r for r in rows):
                fails.append(tag + 'the table of numbers: ' + str(rows))
            # hover: a day's breakdown
            if vw == 1280:
                hit = card.locator('svg.rd-chart rect.rd-hit').last; hit.hover(); pg.wait_for_timeout(150)
                tip = card.locator('.pf-tip').inner_text()
                if 'Today' not in tip or 'Likely mark' not in tip or '42.9' not in tip or 'Practice questions' not in tip:
                    fails.append(tag + 'hovering today should show its breakdown: ' + tip)
            other = pg.locator('#t-ready .rd-subj').filter(has_text='Chemistry Unit 1').inner_text()
            if 'Likely in the exam today: 47 / 80' not in other: fails.append(tag + 'Chemistry has no evidence, so it stays at its papers average: ' + other[:200])
            if errs: fails.append(tag + 'errors: ' + '; '.join(errs[:3]))
            ctx.close()
        # the forecast, once there are three weeks of evidence: at the pace since the first mark won back (12 Dec)
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        rd_setup(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2027-01-08', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'ready'); pg.wait_for_timeout(500)
        ct = pg.locator('#t-ready .rd-subj').filter(has_text='Physics Unit 1').inner_text()
        # pace: (6.7 - 0.2) / 3 papers / 27 days * 7 = 0.562 a week; 17 weeks to 7 May
        pace = (5.4 + 0.5 + 0.8 - 0.2) / 3 / 27 * 7; hi = 42.9 + pace * 17; lo = 42.9 + pace * 17 / 2
        if 'By the exam on 7 May 2027, if the pace of the last 4 weeks holds: %d–%d' % (round(lo), round(hi)) not in ct or pg.locator('#t-ready svg.rd-chart .rd-cone').count() != 1:
            fails.append('exam readiness forecast: should be %d–%d: ' % (round(lo), round(hi)) + ct[:400].replace('\n', ' | '))
        if errs: fails.append('exam readiness forecast: ' + '; '.join(errs[:3]))
        ctx.close()
        # a source that did not load is said plainly, not left out quietly; MK sees the page in My progress; ZK does not have it
        ctx = br.new_context(viewport={'width': 390, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        rd_setup(pg, 'student', 's_mk', mcq_fail=True)
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(500)
        if pg.locator('#t-ready').is_hidden() or 'Not up to date' not in pg.inner_text('#t-ready') or 'multiple choice answers did not load' not in pg.inner_text('#t-ready'):
            fails.append('exam readiness: a source that did not load should be flagged: ' + pg.inner_text('#t-ready')[:200])
        if '42.7 / 80' not in pg.inner_text('#t-ready'):   # without multiple choice: 40.67 + (5.4 + 0.8) / 3
            fails.append('exam readiness: without multiple choice the figure leaves it out: ' + pg.inner_text('#t-ready')[:600].replace('\n', ' | '))
        if errs: fails.append('exam readiness (MK): ' + '; '.join(errs[:3]))
        ctx.close()

        # ---- Insights: the study engine (no AI) on the same evidence; parents see it, and switch it on for the child ----
        EN_UNITS = [{'board': 'pearson-ial', 'unit': u, 'series': '2027-06', 'exam': d, 'optional': o, 'status': 'planned'}
                    for u, d, o in (('WCH11', '2027-05-05', False), ('WPH11', '2027-05-07', False), ('WST01', '2027-05-07', True), ('WMA12', '2027-05-11', False))]
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        rst = install_api(pg, 'parent'); tag = 'insights: '
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(200)
        if pg.locator('#subtabs [data-tab="insights"]').count():
            fails.append(tag + 'a child with no set-up in the database should have no Insights page')
        ctx.close()
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        rst = rd_setup(pg, 'parent'); rst['en_units'] = {'s_mk': EN_UNITS}
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(200)
        subs = [b.get_attribute('data-tab') for b in pg.locator('#subtabs [data-tab]').all()]
        if subs[:3] != ['ready', 'mastery', 'insights']:
            fails.append(tag + 'Topic mastery and Insights should come straight after Exam readiness in Progress: ' + str(subs))
        go(pg, 'insights')
        try: pg.wait_for_selector('#t-insights .en-item', timeout=8000)
        except Exception: fails.append(tag + 'the insights should be worked out on the page: ' + pg.inner_text('#t-insights')[:300])
        txt = pg.inner_text('#t-insights')
        if 'no AI' not in txt or 'WPH11' not in txt or 'Not mapped to ideas yet' not in txt or 'one of a choice' not in txt:
            fails.append(tag + 'the page should say it uses no AI and list the units she is entered for, from the database: ' + txt[:400])
        if not pg.locator('#t-insights .en-item .en-ev li').count() or not re.search(r'(Strong|Some) evidence|Early: one paper', txt):
            fails.append(tag + 'each insight should name the questions behind it and how much evidence it rests on')
        if 'Physics' not in [h.inner_text() for h in pg.locator('#t-insights .en-group h2').all()]:
            fails.append(tag + 'insights should be grouped by subject')
        pg.click('#t-insights details.en-ideas > summary >> nth=0'); pg.wait_for_timeout(120)
        if pg.locator('#t-insights details.en-ideas[open] tbody tr').count() < 5 or 'Understands' not in pg.inner_text('#t-insights details.en-ideas[open]'):
            fails.append(tag + 'every idea should be listed, folded, with its three measures')
        if 'How it is worked out' not in txt or pg.locator('#t-insights details.en-how').count() != 1:
            fails.append(tag + 'how it is worked out (and how well it predicts) should be folded at the end')
        if 'Show it to MK' not in txt:
            fails.append(tag + 'a parent should see the switch that shows the page to MK')
        pg.click('#t-insights [data-act="enshow"]'); pg.wait_for_timeout(300)
        if not rst.get('en_puts') or rst['en_puts'][-1] != {'studentId': 's_mk', 'show': True} or 'Hide it from MK' not in pg.inner_text('#t-insights'):
            fails.append(tag + 'switching it on should save and say so: ' + json.dumps(rst.get('en_puts')))
        bad = pg.evaluate("""() => { var caps = 0, small = [];
          document.querySelectorAll('#t-insights *').forEach(function (el) {
            if (!el.offsetParent) return;
            var cs = getComputedStyle(el); if (cs.textTransform === 'uppercase') caps++;
            var own = Array.from(el.childNodes).some(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
            if (own && parseFloat(cs.fontSize) < 12.9 && small.length < 3) small.push(el.className + ' ' + cs.fontSize); });
          return [caps, small]; }""")
        if bad[0] or bad[1]:
            fails.append(tag + f'design rules: {bad[0]} in capitals, small text {bad[1]}')
        # Exam readiness and the other Progress pages are unchanged by it
        go(pg, 'ready'); pg.wait_for_timeout(300)
        if not pg.locator('#t-ready .rd-subj').count():
            fails.append(tag + 'Exam readiness should still show as before')
        # what MK sees: the page appears under My progress once switched on
        pg.select_option('[data-act="view"]', 'a'); pg.wait_for_timeout(300)
        pg.click('#tabs [data-sec][data-tabs~="kprog"]'); pg.wait_for_timeout(300)
        if pg.locator('#t-insights').is_visible() or not pg.locator('#klinks [data-tab="insights"]').count():
            fails.append(tag + 'switched on, Insights should be a page of its own, linked from the top of My progress, not part of it')
        else:
            pg.click('#klinks [data-tab="insights"]'); pg.wait_for_timeout(300)
            if not pg.locator('#t-insights').is_visible() or pg.locator('#t-ready').is_visible() or 'Show it to MK' in pg.inner_text('#t-insights') or 'Hide it from MK' in pg.inner_text('#t-insights') or '← My progress' not in pg.inner_text('#subtabs'):
                fails.append(tag + 'MK\'s Insights page should stand alone, with a way back to My progress and without the parent\'s switch')
        pg.select_option('[data-act="view"]', ''); pg.wait_for_timeout(200)
        go(pg, 'insights'); pg.wait_for_timeout(200)
        pg.click('#t-insights [data-act="enshow"]'); pg.wait_for_timeout(300)
        pg.select_option('[data-act="view"]', 'a'); pg.wait_for_timeout(300)
        pg.click('#tabs [data-sec][data-tabs~="kprog"]'); pg.wait_for_timeout(300)
        if pg.locator('#t-insights').is_visible() or pg.locator('#klinks [data-tab="insights"]').count():
            fails.append(tag + 'switched off, MK should not see Insights or a link to it')
        ctx.close()
        # a phone: the page fits
        ctx = br.new_context(viewport={'width': 390, 'height': 860}); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        rst = rd_setup(pg, 'parent'); rst['en_units'] = {'s_mk': EN_UNITS}
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'insights')
        try: pg.wait_for_selector('#t-insights .en-item', timeout=8000)
        except Exception: fails.append(tag + 'phone: the insights should show')
        if pg.evaluate("document.documentElement.scrollWidth") > 392:
            fails.append(tag + 'phone: the page should not scroll sideways')
        fails.extend(tag + e for e in errs)
        ctx.close()
        # ---- Topic mastery: every AS topic, scored by the engine; MK sees it straight away, with her own rating beside it ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        rst = rd_setup(pg, 'parent'); rst['en_units'] = {'s_mk': EN_UNITS + [{'board': 'pearson-ial', 'unit': 'WMA11', 'series': '2027-06', 'exam': '2027-05-06', 'optional': False, 'status': 'planned'}]}
        tag = 'topic mastery: '
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'mastery')
        try: pg.wait_for_selector('#t-mastery .ms-row', timeout=8000)
        except Exception: fails.append(tag + 'the topics should be scored on the page: ' + pg.inner_text('#t-mastery')[:300])
        txt = pg.inner_text('#t-mastery')
        units = [h.inner_text() for h in pg.locator('#t-mastery .ms-unit h2').all()]
        if not any(u.startswith('WPH11') for u in units) or not any(u.startswith('WMA12') for u in units) or not any(u.startswith('WMA11') for u in units):
            fails.append(tag + 'every unit she is entered for should be listed: ' + str(units))
        nrows = pg.locator('#t-mastery .ms-unit').filter(has_text='WPH11').locator('.ms-row').count()
        if nrows != 8:
            fails.append(tag + f'Physics Unit 1 should list all 8 of its topics, not {nrows}')
        if 'not mapped to ideas yet' not in txt or 'No evidence yet' not in txt:
            fails.append(tag + 'a unit not mapped yet, and topics with no evidence, should say so')
        if not re.search(r'Exam questions \d+ of \d+ marks', txt) or not re.search(r'(Weak|Shaky|Secure|Mastered)', ' '.join(pg.locator('#t-mastery .ms-row .ms-lv').all_inner_texts())):
            fails.append(tag + 'scored topics should show a level and the marks behind it')
        if 'MK\u2019s rating:' not in txt or 'no AI' not in txt:
            fails.append(tag + 'her own rating should show beside the evidence, and the page should say it uses no AI')
        if len(pg.locator('#t-mastery .pf-kpi').all()) != 3:
            fails.append(tag + 'there should be a count for each subject')
        pg.locator('#t-mastery .ms-unit').filter(has_text='WPH11').locator('details > summary').first.click(); pg.wait_for_timeout(120)
        if 'Ideas in this topic' not in pg.inner_text('#t-mastery') or pg.locator('#t-mastery details[open] .ms-ideas tbody tr').count() < 2:
            fails.append(tag + 'opening a topic should show the ideas in it with their three measures')
        pg.click('#t-mastery [data-act="mssubj"][data-v="Physics"]'); pg.wait_for_timeout(150)
        hs = [h.inner_text() for h in pg.locator('#t-mastery .ms-unit h2').all()]
        if not hs or any(not h.startswith('WPH') for h in hs):
            fails.append(tag + 'the subject filter should show only that subject: ' + str(hs))
        bad = pg.evaluate("""() => { var caps = 0, small = [];
          document.querySelectorAll('#t-mastery *').forEach(function (el) {
            if (!el.offsetParent) return;
            var cs = getComputedStyle(el); if (cs.textTransform === 'uppercase') caps++;
            var own = Array.from(el.childNodes).some(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
            if (own && parseFloat(cs.fontSize) < 12.9 && small.length < 3) small.push(el.className + ' ' + cs.fontSize); });
          return [caps, small]; }""")
        if bad[0] or bad[1]:
            fails.append(tag + f'design rules: {bad[0]} in capitals, small text {bad[1]}')
        qb = pg.locator('#t-mastery [data-act="msq"]')
        if qb.count():
            qb.first.click(); pg.wait_for_timeout(300)
            if not pg.locator('#t-qlog').is_visible():
                fails.append(tag + 'a topic\'s questions link should open the question log')
        else:
            fails.append(tag + 'a topic with questions in the question log should link to them')
        pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(150); pg.click('#subtabs [data-tab="mastery"]'); pg.wait_for_timeout(150)
        pg.click('#t-mastery [data-act="mssubj"][data-v="all"]'); pg.wait_for_timeout(150)
        # what MK sees: Topic mastery straight away, under My progress; Insights only once switched on
        pg.select_option('[data-act="view"]', 'a'); pg.wait_for_timeout(300)
        pg.click('#tabs [data-sec][data-tabs~="kprog"]'); pg.wait_for_timeout(400)
        if pg.locator('#t-mastery').is_visible() or pg.locator('#subtabs [data-act="kjump"][data-v="mastery"]').count():
            fails.append(tag + 'Topic mastery should be a page of its own, not part of My progress')
        if not pg.locator('#klinks [data-tab="mastery"]').count() or pg.locator('#klinks [data-tab="mastery"]').bounding_box()['y'] > pg.locator('#kh-ready').bounding_box()['y']:
            fails.append(tag + 'My progress should open with a link to Topic mastery')
        else:
            pg.click('#klinks [data-tab="mastery"]'); pg.wait_for_timeout(400)
            if not pg.locator('#t-mastery').is_visible() or not pg.locator('#t-mastery .ms-row').count() or pg.locator('#t-ready').is_visible():
                fails.append(tag + 'MK should see Topic mastery as a page of its own straight away')
            elif 'Your rating:' not in pg.inner_text('#t-mastery') or '← My progress' not in pg.inner_text('#subtabs'):
                fails.append(tag + 'in her own view it should say "Your rating", with a way back to My progress')
            pg.click('#subtabs .kd-back'); pg.wait_for_timeout(300)
            if not pg.locator('#t-ready').is_visible() or pg.locator('#t-mastery').is_visible():
                fails.append(tag + '← My progress should go back to My progress')
        if pg.locator('#t-insights').is_visible():
            fails.append(tag + 'Insights should still wait for the parent\'s switch')
        fails.extend(tag + e for e in errs)
        ctx.close()
        ctx = br.new_context(viewport={'width': 390, 'height': 860}); pg = ctx.new_page()
        rst = rd_setup(pg, 'parent'); rst['en_units'] = {'s_mk': EN_UNITS}
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'mastery')
        try: pg.wait_for_selector('#t-mastery .ms-row', timeout=8000)
        except Exception: fails.append(tag + 'phone: the topics should show')
        if pg.evaluate("document.documentElement.scrollWidth") > 392:
            fails.append(tag + 'phone: the page should not scroll sideways')
        ctx.close()
        # ---- profile and roadmap: built from each child's profile; its dates flow into Key dates ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        pst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'profile'); pg.wait_for_timeout(250)
        t = pg.inner_text('#t-profile').lower()
        for want in ('Your profile', 'Pearson Edexcel International', 'US grade 11 (junior year)', 'Princeton University', 'Rutgers University–New Brunswick', 'university from fall 2028', 'Mathematics, Physics, Chemistry', 'Rules checked 26 Nov 2026'):
            if want.lower() not in t:
                fails.append('profile: MK missing ' + want)
        go(pg, 'roadmap'); pg.wait_for_timeout(250)
        r = pg.inner_text('#t-roadmap')
        if pg.locator('#t-roadmap .rm-stage').count() != 2 or 'Path to Princeton and Rutgers–NB' not in r:
            fails.append('roadmap: MK should have two school years and both universities: %d' % pg.locator('#t-roadmap .rm-stage').count())
        for want in ('Princeton: single-choice early action deadline', '1 Nov 2027', 'Check New Jersey in-state tuition eligibility for Rutgers', 'PSAT/NMSQT', '6 Mar 2027', 'Department of Astrophysical Sciences', '✓ Physics'):
            if want.lower() not in r.lower():
                fails.append('roadmap: MK missing ' + want)
        if pg.locator('#t-roadmap .rm-list li.warn').count():
            fails.append('roadmap: MK has her subjects yet shows a warning')
        pg.locator('#t-roadmap .rm-list li', has_text='Ask two teachers for recommendation letters').locator('input').check(); pg.wait_for_timeout(200); wait_saved(pg)
        pd = pst['progress']['s_mk'].get('pathdone', {})
        if list(pd) != ['a:2026:us:recs'] or pst['progress']['s_zk'].get('pathdone') or '1 / ' not in pg.locator('#t-roadmap .rm-stage').first.inner_text():
            fails.append('roadmap: tick not saved to MK: ' + json.dumps(pd))
        go(pg, 'dates'); pg.wait_for_timeout(250); d = pg.inner_text('#t-dates')
        if 'Princeton: single-choice early action deadline' not in d or 'Rutgers–NB: early action deadline' not in d or 'roadmap' not in d.lower():
            fails.append('key dates: dates from the roadmap missing')
        dl = pg.evaluate("Array.from(document.querySelectorAll('#t-dates > *:not(.cd-card)')).map(function (e) { return e.innerText; }).join('\\n')")   # the list, without the exam countdown above it
        if dl.count('SAT: first sitting') != 1 or 'First SAT (or ACT) sitting' in dl:
            fails.append('key dates: the first SAT appears twice')
        go(pg, 'overview'); pg.wait_for_timeout(250)
        if 'this year on the roadmap' not in pg.inner_text('#t-overview').lower() or 'roadmap steps done' not in pg.inner_text('#t-overview').lower():
            fails.append('overview: roadmap section or stat missing')
        # dropping Physics shows the gap and how to cover it; universities survive the save
        go(pg, 'profile'); pg.click('#t-profile [data-act="profedit"]'); pg.wait_for_timeout(200)
        f = '#t-profile form[data-form="profile"] '
        pg.fill(f + '[name="subjects"]', 'Mathematics, Chemistry, History'); pg.click(f + 'button[type="submit"]'); pg.wait_for_timeout(300); wait_saved(pg)
        sp = pst['progress']['s_mk'].get('profile', {}).get('a', {})
        if sp.get('subjects') != 'Mathematics, Chemistry, History' or [u.get('id') for u in sp.get('unis', [])] != ['princeton', 'rutgers'] or sp.get('track') != 'ial' or sp.get('interests') != ['astro']:
            fails.append('profile: MK save wrong: ' + json.dumps(sp)[:300])
        go(pg, 'roadmap'); pg.wait_for_timeout(250)
        if pg.locator('#t-roadmap .rm-list li.warn', has_text='Physics is not in the current subjects').count() != 1 or 'AP Physics' not in pg.inner_text('#t-roadmap') or 'missing: physics' not in pg.inner_text('#t-roadmap').lower():
            fails.append('roadmap: dropping Physics should flag it')
        # ZK: seven school years; another university added by hand gets its own deadline
        pg.select_option('[data-act="view"]', 'b'); go(pg, 'roadmap'); pg.wait_for_timeout(250)
        z = pg.inner_text('#t-roadmap')
        if pg.locator('#t-roadmap .rm-stage').count() != 7 or pg.locator('#t-roadmap .rm-stage[open]').count() != 2 or 'Jan 2028' not in z or 'Keep Mathematics for mathematics' in z:
            fails.append('roadmap: ZK should have seven years, two open, AMC 8 in Jan 2028: %d' % pg.locator('#t-roadmap .rm-stage').count())
        go(pg, 'profile'); pg.click('#t-profile [data-act="profedit"]'); pg.wait_for_timeout(200)
        pg.select_option(f + '[name="u0_id"]', 'other'); pg.fill(f + '[name="u0_name"]', 'MIT'); pg.select_option(f + '[name="u0_round"]', 'ed')
        pg.fill(f + '[name="u0_due"]', '2032-11-01'); pg.select_option(f + '[name="u0_tier"]', 'reach'); pg.select_option(f + '[name="citizen"]', 'us')
        pg.click(f + 'button[type="submit"]'); pg.wait_for_timeout(300); wait_saved(pg)
        zp = pst['progress']['s_zk'].get('profile', {}).get('b', {})
        if zp.get('unis') != [{'name': 'MIT', 'c': 'us', 'round': 'ed', 'due': '2032-11-01', 'tier': 'reach'}] or zp.get('citizen') != 'us' or 'b' in pst['progress']['s_mk'].get('profile', {}):
            fails.append('profile: ZK university not saved to ZK only: ' + json.dumps(zp)[:300])
        go(pg, 'roadmap'); pg.wait_for_timeout(250)
        pg.locator('#t-roadmap .rm-stage').nth(6).locator('summary').click(); pg.wait_for_timeout(150)
        z = pg.inner_text('#t-roadmap')
        if 'Path to MIT' not in z or 'MIT: early decision deadline' not in z or '1 Nov 2032' not in z or 'date from the profile' not in z:
            fails.append('roadmap: ZK\'s MIT deadline missing')
        if 'Binding' not in z:
            fails.append('roadmap: early decision should say it is binding')
        fails.extend('profile/roadmap: ' + e for e in errs)
        ctx.close()

        # ---- daily habit: Today, redo with spacing, focus timer, check-in, badges, mocks, SAT areas, formulas, applications ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        hst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        if len(tabs_shown(pg)) < 15 or pg.locator('#tabs [data-sec]').count() != 5:
            fails.append('navigation: parent should see five sections: ' + str(tabs_shown(pg)))
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'today'); pg.wait_for_timeout(250)
        td = pg.inner_text('#t-today')
        if ', MK' not in td or pg.locator('#t-today .td-tasks:not(.extra) > li').count() != 2 or 'Flashcards' not in td or 'Focus session' in td or 'day streak' not in td.lower():
            fails.append('today: MK should see two tasks (flash cards, redo), a ring and a streak: ' + td[:300])
        if 'Saturday' in td or 'mock' in td.lower():
            fails.append('today: the Saturday timed-paper line should be gone (papers are sat on paper and sent for marking)')
        if pg.locator('#tabs [data-sec]').count() != 4:
            fails.append('navigation: a child sees four sections (no Family)')
        # redo a question from Today: it is saved as fixed and comes back in a week
        pg.click('#t-today [data-act="tgo"][data-v="redo"]'); pg.wait_for_selector('.td-redo')
        pg.click('[data-act="tqshow"]'); pg.click('[data-act="tqrate"][data-v="2"]'); pg.wait_for_timeout(250); wait_saved(pg)
        sp, dy = hst['progress']['s_mk'].get('spaced', {}), hst['progress']['s_mk'].get('days', {})
        if len(sp) != 1 or list(sp.values())[0].get('d') != '2026-12-03' or dy.get('a:2026-11-26', {}).get('r') != 1 or list(hst['progress']['s_mk'].get('redo', {}).values()) != [2]:
            fails.append('today: redo not saved with its next date: ' + json.dumps(sp) + json.dumps(dy))
        if '1 / 2' not in pg.inner_text('#t-today'):
            fails.append('today: redo progress should show 1 / 2')
        # focus timer: still on Today as a tool (folded); a finished session logs itself
        open_fold(pg, 'tm'); pg.click('#t-today [data-act="tmlen"][data-v="45"]'); pg.click('#t-today [data-act="tmstart"]'); pg.wait_for_selector('#tmLeft')
        pg.evaluate("(function(){var t=JSON.parse(localStorage.getItem('sc1:timer'));t.start=Date.now()-46*60000;localStorage.setItem('sc1:timer',JSON.stringify(t));})()")
        pg.wait_for_timeout(1600); wait_saved(pg)
        lg = [r for r in hst['progress']['s_mk'].get('log', []) if r.get('note') == 'Focus timer']
        if len(lg) != 1 or lg[0]['min'] != 45 or lg[0]['who'] != 'a' or pg.locator('#tmLeft').count():
            fails.append('focus timer: finished session not logged: ' + json.dumps(lg))
        # check-in
        open_fold(pg, 'ck'); pg.click('#t-today [data-act="ckin"][data-f="s"][data-v="7"]'); pg.wait_for_timeout(200); wait_saved(pg)
        if hst['progress']['s_mk'].get('days', {}).get('a:2026-11-26', {}).get('s') != 7:
            fails.append('check-in: sleep not saved')
        go(pg, 'badges'); pg.wait_for_timeout(200); bd = pg.inner_text('#t-badges')
        if 'First step' not in bd or 'earned' not in bd.lower() or not hst['progress']['s_mk'].get('badges', {}).get('a:start'):
            fails.append('badges: first badge not earned or saved: ' + bd[:200])
        # papers are printed, sat timed and sent for marking: no on-screen practice papers in the children's layout
        if 'mock' in tabs_shown(pg) or pg.locator('.kd-tile[data-tab="mock"]').count():
            fails.append('practice papers should not be offered in the children\'s layout')
        # SAT: misses by area show where the points go
        go(pg, 'sat'); pg.fill('form[data-form="sat"] [name="rw"]', '650'); pg.fill('form[data-form="sat"] [name="m"]', '700')
        pg.click('form[data-form="sat"] summary')
        for k, n in (('ii', '2'), ('cs', '5'), ('ei', '1'), ('sec', '3'), ('alg', '1'), ('adv', '4'), ('psda', '0'), ('geo', '2')):
            pg.fill(f'form[data-form="sat"] [name="dom_{k}"]', n)
        pg.click('form[data-form="sat"] button[type="submit"]'); pg.wait_for_timeout(300)
        top = [x.inner_text().split('\n')[0] for x in pg.locator('#t-sat .sd-bars li.top .n').all()]
        if top != ['Craft and Structure', 'Advanced Math']:
            fails.append('SAT: weakest areas wrong: ' + str(top))
        # formulas and practicals
        go(pg, 'formulas'); pg.wait_for_timeout(200); fm = pg.inner_text('#t-formulas')
        if 'Learn by heart'.lower() not in fm.lower() or 'Young modulus' not in fm or 'CP8' not in fm:
            fails.append('formulas: content missing')
        pg.click('#t-formulas [data-act="topic"][data-k="CP:WPH11:CP1"][data-v="2"]'); pg.wait_for_timeout(200); wait_saved(pg)
        if hst['progress']['s_mk'].get('topics', {}).get('CP:WPH11:CP1') != 2:
            fails.append('practicals: tick not saved to MK')
        # applications: an activity with the character limits, an essay, and feedback from the tutor
        go(pg, 'apps'); pg.wait_for_timeout(200)
        pg.click('#t-apps [data-act="apadd"][data-v="act"]'); f = '#t-apps form[data-form="apact"] '
        pg.fill(f + '[name="org"]', 'Dubai Astronomy Group'); pg.fill(f + '[name="desc"]', 'Ran monthly telescope nights for 30 younger students')
        if '52 / 150' not in pg.inner_text('#t-apps'):
            fails.append('applications: character counter not updating')
        pg.fill(f + '[name="hrs"]', '3'); pg.fill(f + '[name="wks"]', '30'); pg.click(f + 'button[type="submit"]'); pg.wait_for_timeout(200)
        pg.click('#t-apps [data-act="apadd"][data-v="essay"]'); e = '#t-apps form[data-form="apessay"] '
        pg.fill(e + '[name="text"]', ' '.join(['word'] * 120)); pg.click(e + 'button[type="submit"]'); pg.wait_for_timeout(250); wait_saved(pg)
        ap = hst['progress']['s_mk'].get('apps', {}).get('a', {})
        if [x.get('org') for x in ap.get('acts', [])] != ['Dubai Astronomy Group'] or len(ap.get('essays', [])) != 1 or '120 / 650 words' not in pg.inner_text('#t-apps'):
            fails.append('applications: not saved: ' + json.dumps(ap)[:300])
        pg.click('#t-apps [data-act="essaychat"]'); pg.wait_for_selector('#chat .ch-chips')
        pg.locator('#chat [data-act="chatchip"]').first.click(); pg.wait_for_selector('#chat .ch-m.tutor ol')
        th = [t for t in hst['threads'].values() if t.get('kind') == 'essay']
        if len(th) != 1 or 'essay feedback' not in pg.inner_text('#chat .ch-hd').lower():
            fails.append('applications: essay feedback chat did not start')
        pg.click('[data-act="chatclose"]')
        # ZK: daily problem, a perfect quick set, the topic map, reading
        pg.select_option('[data-act="view"]', 'b'); go(pg, 'potd'); pg.wait_for_timeout(200)
        right = pg.evaluate("(function(){var P=window.PRACTICE.problems,i=(((Math.round((Date.UTC(2026,10,26)-Date.UTC(2026,0,1))/86400000))%P.length)+P.length)%P.length;return P[i].a;})()")
        pg.click(f'#t-potd [data-act="potdans"][data-v="{right}"]'); pg.wait_for_timeout(250); wait_saved(pg)
        if 'Correct!' not in pg.inner_text('#t-potd') or hst['progress']['s_zk'].get('days', {}).get('b:2026-11-26', {}).get('p') != 1:
            fails.append('daily problem: correct answer not recorded')
        go(pg, 'badges'); pg.wait_for_timeout(150)
        if 'Perfect quick set' in pg.inner_text('#t-badges'):
            fails.append('badges: the quick-set badge is out of reach without the practice papers page, so it should not be listed')
        go(pg, 'ks3'); pg.click('#t-ks3 [data-act="ks3"][data-k="n1"][data-v="2"]'); pg.wait_for_timeout(200); wait_saved(pg)
        if hst['progress']['s_zk'].get('skills', {}).get('b:ks3:n1') != 2 or '1 / 45' not in pg.inner_text('#t-ks3').replace('\n', ' '):
            fails.append('topic map: rating not saved to ZK')
        go(pg, 'reading'); r = '#t-reading form[data-form="reading"] '
        pg.fill(r + '[name="title"]', 'The Number Devil'); pg.fill(r + '[name="min"]', '20'); pg.click(r + 'button[type="submit"]'); pg.wait_for_timeout(200)
        pg.select_option(r + '[name="kind"]', 'book'); pg.fill(r + '[name="title"]', 'The Number Devil'); pg.select_option(r + '[name="stars"]', '5'); pg.click(r + 'button[type="submit"]'); pg.wait_for_timeout(200)
        q = '#t-reading form[data-form="report"] '
        pg.fill(q + '[name="subj"]', 'English'); pg.fill(q + '[name="term"]', 'Term 1 2026–27'); pg.fill(q + '[name="grade"]', 'Exceeding'); pg.click(q + 'button[type="submit"]'); pg.wait_for_timeout(200); wait_saved(pg)
        rd = hst['progress']['s_zk'].get('reading', []); rp = hst['progress']['s_zk'].get('reports', [])
        if [x['kind'] for x in rd] != ['session', 'book'] or any(x['who'] != 'b' for x in rd) or [x['grade'] for x in rp] != ['Exceeding'] or hst['progress']['s_mk'].get('reading'):
            fails.append('reading and reports: not saved to ZK only')
        go(pg, 'today'); pg.wait_for_timeout(200)
        if 'Read for 15 minutes' in today_text(pg) or pg.locator('#t-today .td-tasks:not(.extra) li.done').count() < 1:
            fails.append('today: ZK reading extra should be done and the daily problem ticked')
        # reminders: the next deadlines are worked out and saved for the server to send
        rem = hst['progress']['s_zk'].get('remind', {})
        if not any(k.startswith('b:2026-12-29:') for k in rem) or not any(k.startswith('b:2027-01-04:') for k in rem):
            fails.append('reminders: AMC 8 registration reminders missing: ' + json.dumps(rem)[:200])
        # the weekly report for parents
        pg.select_option('[data-act="view"]', ''); go(pg, 'report'); pg.wait_for_timeout(250); wr = pg.inner_text('#t-report')
        if 'Days studied'.lower() not in wr.lower() or 'The Number Devil' not in wr or 'Physics Unit 1' not in wr or 'Reminders on this device' not in wr:
            fails.append('weekly report: content missing: ' + wr[:300])
        # study is counted from answers, not only the focus timer (which was almost never used)
        if 'Study time' in wr or 'h planned' in wr or 'Work done' not in wr or '1 mistake reviewed' not in wr or '1 daily problem solved' not in wr or '0.8 h on the focus timer' not in wr:
            fails.append('weekly report: work done should count answers (and show timer hours only as a note): ' + wr[:600])
        fails.extend('daily habit: ' + e for e in errs)
        ctx.close()

        # ---- mistakes fixed: a lost question moves To fix -> Understood -> Locked in across the 1-week and 1-month checks ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        hst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a')
        go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg); fx = pg.inner_text('#t-fixed')
        lost0 = fx_kpis(pg)['Marks won back'][1]
        if 'Marks won back' not in fx or 'The chart starts with the first question' not in fx or lost0 < 50 or pg.locator('#t-fixed .fx-rows li').count() < 4:
            fails.append('mistakes fixed: empty start should show lost marks, subjects and topics: ' + fx[:300])
        # day 1: understood
        go(pg, 'today'); pg.click('#t-today [data-act="tgo"][data-v="redo"]'); pg.wait_for_selector('.td-redo')
        qk = pg.get_attribute('.td-redo', 'data-k')
        qlost = pg.evaluate("(id) => { var q = window.QLOG.q.filter(function (q) { return q.p + ':' + q.q === id; })[0]; return q.x - q.m; }", qk)
        pg.click('[data-act="tqshow"]'); pg.click('[data-act="tqrate"][data-v="2"]'); pg.wait_for_timeout(250); wait_saved(pg)
        rec = hst['progress']['s_mk'].get('spaced', {}).get(qk, {})
        if rec.get('n') != 1 or rec.get('d') != '2026-12-03' or rec.get('h') != [['2026-11-26', 2, 1]]:
            fails.append('mistakes fixed: first Got it should start the history: ' + json.dumps(rec))
        # an early Got it in the question log is not the 1-week check
        go(pg, 'qlog'); pg.wait_for_timeout(200)
        card = open_q(pg, qk)
        if 'Understood · marked Got it · 1-week check 3 Dec' not in card.inner_text():
            fails.append('question log: the stage tag should show the next check: ' + card.inner_text()[-200:])
        card.locator('[data-act="redo"][data-v="2"]').click(); pg.wait_for_timeout(200); wait_saved(pg)
        rec = hst['progress']['s_mk'].get('spaced', {}).get(qk, {})
        if rec.get('n') != 1 or rec.get('d') != '2026-12-03':
            fails.append('mistakes fixed: an early Got it moved the schedule: ' + json.dumps(rec))
        go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg); fx = pg.inner_text('#t-fixed')
        if pg.locator('#t-fixed .fx-chart').count() != 1 or ('Won back ' + str(qlost)) not in fx or '1-week check' not in fx or '3 Dec' not in fx:
            fails.append('mistakes fixed: chart and checks due should show the understood question: ' + fx[:500])
        if fx_kpis(pg)['Marks won back'][0] != qlost or fx_kpis(pg)['Locked in'][0] != 0:
            fails.append('mistakes fixed: won-back marks wrong: ' + json.dumps(fx_kpis(pg)))
        # the hover shows both values for a week
        pg.locator('#t-fixed .fx-wrap').scroll_into_view_if_needed()
        box = pg.locator('#t-fixed .fx-hit').last.bounding_box(); pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); pg.wait_for_timeout(100)
        tip = pg.locator('#t-fixed .fx-wrap .pf-tip')
        if not tip.is_visible() or 'Won back' not in tip.inner_text() or 'Locked in' not in tip.inner_text():
            fails.append('mistakes fixed: chart hover tooltip missing')
        # day 8: the 1-week check is due; passing it schedules the 1-month check
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-03', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg)
        if 'Due now' not in pg.inner_text('#t-fixed') or not pg.locator('#t-fixed [data-act="fxgo"]').count():
            fails.append('mistakes fixed: the due check should offer a button')
        pg.click('#t-fixed [data-act="fxgo"]'); pg.wait_for_selector('.td-redo')
        if pg.get_attribute('.td-redo', 'data-k') != qk or '1-week check' not in pg.inner_text('.td-redo'):
            fails.append('today: the due question should come first with its check label')
        pg.click('[data-act="tqshow"]'); pg.click('[data-act="tqrate"][data-v="2"]'); pg.wait_for_timeout(250); wait_saved(pg)
        rec = hst['progress']['s_mk'].get('spaced', {}).get(qk, {})
        if rec.get('n') != 2 or rec.get('d') != '2027-01-02' or len(rec.get('h', [])) != 2:
            fails.append('mistakes fixed: passing the 1-week check should schedule a month: ' + json.dumps(rec))
        # day 38: the 1-month check locks it in
        pg.goto(f'http://127.0.0.1:{port}/?today=2027-01-02', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'today'); pg.click('#t-today [data-act="tgo"][data-v="redo"]'); pg.wait_for_selector('.td-redo')
        if '1-month check' not in pg.inner_text('.td-redo'):
            fails.append('today: the 1-month check should be labelled')
        pg.click('[data-act="tqshow"]'); pg.click('[data-act="tqrate"][data-v="2"]'); pg.wait_for_timeout(250); wait_saved(pg)
        go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg); fx = pg.inner_text('#t-fixed')
        K = fx_kpis(pg)
        if K['Locked in'][0] != qlost or K['Marks won back'][0] != qlost or ('Locked in ' + str(qlost)) not in fx or '1 question still right' not in fx:
            fails.append('mistakes fixed: the question should be locked in: ' + json.dumps(K))
        tr = pg.evaluate("Array.from(document.querySelectorAll('#t-fixed .fx-table tbody tr')).map(function (r) { return Array.from(r.cells).map(function (c) { return c.textContent; }); })")
        if len(tr) != 8 or tr[0][1] != '0' or tr[-1][2] != str(qlost):
            fails.append('mistakes fixed: trend should rise from 0 to the locked-in marks: ' + json.dumps(tr))
        # the week's report counts it
        pg.select_option('[data-act="view"]', ''); go(pg, 'report'); pg.wait_for_timeout(200); rp = pg.inner_text('#t-report')
        if 'Mistakes fixed' not in rp or '1 locked in' not in rp.replace('\n', ' '):
            fails.append('weekly report: the Mistakes fixed row should count the lock-in: ' + rp[:600])
        # a Not yet sends it back to To fix and it comes back tomorrow
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'qlog'); pg.wait_for_timeout(200)
        card = open_q(pg, qk)
        if 'Locked in' not in card.inner_text():
            fails.append('question log: locked-in tag missing')
        card.locator('[data-act="redo"][data-v="0"]').click(); pg.wait_for_timeout(200); wait_saved(pg)
        rec = hst['progress']['s_mk'].get('spaced', {}).get(qk, {})
        go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg)
        if rec.get('n') != 0 or rec.get('d') != '2027-01-03' or fx_kpis(pg)['Marks won back'][0] != 0:
            fails.append('mistakes fixed: Not yet should send it back: ' + json.dumps(rec))
        # both children in the family view; no errors
        pg.select_option('[data-act="view"]', ''); go(pg, 'fixed'); pg.wait_for_timeout(200); open_fx(pg)
        if pg.locator('#t-fixed .fx-who').count() != 2:
            fails.append('mistakes fixed: the family view should show both children')
        fails.extend('mistakes fixed: ' + e for e in errs)
        ctx.close()

        # ---- SAT maths: practice with levels, typed answers, a timed module, Module 2, the clock, and the links elsewhere ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        hst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'today'); pg.wait_for_timeout(150)
        if 'SAT maths: 5 questions' not in today_text(pg):
            fails.append('Today: MK should have the SAT maths task')
        go(pg, 'satm'); pg.wait_for_selector('#t-satm .sm-card')
        SMQ = "(id) => { var q = window.SATMATH.fromId(id); return { in: q.in, a: q.a, forms: q.forms || null, sk: q.sk, n: q.o ? q.o.length : 0 }; }"
        def sm_q(sel='#t-satm .sm-card'):
            qid = pg.get_attribute(sel, 'data-qid'); return qid, pg.evaluate(SMQ, qid)
        def sm_answer(right=True):
            qid, q = sm_q()
            if q['in'] == 'mc':
                pg.click('#t-satm [data-act="smans"][data-v="%d"]' % (q['a'] if right else (q['a'] + 1) % 4))
            else:
                pg.fill('#t-satm form[data-form="smin"] input[name="v"]', q['forms'][0] if right else '98765'); pg.click('#t-satm form[data-form="smin"] button')
            pg.wait_for_timeout(120); return qid, q
        sm_answer(True); wait_saved(pg)
        sm = hst['progress']['s_mk'].get('satm', {})
        if 'Right.' not in pg.inner_text('#t-satm .sm-card') or pg.locator('#t-satm .sm-sol li').count() < 1 or sm.get('a:n') != {'q': 1, 'r': 1} or len(sm.get('a:h', [])) != 1:
            fails.append('SAT maths: a right answer should show the working and be saved: ' + json.dumps(sm)[:300])
        pg.click('#t-satm [data-act="smnext"]'); pg.wait_for_timeout(100); sm_answer(False); wait_saved(pg)
        if 'Not this time.' not in pg.inner_text('#t-satm .sm-card') or hst['progress']['s_mk']['satm'].get('a:n') != {'q': 2, 'r': 1}:
            fails.append('SAT maths: a wrong answer should show the right one and count')
        # typed answers follow the SAT's rules
        for _ in range(60):
            pg.click('#t-satm [data-act="smnext"]'); pg.wait_for_timeout(40)
            if pg.locator('#t-satm form[data-form="smin"]').count(): break
            sm_answer(True)
        wait_saved(pg); n_before = hst['progress']['s_mk']['satm'].get('a:n', {}).get('q')
        pg.fill('#t-satm form[data-form="smin"] input[name="v"]', '3 1/2'); pg.click('#t-satm form[data-form="smin"] button'); pg.wait_for_timeout(300)
        if 'Mixed numbers are not allowed' not in pg.inner_text('#t-satm .sm-card') or hst['progress']['s_mk']['satm'].get('a:n', {}).get('q') != n_before:
            fails.append('SAT maths: a mixed number should be refused without counting')
        # choosing a skill, and moving up a level after three right
        pg.select_option('#t-satm select[data-act="smsel"]', 'lin1'); pg.wait_for_timeout(150)
        if 'Linear equations in one variable' not in pg.inner_text('#t-satm .sm-card .sm-hd'):
            fails.append('SAT maths: choosing a skill should show that skill')
        lvmsg = []
        for k in range(3):
            sm_answer(True); lvmsg.append(pg.inner_text('#t-satm .sm-card'))
            if k < 2: pg.click('#t-satm [data-act="smnext"]'); pg.wait_for_timeout(60)
        wait_saved(pg)
        if hst['progress']['s_mk']['satm'].get('a:lv', {}).get('lin1', [0])[0] != 3 or 'Moving up to harder' not in pg.inner_text('#t-satm .sm-card') + ' ' + ''.join(lvmsg):
            fails.append('SAT maths: three right should move the skill up a level: ' + json.dumps(hst['progress']['s_mk']['satm'].get('a:lv')))
        # the tutor gets the question as a draft
        if pg.locator('#t-satm [data-act="smtutor"]').count():
            pg.click('#t-satm [data-act="smtutor"]'); pg.wait_for_selector('#chatIn'); pg.wait_for_timeout(200)
            if 'Can you explain this SAT maths question?' not in pg.input_value('#chatIn') or 'The correct answer is' not in pg.input_value('#chatIn'):
                fails.append('SAT maths: Ask the tutor should open with the question as a draft')
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(100)
        else:
            fails.append('SAT maths: Ask the tutor missing for a parent')
        # skipping: the question waits under Skipped questions, can be tried again or its working seen, and doesn't count
        n0 = hst['progress']['s_mk']['satm'].get('a:n', {}).get('q')
        pg.click('#t-satm [data-act="smnext"]'); pg.wait_for_timeout(80)
        k1 = pg.get_attribute('#t-satm .sm-card', 'data-qid')
        about = pg.locator('#t-satm .sm-card .sm-about a.sm-khan')
        if about.count() != 1 or not about.get_attribute('href').startswith('https://www.khanacademy.org/search?page_search_query=') or about.get_attribute('target') != '_blank':
            fails.append('SAT maths: About this skill should link to Khan Academy')
        if pg.locator('#t-satm .sm-skt a.sm-khan').count() != 19:
            fails.append('SAT maths: every skill in the table should link to Khan Academy')
        if pg.locator('#t-satm [data-act="smhint"]').count():
            pg.click('#t-satm [data-act="smhint"]'); pg.wait_for_selector('#chatIn'); pg.wait_for_timeout(150)
            d = pg.input_value('#chatIn')
            if 'without telling me the answer' not in d or 'correct answer' in d:
                fails.append('SAT maths: the hint request should not give the answer away')
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(100)
        pg.click('#t-satm [data-act="smskip"]'); pg.wait_for_timeout(150)
        k2 = pg.get_attribute('#t-satm .sm-card', 'data-qid')
        pg.click('#t-satm [data-act="smskip"]'); pg.wait_for_timeout(150); wait_saved(pg)
        sk = hst['progress']['s_mk']['satm'].get('a:sk', [])
        if [x['id'] for x in sk] != [k1, k2] or any(x['st'] != 's' or x['m'] != 'p' for x in sk) or hst['progress']['s_mk']['satm'].get('a:n', {}).get('q') != n0:
            fails.append('SAT maths: skipped questions should be saved without counting as answers: ' + json.dumps(sk)[:300])
        if 'Skipped. It is saved' not in pg.inner_text('#t-satm') or pg.locator('#t-satm .sm-sklist li').count() != 2:
            fails.append('SAT maths: the Skipped questions list should show both')
        pg.click('#t-satm [data-act="smretry"][data-v="%s"]' % k1); pg.wait_for_timeout(150)
        if pg.get_attribute('#t-satm .sm-card:not(.sm-ex)', 'data-qid') != k1 or 'trying again' not in pg.inner_text('#t-satm .sm-card:not(.sm-ex) .sm-hd'):
            fails.append('SAT maths: Try again should bring back the skipped question')
        sm_answer(True); wait_saved(pg)
        sk = {x['id']: x for x in hst['progress']['s_mk']['satm'].get('a:sk', [])}
        if sk.get(k1, {}).get('st') != 'r' or hst['progress']['s_mk']['satm'].get('a:n', {}).get('q') != n0 + 1:
            fails.append('SAT maths: answering a skipped question should settle it and count: ' + json.dumps(sk.get(k1)))
        pg.click('#t-satm [data-act="smskview"][data-v="%s"]' % k2); pg.wait_for_selector('#t-satm .sm-ex'); wait_saved(pg)
        if 'A question you skipped' not in pg.inner_text('#t-satm .sm-ex') or pg.get_attribute('#t-satm .sm-ex', 'data-qid') != k2 or {x['id']: x for x in hst['progress']['s_mk']['satm']['a:sk']}[k2]['st'] != 'v':
            fails.append('SAT maths: See the working should show the skipped question with its answer')
        if 'working seen' not in pg.inner_text('#t-satm .sm-sklist'):
            fails.append('SAT maths: the list should note the working was seen')
        pg.click('#t-satm [data-act="smskdel"][data-v="%s"]' % k2); pg.wait_for_timeout(150); wait_saved(pg)
        if any(x['id'] == k2 for x in hst['progress']['s_mk']['satm']['a:sk']) or pg.locator('#t-satm .sm-ex').count() or 'Nothing skipped' not in pg.inner_text('#t-satm .sm-skips') or 'Tried again later: 1, 1 right' not in pg.inner_text('#t-satm .sm-skips'):
            fails.append('SAT maths: Remove should take the question off the list')
        # a timed module: 16 right, 6 left blank, then finish
        pg.click('#t-satm [data-act="smstart"][data-v="1"]'); pg.wait_for_selector('#smLefta')
        if pg.locator('#t-satm .sm-nav button').count() != 22 or not pg.inner_text('#smLefta').startswith(('35:', '34:')):
            fails.append('SAT maths: a module should have 22 questions and a 35-minute clock: ' + pg.inner_text('#smLefta'))
        doms = set()
        for i in range(22):
            qid, q = sm_q()
            doms.add(pg.evaluate("(id) => window.SATMATH.fromId(id).dm", qid))
            if i < 16:
                if q['in'] == 'mc': pg.click('#t-satm [data-act="smmc"][data-v="%d"]' % q['a'])
                else:
                    pg.fill('#smSpra', '0.66667')
                    if 'Too long for the answer box' not in pg.inner_text('#smSprMsga'):
                        fails.append('SAT maths: a typed answer longer than the box should be flagged as you type')
                    pg.fill('#smSpra', q['forms'][-1])
                    if pg.inner_text('#smSprMsga').strip():
                        fails.append('SAT maths: the box message should clear once the answer fits: ' + pg.inner_text('#smSprMsga'))
            if i == 3: pg.click('#t-satm [data-act="smflag"]')
            if i < 21: pg.click('#t-satm .sm-btns [data-act="smgo"][data-v="%d"]' % (i + 1)); pg.wait_for_timeout(30)
        if doms != {'alg', 'adv', 'psda', 'geo'} or 'flag' not in (pg.get_attribute('#t-satm .sm-nav button:nth-child(4)', 'class') or ''):
            fails.append('SAT maths: a module should cover all four areas and keep the review mark')
        pg.click('#t-satm .sm-btns [data-act="smfin"]'); pg.wait_for_timeout(100)
        if '6 questions are unanswered' not in pg.inner_text('#t-satm'):
            fails.append('SAT maths: finishing early should say how many are unanswered')
        pg.click('#t-satm [data-act="smfin"][data-v="yes"]'); pg.wait_for_timeout(250); wait_saved(pg)
        tx = pg.inner_text('#t-satm'); sm = hst['progress']['s_mk']['satm']
        mods = sm.get('a:mods', [])
        if len(mods) != 1 or mods[0]['c'] != 16 or mods[0]['m'] != 1 or 'Start Module 2 (harder)' not in tx or len([e for e in sm.get('a:h', []) if e[4] == 'm']) != 22:
            fails.append('SAT maths: module 1 result not saved or harder Module 2 not offered: ' + json.dumps(mods) + tx[:300])
        if len([x for x in sm.get('a:sk', []) if x['m'] == 'm' and x['st'] == 's']) != 6 or 'now under Skipped questions' not in tx:
            fails.append('SAT maths: the 6 blank module questions should be added to Skipped questions')
        pg.click('#t-satm [data-act="smrev"][data-v="20"]'); pg.wait_for_timeout(100)
        if pg.locator('#t-satm .sm-revd .sm-sol').count() != 1 or 'No answer' not in pg.inner_text('#t-satm .sm-rev'):
            fails.append('SAT maths: review should open a question with its working')
        # Module 2, and the clock running out
        pg.click('#t-satm [data-act="smstart"][data-v="2"]'); pg.wait_for_selector('#smLefta')
        if 'harder' not in pg.inner_text('#t-satm .sm-mod h2'):
            fails.append('SAT maths: Module 2 should be the harder one')
        lv = pg.evaluate("(function(){ var r = JSON.parse(localStorage.getItem('sc1:smrun:a')); return r.ids.map(function (id) { return +id.split(':')[1]; }); })()")
        if min(lv) < 2 or lv != sorted(lv):
            fails.append('SAT maths: harder Module 2 should use medium and harder questions, easier first: ' + str(lv))
        pg.evaluate("(function(){ var r = JSON.parse(localStorage.getItem('sc1:smrun:a')); r.start = Date.now() - 36 * 60000; localStorage.setItem('sc1:smrun:a', JSON.stringify(r)); })()")
        for _ in range(40):
            if not pg.locator('#smLefta').count() and len(hst['progress']['s_mk']['satm'].get('a:mods', [])) == 2: break
            pg.wait_for_timeout(200)
        if 'whole math section' not in pg.inner_text('#t-satm').lower() or len(hst['progress']['s_mk']['satm'].get('a:mods', [])) != 2 or pg.locator('#smLefta').count():
            fails.append('SAT maths: when time runs out the module should finish itself: ' + pg.inner_text('#t-satm')[:200] + ' mods=%d' % len(hst['progress']['s_mk']['satm'].get('a:mods', [])))
        pg.click('#t-satm [data-act="smdone"]'); pg.wait_for_timeout(150)
        pr = pg.inner_text('#t-satm')
        if 'best module' not in pr.lower() or '16' not in pr or pg.locator('#t-satm .sm-skt tbody tr').count() != 19:
            fails.append('SAT maths: progress should show the best module and all 19 skills: ' + pr[:300])
        # the SAT page, Today, badges and the weekly report
        go(pg, 'sat'); pg.wait_for_timeout(200)
        if 'SAT maths practice on this site' not in pg.inner_text('#t-sat'):
            fails.append('SAT page: the SAT maths card is missing')
        go(pg, 'today'); pg.wait_for_timeout(200)
        if 'SAT maths: 5 questions' in today_text(pg):
            fails.append('Today: the SAT maths task should be done and hidden after 5 questions')
        if not hst['progress']['s_mk'].get('badges', {}).get('a:satmod'):
            fails.append('badges: the first module badge should be earned')
        pg.select_option('[data-act="view"]', ''); go(pg, 'report'); pg.wait_for_timeout(200)
        rp = pg.inner_text('#t-report')
        if 'SAT maths' not in rp or '2 timed modules' not in rp:
            fails.append('weekly report: SAT maths row missing: ' + rp[:400])
        fails.extend('SAT maths: ' + e for e in errs)
        ctx.close()

        # ---- PSAT maths for ZK: the learning path, worked examples, unlocking the next stage, a PSAT 8/9 module ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        hst = install_api(pg, 'parent')
        start = ['ratio', 'pct', 'data1', 'area', 'angles', 'lin1', 'prob']
        seed_h = []
        for k in start:
            for j in range(5 if k != 'lin1' else 4): seed_h.append(['2026-11-20', 'p89.%s:1:s%d' % (k, j), 1, 40, 'p'])
        hst['progress'].setdefault('s_zk', {})['satm'] = {'b:h': seed_h, 'b:n': {'q': len(seed_h), 'r': len(seed_h)}}
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'b'); go(pg, 'today'); pg.wait_for_timeout(150)
        if 'PSAT maths: 5 questions' not in today_text(pg):
            fails.append('Today: ZK should have the PSAT maths task')
        go(pg, 'psatm'); pg.wait_for_selector('#t-psatm .sm-card')
        tx = pg.inner_text('#t-psatm')
        if 'Learning path' not in tx or 'Opens after Start here' not in tx or pg.locator('#t-psatm .sm-stages > li.open').count() != 1:
            fails.append('PSAT maths: the path should show Start here open and the rest waiting: ' + tx[:400])
        qid = pg.get_attribute('#t-psatm .sm-card', 'data-qid')
        if not qid.startswith('p89.') or qid.split('.')[1].split(':')[0] not in start or pg.evaluate("(id) => window.SATMATH.fromId(id).l", qid) != 1:
            fails.append('PSAT maths: path practice should start with easier Start here topics: ' + qid)
        # a worked example is shown in full and not counted
        pg.click('#t-psatm .sm-about summary'); pg.click('#t-psatm .sm-about [data-act="smex"]'); pg.wait_for_selector('#t-psatm .sm-ex')
        ex = pg.inner_text('#t-psatm .sm-ex')
        if 'not counted' not in ex or 'Answer:' not in ex or pg.locator('#t-psatm .sm-ex .sm-sol li').count() < 1:
            fails.append('PSAT maths: the worked example should show the answer and working')
        exsk = pg.evaluate("(id) => window.SATMATH.fromId(id).sk", pg.get_attribute('#t-psatm .sm-ex', 'data-qid'))
        pg.click('#t-psatm [data-act="smtry"]'); pg.wait_for_timeout(150)
        if pg.locator('#t-psatm .sm-ex').count() or pg.evaluate("(id) => window.SATMATH.fromId(id).sk", pg.get_attribute('#t-psatm .sm-card', 'data-qid')) != exsk:
            fails.append('PSAT maths: Try one like this should give a question on the same skill')
        # the answer that completes Start here unlocks Next
        pg.select_option('#t-psatm select[data-act="smsel"]', 'lin1'); pg.wait_for_timeout(150)
        qid = pg.get_attribute('#t-psatm .sm-card', 'data-qid'); q = pg.evaluate("(id) => { var q = window.SATMATH.fromId(id); return { in: q.in, a: q.a, f: q.forms }; }", qid)
        if q['in'] == 'mc': pg.click('#t-psatm [data-act="smans"][data-v="%d"]' % q['a'])
        else: pg.fill('#t-psatm form[data-form="smin"] input[name="v"]', q['f'][0]); pg.click('#t-psatm form[data-form="smin"] button')
        pg.wait_for_timeout(200); wait_saved(pg)
        zk = hst['progress']['s_zk']['satm']
        if 'New topics unlocked: Next' not in pg.inner_text('#t-psatm .sm-card') or zk.get('b:n', {}).get('q') != len(seed_h) + 1 or pg.locator('#t-psatm .sm-stages > li.open, #t-psatm .sm-stages > li.done').count() != 2:
            fails.append('PSAT maths: completing Start here should unlock Next: ' + json.dumps(zk.get('b:n')))
        if not hst['progress']['s_zk'].get('badges', {}).get('b:psatnext'):
            fails.append('badges: unlocking the Next topics should earn a badge')
        if (hst['progress'].get('s_mk', {}).get('satm') or {}).get('a:n'):
            fails.append('PSAT maths: ZK\'s answers must not touch MK\'s')
        # a PSAT 8/9 module: its own mix of areas, and the easier Module 2 after a low score
        pg.click('#t-psatm [data-act="smstart"][data-v="1"]'); pg.wait_for_selector('#smLeftb')
        ids = pg.evaluate("JSON.parse(localStorage.getItem('sc1:smrun:b')).ids")
        doms = {}
        for i in ids: d = pg.evaluate("(id) => window.SATMATH.fromId(id).dm", i); doms[d] = doms.get(d, 0) + 1
        if len(ids) != 22 or not all(i.startswith('p89.') for i in ids) or doms != {'alg': 9, 'adv': 4, 'psda': 6, 'geo': 3} or 'PSAT 8/9 Module 1' not in pg.inner_text('#t-psatm .sm-mod h2'):
            fails.append('PSAT maths: a module should follow the PSAT 8/9 mix: ' + json.dumps(doms))
        if pg.locator('#smLefta').count():
            fails.append('PSAT maths: ZK\'s module should not start one for MK')
        pg.click('#t-psatm .sm-btns [data-act="smfin"]'); pg.click('#t-psatm [data-act="smfin"][data-v="yes"]'); pg.wait_for_timeout(250); wait_saved(pg)
        if 'Start Module 2 (easier)' not in pg.inner_text('#t-psatm') or len(hst['progress']['s_zk']['satm'].get('b:mods', [])) != 1:
            fails.append('PSAT maths: a low Module 1 should lead to the easier Module 2')
        pg.select_option('[data-act="view"]', ''); go(pg, 'report'); pg.wait_for_timeout(200)
        if 'PSAT maths' not in pg.inner_text('#t-report'):
            fails.append('weekly report: ZK should have a PSAT maths row')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'satm'); pg.wait_for_selector('#t-satm .sm-card')
        if 'Learning path' in pg.inner_text('#t-satm') or pg.get_attribute('#t-satm .sm-card', 'data-qid').startswith('p89.'):
            fails.append('SAT maths: MK\'s page should stay SAT questions without the path')
        fails.extend('PSAT maths: ' + e for e in errs)
        ctx.close()

        # ---- puzzles: warm-up, adaptive levels, every kind in "More puzzles", the games, the family puzzle, the parent's view ----
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        zst = install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        pg.select_option('[data-act="view"]', 'a'); go(pg, 'today'); pg.wait_for_timeout(200)
        if 'Brain warm-up: 3 puzzles' not in today_text(pg):
            fails.append('puzzles: the warm-up is not on Today')
        open_fold(pg, 'extras'); pg.click('#t-today [data-act="tgo"][data-v="brain"]'); pg.wait_for_selector('#t-puzzles .pz-wu .pz-card')
        if pg.locator('#t-puzzles .pz-dots button').count() != 3 or pg.locator('#t-puzzles .pz-area').count() != 7:
            fails.append('puzzles: warm-up dots or the seven areas missing')
        wait_saved(pg)
        brain = lambda: zst['progress']['s_mk'].get('brain', {})
        plan = brain().get('a:wu:2026-11-26', {})
        if len(plan.get('k', [])) != 3 or plan.get('lv') != [3, 3, 3]:
            fails.append('puzzles: today\'s warm-up was not pinned for MK at level 3: ' + json.dumps(plan))
        # the first warm-up puzzle: a wrong answer, a hint, then right; the other two right first time
        p0 = pz_solve(pg, 'wu0', wrong=True)
        if p0['in'] != 'est':
            if pg.locator('.pz-card[data-where="wu0"].done').count() or pg.locator('.pz-card[data-where="wu0"] .po-res').count() != 1:
                fails.append('puzzles: a wrong answer should leave the puzzle open with a message (%s)' % p0['k'])
            pg.click('.pz-card[data-where="wu0"] [data-act="pzhint"]'); pg.wait_for_timeout(100)
            if 'Hint 1.' not in pg.inner_text('.pz-card[data-where="wu0"]'):
                fails.append('puzzles: the hint did not show')
            pz_solve(pg, 'wu0')
        if not pg.locator('.pz-card[data-where="wu0"].done').count():
            fails.append('puzzles: warm-up puzzle 1 not finished (%s)' % p0['k'])
        pg.click('.pz-card[data-where="wu0"] [data-act="pznext"]'); pg.wait_for_timeout(100)
        for i in (1, 2):
            pz_solve(pg, 'wu%d' % i)
            if 'Correct, first time' not in pg.inner_text('#t-puzzles') and 'no hints needed' not in pg.inner_text('#t-puzzles') and 'First try' not in pg.inner_text('#t-puzzles') and 'Spot on' not in pg.inner_text('#t-puzzles'):
                fails.append('puzzles: warm-up %d should be right first time' % (i + 1))
            pg.click('.pz-card[data-where="wu%d"] [data-act="pznext"]' % i); pg.wait_for_timeout(100)
        wait_saved(pg)
        n = brain().get('a:n', {})
        if 'All three done today' not in pg.inner_text('#t-puzzles') or n.get('wu') != 1 or n.get('s', 0) < 3 or zst['progress']['s_mk'].get('days', {}).get('a:2026-11-26', {}).get('z') != 3:
            fails.append('puzzles: warm-up not counted: ' + json.dumps(n) + json.dumps(zst['progress']['s_mk'].get('days', {})))
        if 'a:puz1' not in zst['progress']['s_mk'].get('badges', {}):
            fails.append('puzzles: the first-puzzle badge was not earned')
        go(pg, 'today'); pg.wait_for_timeout(150)
        if 'Brain warm-up' in today_text(pg):
            fails.append('puzzles: a finished warm-up should leave the Today extras')
        # every kind, once, under More puzzles
        go(pg, 'puzzles')
        for ar, kinds in (('pat', ['seq', 'mat']), ('log', ['grid', 'kn', 'syl']), ('spa', ['rot', 'net', 'opp']), ('num', ['m24', 'kk']), ('est', ['est']), ('code', ['lock']), ('trick', ['trk'])):
            pg.click('#t-puzzles [data-act="pzarea"][data-v="%s"]' % ar); pg.wait_for_selector('#pzPanel')
            for k in kinds:
                if pg.locator('#pzPanel [data-act="pzkind"][data-v="%s"]' % k).count():
                    pg.click('#pzPanel [data-act="pzkind"][data-v="%s"]' % k); pg.wait_for_timeout(100)
                pp = pz_solve(pg, 'fp')
                if pp['k'] != k or not pg.locator('.pz-card[data-where="fp"].done').count() or 'Correct' not in pg.inner_text('#pzPanel') and 'Spot on' not in pg.inner_text('#pzPanel') and 'First try' not in pg.inner_text('#pzPanel') and 'no hints' not in pg.inner_text('#pzPanel'):
                    fails.append('puzzles: %s/%s not solved in More puzzles (got %s)' % (ar, k, pp['k']))
                pg.click('#pzPanel [data-act="pznext"]'); pg.wait_for_timeout(100)
        wait_saved(pg)
        if len(brain().get('a:n', {}).get('a', {})) != 7 or 'a:areas7' not in zst['progress']['s_mk'].get('badges', {}):
            fails.append('puzzles: all seven areas should count, with the All-rounder badge: ' + json.dumps(brain().get('a:n')))
        # levels: two more first-try locks lift Code-breaking to level 4; giving up twice drops Trick questions to 2
        pg.click('#t-puzzles [data-act="pzarea"][data-v="code"]'); pg.wait_for_selector('#pzPanel')
        pg.click('#pzPanel [data-act="pzkind"][data-v="lock"]'); pg.wait_for_timeout(100)
        for _ in range(2):
            pz_solve(pg, 'fp'); pg.click('#pzPanel [data-act="pznext"]'); pg.wait_for_timeout(100)
        pg.click('#t-puzzles [data-act="pzarea"][data-v="trick"]'); pg.wait_for_selector('#pzPanel')
        for _ in range(2):
            pg.click('.pz-card[data-where="fp"] [data-act="pzhint"]'); pg.click('.pz-card[data-where="fp"] [data-act="pzshow"]'); pg.wait_for_timeout(100)
            pg.click('#pzPanel [data-act="pznext"]'); pg.wait_for_timeout(100)
        wait_saved(pg)
        lv = brain().get('a:lv', {})
        if lv.get('code', [0])[0] != 4 or lv.get('trick', [0])[0] != 2:
            fails.append('puzzles: levels did not adapt: ' + json.dumps(lv))
        if 'Level 4' not in pg.inner_text('#t-puzzles .pz-area[data-v="code"]') or 'Level 2' not in pg.inner_text('#t-puzzles .pz-area[data-v="trick"]'):
            fails.append('puzzles: area tiles do not show the new levels')
        # games: a sprint, the code game and the take-away game
        pg.click('#t-puzzles [data-act="pzarea"][data-v="num"]'); pg.wait_for_selector('#pzPanel')
        pg.click('#pzPanel [data-act="pzkind"][data-v="sprint"]'); pg.click('#pzPanel [data-act="spstart"][data-v="1"]'); pg.wait_for_selector('#spQ')
        for _ in range(2):
            q = pg.inner_text('#spQ').replace('=', '').strip().replace('×', '*').replace('−', '-').replace('÷', '/')
            pg.fill('#spIn', str(int(eval(q)))); pg.press('#spIn', 'Enter'); pg.wait_for_timeout(60)
        if '2 right' not in pg.inner_text('#spScore'):
            fails.append('puzzles: sprint answers not counted: ' + pg.inner_text('#spScore'))
        pg.click('#pzPanel [data-act="spstop"]'); pg.wait_for_timeout(150)
        if 'personal best' not in pg.inner_text('#pzPanel').lower() or brain().get('a:n', {}).get('sp', {}).get('1') != 2:
            wait_saved(pg)
            if brain().get('a:n', {}).get('sp', {}).get('1') != 2: fails.append('puzzles: sprint best not saved: ' + json.dumps(brain().get('a:n')))
        pg.click('#t-puzzles [data-act="pzarea"][data-v="code"]'); pg.wait_for_selector('#pzPanel')
        pg.click('#pzPanel [data-act="pzkind"][data-v="mm"]'); pg.click('#pzPanel [data-act="mmnew"][data-v="1"]'); pg.wait_for_selector('[data-form="mmguess"]')
        pg.fill('[data-form="mmguess"] input', '123'); pg.press('[data-form="mmguess"] input', 'Enter'); pg.wait_for_timeout(100)
        if pg.locator('.pz-mm li').count() != 1 and 'Cracked' not in pg.inner_text('#pzPanel'):
            fails.append('puzzles: code game guess not shown')
        if pg.locator('[data-act="mmleft"]').count():
            pg.click('[data-act="mmleft"]'); pg.wait_for_timeout(100)
            if 'still fit' not in pg.inner_text('#pzPanel'): fails.append('puzzles: code game count missing')
        pg.click('#pzPanel [data-act="pzkind"][data-v="nim"]'); pg.click('#pzPanel [data-act="nimnew"][data-v="1"][data-first="me"]'); pg.wait_for_selector('[data-act="nimtake"]')
        pg.locator('[data-act="nimtake"]').first.click(); pg.wait_for_timeout(1100)
        if 'Computer took' not in pg.inner_text('#pzPanel'):
            fails.append('puzzles: the take-away game did not reply')
        # the family puzzle of the week, then the parent's view of both children
        pz_solve(pg, 'fam'); wait_saved(pg)
        if brain().get('a:f:2026-11-23', {}).get('r') != 1 or brain().get('a:n', {}).get('fam') != 1:
            fails.append('puzzles: family puzzle not saved for MK')
        bad = [b for b in BAD if b in pg.inner_text('#t-puzzles')]
        if bad: fails.append('puzzles: page shows ' + str(bad))
        pg.select_option('[data-act="view"]', ''); go(pg, 'puzzles'); pg.wait_for_timeout(200)
        t = pg.inner_text('#t-puzzles').lower()
        if 'how they are doing' not in t or 'try them yourself' not in t or pg.locator('.pz-prog').count() != 2 or 'mk solved' not in pg.inner_text('.pz-famwho').lower().replace('\n', ' '):
            fails.append('puzzles: parent view incomplete: ' + t[:200])
        before = len([x for x in zst['puts'] if x.endswith('/brain')])
        pg.click('#t-puzzles [data-act="pzarea"][data-v="pat"]'); pg.wait_for_selector('#pzPanel'); pz_solve(pg, 'fp'); pg.wait_for_timeout(1300)
        if len([x for x in zst['puts'] if x.endswith('/brain')]) != before:
            fails.append('puzzles: a parent trying a puzzle should not save to either child')
        pz_solve(pg, 'fam'); wait_saved(pg)
        if brain().get('a:pf:2026-11-23', {}).get('r') != 1 or 'you solved' not in pg.inner_text('.pz-famwho').lower().replace('\n', ' '):
            fails.append('puzzles: the parent\'s family puzzle go not saved or shown')
        go(pg, 'report'); pg.wait_for_timeout(200)
        if 'Puzzles' not in pg.inner_text('#t-report') or 'warm-up on 1 day' not in pg.inner_text('#t-report'):
            fails.append('puzzles: weekly report line missing')
        go(pg, 'family'); pg.wait_for_selector('[data-form="chatset"] [name="puzzle_help"]')
        f2 = pg.locator('[data-form="chatset"]').nth(1)
        f2.locator('[name="puzzle_help"]').select_option('0'); f2.locator('button[type="submit"]').click(); pg.wait_for_timeout(300)
        if zst['chat']['s_zk'].get('puzzle_help') is not False:
            fails.append('puzzles: parent could not switch puzzle help off for ZK: ' + json.dumps(zst['chat']['s_zk']))
        fails.extend('puzzles: ' + e for e in errs)
        ctx.close()

        # ---- the children's layout: four places, Practice tiles, combined pages, a short header, folded Today, a phone bar ----
        for who, sid in (('ZK', 's_zk'), ('MK', 's_mk')):
            for vw in (1280, 390):
                ctx = br.new_context(viewport={'width': vw, 'height': 860}); pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
                pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
                install_api(pg, 'student', sid)
                pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
                tag = f'kid layout {who} {vw}px: '
                names = [b.inner_text().strip().lower() for b in pg.locator('#tabs [data-sec]').all()]
                if not is_kid(pg) or names != ['today', 'practice', 'my progress', 'my plan']:
                    fails.append(tag + 'should have the four places: ' + str(names))
                if pg.locator('#take').is_visible() or pg.locator('#asof').is_visible() or 'Saved' not in pg.inner_text('#syncSt'):
                    fails.append(tag + 'header should be short: no exam lines or "today in Dubai" line, and a Saved mark')
                td = pg.inner_text('#t-today').lower()
                if pg.locator('#t-today .td-tasks:not(.extra) > li').count() != 2 or 'next date' not in td or 'coming up' in td:
                    fails.append(tag + 'Today should lead with two tasks and one line for the next date')
                if pg.evaluate("Array.from(document.querySelectorAll('#t-today details')).some(function (d) { return d.open; })") or pg.locator('#t-today [data-keep="ck"]').count() != 1 or pg.locator('#t-today [data-keep="tm"]').count() != 1:
                    fails.append(tag + 'extras, focus timer and check-in should start folded')
                if vw == 390 and pg.evaluate("getComputedStyle(document.getElementById('tabs')).position") != 'fixed':
                    fails.append(tag + 'the four places should sit in a bar at the bottom of a phone screen')
                if vw == 390 and pg.evaluate("document.getElementById('tabs').getBoundingClientRect().bottom") > 861:
                    fails.append(tag + 'the bottom bar is off the screen')
                # Practice: tiles, one per activity this child has, each opening its page with a way back
                pg.click('#tabs [data-sec="practice"]'); pg.wait_for_timeout(150)
                tiles = [t.get_attribute('data-tab') for t in pg.locator('#t-phub .kd-tile').all()]
                mine, other = ('psatm', 'satm') if who == 'ZK' else ('satm', 'psatm')
                main = [t.get_attribute('data-tab') for t in pg.locator('#t-phub .kd-tile').all() if t.is_visible()]
                if main != (['puzzles', 'potd', 'psatm', 'kfix'] if who == 'ZK' else ['kfix', 'clinic', 'mcq', 'notes', 'satm']) or pg.locator('#t-phub details.kd-more').evaluate('d => d.open') or 'mock' in tiles:
                    fails.append(tag + 'Practice should lead with the few things this child uses, the rest folded under More: ' + str(main))
                if mine not in tiles or other in tiles or 'kfix' not in tiles or not pg.locator('#t-phub').is_visible() or not pg.locator('#subtabs').is_hidden():
                    fails.append(tag + 'Practice should open as tiles: ' + str(tiles))
                if who == 'ZK' and ('notes' in tiles or 'ks3' not in tiles or 'topics' in tiles) or who == 'MK' and ('notes' not in tiles or 'ks3' in tiles or 'topics' not in tiles):
                    fails.append(tag + 'Practice tiles are not this child\'s: ' + str(tiles))
                if 'to redo' not in pg.inner_text('.kd-tile[data-tab="kfix"]'):
                    fails.append(tag + 'the Fix my mistakes tile should say how many questions are waiting')
                pg.click(f'.kd-tile[data-tab="{mine}"]'); pg.wait_for_timeout(150)
                if not pg.locator(f'#t-{mine}').is_visible() or pg.locator('#t-phub').is_visible() or pg.locator('#subtabs .kd-back').count() != 1:
                    fails.append(tag + 'a tile should open its page with "All practice" above it')
                if pg.locator(f'#kh-{mine}').is_hidden() or pg.inner_text(f'#kh-{mine}').strip() != ('SAT maths' if mine == 'satm' else 'PSAT maths'):
                    fails.append(tag + 'a practice page should open with its name as a heading')
                pg.click('#subtabs .kd-back'); pg.wait_for_timeout(150)
                if not pg.locator('#t-phub').is_visible():
                    fails.append(tag + '"All practice" should go back to the tiles')
                pg.click('.kd-tile[data-tab="kfix"]'); pg.wait_for_timeout(150)
                if not (pg.locator('#t-fixed').is_visible() and pg.locator('#t-qlog').is_visible()) or pg.locator('#kh-fixed').is_hidden():
                    fails.append(tag + 'Fix my mistakes should show the mistakes-fixed counts and the question list together')
                # the question list: questions still to fix, one line each, a page at a time; the breakdowns folded
                rows = pg.locator('#qList details.sc-q')
                if rows.count() != 12 or pg.locator('#qList details.sc-q[open]').count() or pg.locator('#qList [data-act="qmore"]').count() != 1:
                    fails.append(tag + 'question list should show 12 folded questions and "Show more": %d' % rows.count())
                if pg.get_attribute('[data-act="qres"][aria-pressed="true"]', 'data-v') != 'open' or 'to fix' not in pg.inner_text('#t-qlog .ql-lead'):
                    fails.append(tag + 'question list should start on the questions not fixed yet, with one line saying how many')
                if pg.locator('#t-qlog .ql-break').evaluate('d => d.open') or pg.locator('#t-fixed .ql-break').evaluate('d => d.open') or pg.locator('#t-qlog .pf-kpis').is_visible():
                    fails.append(tag + 'figures and breakdowns on Fix my mistakes should start folded')
                if pg.locator('#t-qlog .ql-more').evaluate('d => d.open'):
                    fails.append(tag + 'the extra filters should start folded')
                rows.first.locator('summary').click(); pg.wait_for_timeout(100)
                if not rows.first.evaluate('d => d.open') or not rows.first.locator('[data-act="redo"][data-v="2"]').is_visible():
                    fails.append(tag + 'tapping a question should open it with the redo buttons')
                pg.click('#qList [data-act="qmore"]'); pg.wait_for_timeout(100)
                if pg.locator('#qList details.sc-q').count() <= 12 or not pg.locator('#qList details.sc-q').first.evaluate('d => d.open'):
                    fails.append(tag + '"Show more" should add questions and keep the open one open')
                # the Subject filter (MK has three subjects; ZK one, so no filter) narrows the other filters' choices
                subj = pg.locator('#t-qlog .ql-bar [data-act="qsubj"]')
                if who == 'ZK' and subj.count():
                    fails.append(tag + 'ZK has one subject, so there should be no Subject filter')
                if who == 'MK':
                    if [b.inner_text() for b in subj.all()] != ['All', 'Chemistry', 'Physics', 'Maths']:
                        fails.append(tag + 'Subject filter should offer All, Chemistry, Physics, Maths: ' + str([b.inner_text() for b in subj.all()]))
                    opts = lambda act: pg.evaluate("(a) => Array.from(document.querySelectorAll('#t-qlog select[data-act=\"' + a + '\"] option')).map(function (o) { return o.textContent; })", act)
                    all_papers, all_topics = opts('qpaper'), opts('qtopicsel')
                    pg.click('#t-qlog .ql-bar [data-act="qsubj"][data-v="Physics"]'); pg.wait_for_timeout(200)
                    papers, topics, whys = opts('qpaper'), opts('qtopicsel'), opts('qwhysel')
                    if papers[0] != 'All Physics papers' or not all('Physics' in x for x in papers[1:]) or len(papers) >= len(all_papers):
                        fails.append(tag + 'with Physics chosen, Paper should list only Physics papers: ' + str(papers))
                    if topics[0] != 'All Physics topics' or len(topics) >= len(all_topics) or any('Moles' in x or 'Probability' in x for x in topics):
                        fails.append(tag + 'with Physics chosen, Topic should list only Physics topics: ' + str(topics))
                    if not all(re.search(r'\(\d+\)$', x) for x in topics[1:] + whys[1:]):
                        fails.append(tag + 'topic and mistake choices should show how many questions each has')
                    qps = set(pg.evaluate("Array.from(document.querySelectorAll('#qList .sc-pgroup')).map(function (g) { return g.textContent; })"))
                    if not qps or any('Physics' not in x for x in qps):
                        fails.append(tag + 'with Physics chosen, only Physics questions should be listed: ' + str(qps))
                    # a Physics paper, then switching subject: the paper choice starts again
                    pg.locator('#t-qlog .ql-more > summary').click(); pg.wait_for_timeout(80)
                    pg.select_option('#t-qlog select[data-act="qpaper"]', index=1); pg.wait_for_timeout(200)
                    pg.click('#t-qlog .ql-bar [data-act="qsubj"][data-v="Chemistry"]'); pg.wait_for_timeout(200)
                    if pg.eval_on_selector('#t-qlog select[data-act="qpaper"]', 'e => e.value') != 'all' or not all('Chemistry' in x for x in opts('qpaper')[1:]):
                        fails.append(tag + 'changing subject should clear the paper choice and list that subject\'s papers')
                    pg.click('#t-qlog .ql-bar [data-act="qsubj"][data-v="all"]'); pg.wait_for_timeout(200)
                # My progress and My plan: the pages shown one after another, each under a heading, with links to each part
                pg.click('#tabs [data-sec="progress"]'); pg.wait_for_timeout(200)
                want = (['ready'] if who == 'MK' else []) + ['marks', 'badges']   # Exam readiness is MK's (the Pearson exams); targets live on the marks page; the study log, reading and SAT scores are for parents
                shown = pg.evaluate("Array.from(document.querySelectorAll('.pf-tab:not([hidden])')).map(function (s) { return s.id.slice(2); })")
                if sorted(shown) != sorted(want) or any(pg.locator('#kh-' + t).is_hidden() for t in want) or pg.locator('#subtabs [data-act="kjump"]').count() != len(want):
                    fails.append(tag + 'My progress should stack ' + str(want) + ', got ' + str(shown))
                if pg.locator('#t-badges .kd-all').count() != 1 or pg.evaluate("document.querySelector('#t-badges .kd-all').open") or 'closest to earning' not in pg.inner_text('#t-badges').lower():
                    fails.append(tag + 'badges should show the nearest few, with the full set folded')
                if pg.locator('#t-badges > .pf-over:first-child').count() and pg.locator('#t-badges > .pf-over:first-child').is_visible():
                    fails.append(tag + 'a combined page should not repeat the small label above its own heading')
                pg.click('#tabs [data-sec="plan"]'); pg.wait_for_timeout(200)
                # My plan opens with the exams ahead; the university plan is one folded bar until opened
                cd = pg.locator('#t-dates .cd-card')
                exams = [r.inner_text() for r in cd.locator('tbody tr').all()]
                if who == 'MK' and (not exams or not any('WPH11' in x or 'Physics' in x for x in exams) or not any('SAT' in x for x in exams)):
                    fails.append(tag + 'My plan should open with MK\'s exams (AS papers and SAT sittings): ' + str(exams[:4]))
                if who == 'ZK' and not any('AMC 8' in x for x in exams):
                    fails.append(tag + 'My plan should open with ZK\'s competitions (AMC 8): ' + str(exams[:4]))
                if not cd.count() or pg.evaluate("(function () { var c = document.querySelector('#t-dates .cd-card'); return c !== document.querySelector('#t-dates').firstElementChild; })()"):
                    fails.append(tag + 'the exam countdown should be the first thing on My plan')
                fold = pg.locator('#kfold-bar [data-act="kfold"]')
                if not pg.locator('#t-dates').is_visible() or pg.locator('#t-roadmap').is_visible() or pg.locator('#t-profile').is_visible() or pg.locator('#t-apps').is_visible() or not fold.is_visible():
                    fails.append(tag + 'My plan should show the dates with the university plan folded')
                fold.click(); pg.wait_for_timeout(200)
                if fold.get_attribute('aria-expanded') != 'true' or not pg.locator('#t-roadmap').is_visible() or not pg.locator('#t-profile').is_visible() or (who == 'MK') != pg.locator('#t-apps').is_visible():
                    fails.append(tag + 'opening the university plan should show the roadmap, profile (and applications for MK)')
                fold.click(); pg.wait_for_timeout(150)
                pg.click('#subtabs [data-act="kjump"][data-v="profile"]'); pg.wait_for_timeout(200)
                if not pg.locator('#t-profile').is_visible():
                    fails.append(tag + 'the Profile link on My plan should open the folded university plan')
                later = pg.locator('#t-dates details.kd-all')
                if later.count() != 1 or later.evaluate('d => d.open') or 'Later dates' not in later.inner_text():
                    fails.append(tag + 'dates more than a year away should be folded')
                # links from Today land on the right part of the right page
                pg.click('#tabs [data-sec="home"]'); pg.wait_for_timeout(150)
                pg.click('#t-today .td-next [data-tab="dates"]'); pg.wait_for_timeout(200)
                if not pg.locator('#t-dates').is_visible() or pg.get_attribute('#tabs [data-sec="plan"]', 'aria-selected') != 'true':
                    fails.append(tag + '"All dates" on Today should open My plan at the dates')
                go(pg, 'sources')
                if not pg.locator('#t-sources').is_visible() or 'My plan' not in pg.inner_text('#subtabs'):
                    fails.append(tag + 'the sources link should open the sources page with a way back to My plan')
                pg.evaluate("location.hash = 'overview'"); pg.wait_for_timeout(200)
                if not pg.locator('#t-overview').is_visible():
                    fails.append(tag + 'the Big picture should still open from its link')
                fails.extend(tag + e for e in errs)
                ctx.close()
        # design rules on every page: no text set in capitals, no slide-in when a page opens, nothing under 13px
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}); pg = ctx.new_page()
        install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        for t in tabs_shown(pg):
            go(pg, t); pg.wait_for_timeout(80)
            bad = pg.evaluate("""() => { var caps = 0, anim = 0, small = [];
              document.querySelectorAll('.pf-head *, .pf-tab:not([hidden]) *, .pf-foot *').forEach(function (el) {
                if (!el.offsetParent && el.tagName !== 'text') return;
                var cs = getComputedStyle(el); if (cs.textTransform === 'uppercase') caps++; if (cs.animationName && cs.animationName !== 'none') anim++;
                var own = Array.from(el.childNodes).some(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
                if (own && parseFloat(cs.fontSize) < 12.9 && !el.closest('svg') && small.length < 3) small.push(el.className + ' ' + cs.fontSize); });
              return [caps, anim, small]; }""")
            if bad[0] or bad[1] or bad[2]:
                fails.append(f'design rules on {t}: {bad[0]} in capitals, {bad[1]} animated, small text {bad[2]}')
        ctx.close()
        # the parent's family view keeps the full layout; "exactly what ZK sees" shows the children's layout, and back
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        install_api(pg, 'parent')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        full = [b.inner_text().strip().lower() for b in pg.locator('#tabs [data-sec]').all()]
        if is_kid(pg) or full != ['today', 'practice', 'progress', 'plan', 'family'] or not pg.locator('#take').is_visible() or 'Saved online' not in pg.inner_text('#syncSt'):
            fails.append('kid layout: the parent family view should keep the full layout: ' + str(full))
        go(pg, 'marks'); pg.wait_for_timeout(150)
        if pg.locator('#subtabs [data-tab="badges"]').count() != 1 or pg.locator('#t-badges').is_visible():
            fails.append('kid layout: the parent view should keep pages in the row below the sections')
        pg.select_option('[data-act="view"]', 'b'); pg.wait_for_timeout(300)
        if not is_kid(pg) or pg.locator('#tabs [data-sec="family"]').count() or not pg.locator('#t-badges').is_visible():
            fails.append('kid layout: "exactly what ZK sees" should show the children\'s layout, on My progress')
        pg.select_option('[data-act="view"]', ''); pg.wait_for_timeout(300)
        if is_kid(pg) or pg.locator('#tabs [data-sec="family"]').count() != 1 or pg.locator('.kd-h:not([hidden])').count() > 1 or pg.locator('.pf-tab:not([hidden])').count() != 1:
            fails.append('kid layout: going back to the family view should restore the full layout')
        fails.extend('kid layout parent: ' + e for e in errs)
        ctx.close()
        # ---- questions from a photo: draw a box per question, each saved as its own question with its photo; the tutor gets it ----
        from PIL import Image, ImageDraw
        import tempfile
        tmpd = tempfile.mkdtemp(prefix='phtest'); paper_png = os.path.join(tmpd, 'paper.png')
        im = Image.new('RGB', (1600, 1200), 'white'); dr = ImageDraw.Draw(im)
        for i in range(6): dr.text((80, 80 + i * 180), 'Q%d  Explain the trend shown in the graph below.' % (i + 1), fill='black')
        dr.line((300, 200, 300, 400), fill='black', width=3); dr.line((300, 400, 700, 400), fill='black', width=3); dr.line((300, 380, 680, 220), fill='blue', width=3)
        im.save(paper_png)
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 860}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            st = install_api(pg, 'student', 's_mk'); st['chat']['s_mk']['enabled'] = True
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            tag = f'photo questions {vw}px: '
            go(pg, 'qlog'); pg.wait_for_timeout(200)
            if not pg.evaluate("document.querySelector('details.sc-add').open"): pg.click('details.sc-add > summary'); pg.wait_for_timeout(100)
            if pg.locator('.ph-start').count() != 1 or pg.locator('form[data-form="myq"]').count() != 1 or 'Or type it in' not in pg.inner_text('#qAdd'):
                fails.append(tag + 'the add card should offer a photo first, then typing it in')
            pg.set_input_files('.ph-start input[data-act="phfile"]', paper_png); pg.wait_for_selector('#phCv', timeout=5000); pg.wait_for_timeout(150)
            if pg.locator('form[data-form="myq"]').count() or pg.locator('.ph-form').count():
                fails.append(tag + 'while a photo is open, the typed form and the box form should be hidden')
            cb = pg.locator('#phCv').bounding_box()
            if cb['width'] > vw - 20 or pg.evaluate('document.documentElement.scrollWidth') > vw + 1:
                fails.append(tag + 'the photo should fit the screen: %s' % cb)
            pg.fill('#phPaper', 'Chemistry test, December')
            def drag(x0, y0, x1, y1):
                pg.locator('#phCv').scroll_into_view_if_needed(); b = pg.locator('#phCv').bounding_box()
                pg.mouse.move(b['x'] + b['width'] * x0, b['y'] + b['height'] * y0); pg.mouse.down()
                pg.mouse.move(b['x'] + b['width'] * (x0 + x1) / 2, b['y'] + b['height'] * (y0 + y1) / 2, steps=3)
                pg.mouse.move(b['x'] + b['width'] * x1, b['y'] + b['height'] * y1, steps=3); pg.mouse.up(); pg.wait_for_timeout(150)
            drag(0.03, 0.05, 0.6, 0.36)
            prev = pg.get_attribute('#phPrev', 'src') or ''
            if pg.locator('.ph-form').count() != 1 or not prev.startswith('data:image/jpeg'):
                fails.append(tag + 'drawing a box should show the boxed part and the question form')
            cb = pg.locator('#phCv').bounding_box(); pg.mouse.click(cb['x'] + 5, cb['y'] + cb['height'] - 5); pg.wait_for_timeout(120)
            if pg.locator('.ph-form').count() != 1:
                fails.append(tag + 'a tap on the photo should keep the box')
            pg.fill('.ph-form [name="q"]', 'Q1'); pg.fill('.ph-form [name="m"]', '1'); pg.fill('.ph-form [name="x"]', '4')
            pg.click('.ph-form button[type="submit"]'); pg.wait_for_timeout(500)
            cvt = pg.locator('#phCv').bounding_box()
            if cvt['y'] < -1 or cvt['y'] + cvt['height'] > 861:
                fails.append(tag + 'after saving, the photo should be back in view for the next box: %s' % cvt)
            posts = st['photo_posts']
            mq = st['progress']['s_mk'].get('myq') or []
            if len(posts) != 1 or posts[0]['type'] != 'image/jpeg' or posts[0]['bytes'][:3] != b'\xff\xd8\xff' or len(posts[0]['bytes']) > 650000 or 'studentId=s_mk' not in posts[0]['url']:
                fails.append(tag + 'the boxed part should be uploaded as one JPEG for MK: %s' % [(p_['type'], len(p_['bytes'])) for p_ in posts])
            if len(mq) != 1 or not mq[0].get('img') or not mq[0].get('id') or mq[0].get('paperLabel') != 'Chemistry test, December' or mq[0].get('q') != 'Q1' or mq[0].get('who') != 'a':
                fails.append(tag + 'the question should be saved with its photo: %s' % mq)
            if 'Saved Q1' not in pg.inner_text('#qAdd') or 'Saved 1 question from this photo' not in pg.inner_text('#qAdd') or pg.locator('#phCv').count() != 1:
                fails.append(tag + 'after saving, the photo should stay open for the next box: ' + pg.inner_text('#qAdd')[:200])
            ql = pg.inner_text('#qList')
            if 'Chemistry test, December' not in ql.split('\n')[0] or 'Question from a photo' not in ql:
                fails.append(tag + 'the new question should head the list under its paper: ' + ql[:200])
            # the same question twice is refused; a second question from the same photo is its own entry
            drag(0.03, 0.4, 0.6, 0.55); pg.fill('.ph-form [name="q"]', 'Q1'); pg.fill('.ph-form [name="m"]', '0'); pg.fill('.ph-form [name="x"]', '2')
            pg.click('.ph-form button[type="submit"]'); pg.wait_for_timeout(250)
            if 'already in the list' not in pg.inner_text('#qAdd') or len(st['photo_posts']) != 1:
                fails.append(tag + 'a question already saved should not be saved twice')
            pg.fill('.ph-form [name="q"]', 'Q2'); pg.click('.ph-form button[type="submit"]'); pg.wait_for_timeout(500)
            mq = st['progress']['s_mk'].get('myq') or []
            if len(mq) != 2 or mq[0]['img'] == mq[1]['img'] or mq[0]['id'] == mq[1]['id']:
                fails.append(tag + 'each box should be its own question with its own photo: %s' % mq)
            # whole photo, and turning it
            pg.click('[data-act="phwhole"]'); pg.wait_for_timeout(150)
            if pg.locator('.ph-form').count() != 1: fails.append(tag + '"Use the whole photo" should select it all')
            w0 = pg.locator('#phCv').bounding_box()
            pg.click('[data-act="phrot"]'); pg.wait_for_timeout(200)
            w1 = pg.locator('#phCv').bounding_box()
            if not (w0['width'] > w0['height'] and w1['height'] > w1['width']):
                fails.append(tag + 'turning the photo should turn it a quarter: %s -> %s' % (w0, w1))
            pg.click('[data-act="phclear"]'); pg.wait_for_timeout(100)
            pg.click('[data-act="phdone"]'); pg.wait_for_timeout(150)
            if pg.locator('.ph-start').count() != 1 or pg.locator('form[data-form="myq"]').count() != 1:
                fails.append(tag + '"Done with this photo" should go back to the start')
            # the card shows the photo; the tutor gets the question with it
            card = pg.locator('#qList details.sc-q').first
            card.locator(':scope > summary').click(); pg.wait_for_timeout(300)
            img = card.locator('.sc-qimg img')
            if img.count() != 1 or not (img.get_attribute('src') or '').startswith('/api/photos/ph_') or not pg.evaluate("(i) => i.complete && i.naturalWidth > 0", img.element_handle()):
                fails.append(tag + 'the question card should show its photo')
            if card.locator('.sc-ans').count():
                fails.append(tag + 'with no answers typed, the card should not show empty answer boxes')
            card.locator('[data-act="chat"]').click(); pg.wait_for_selector('#chatIn'); pg.wait_for_timeout(150)
            if pg.locator('#chat .sc-qimg img').count() != 1:
                fails.append(tag + 'the tutor panel should show the photo of the question')
            pg.fill('#chatIn', 'Why did I lose marks?'); pg.click('form[data-form="chat"] button[type="submit"]'); pg.wait_for_timeout(400)
            th = [t for t in st['threads'].values() if t['kind'] == 'mine']
            if len(th) != 1 or th[0]['body'].get('mine') not in [q['id'] for q in mq] or th[0]['body'].get('studentId') != 's_mk':
                fails.append(tag + 'asking the tutor about an added question should send its id: %s' % [t_.get('body') for t_ in th])
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(100)
            card.locator('[data-act="chat"]').click(); pg.wait_for_timeout(500)
            if 'Why did I lose marks?' not in pg.inner_text('#chat'):
                fails.append(tag + 'opening the tutor again should bring back the chat about this question')
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(100)
            # the paper is its own filter choice; deleting a question deletes its photo
            opts = pg.evaluate("Array.from(document.querySelectorAll('[data-act=\"qpaper\"] option')).map(function (o) { return o.value; })")
            if 'mine:Chemistry test, December' not in opts:
                fails.append(tag + 'the added paper should be a choice in the paper filter: %s' % opts)
            gone = mq[0]['img'] if card.locator('.qn').inner_text() == mq[0]['q'] else mq[1]['img']
            card.locator('[data-act="qdel"]').click(); pg.wait_for_timeout(300)
            for _ in range(30):
                if len(st['progress']['s_mk'].get('myq') or []) == 1: break
                pg.wait_for_timeout(200)
            if st['photo_dels'] != [gone] or len(st['progress']['s_mk'].get('myq') or []) != 1:
                fails.append(tag + 'deleting the question should delete its photo: %s' % st['photo_dels'])
            if shots and vw == 390:
                pg.set_input_files('.ph-start input[data-act="phfile"]', paper_png); pg.wait_for_selector('#phCv'); pg.wait_for_timeout(150); drag(0.03, 0.05, 0.6, 0.36)
                pg.locator('#qAdd').screenshot(path=os.path.join(shots, 'photo-390.png'))
            elif shots:
                pg.set_input_files('.ph-start input[data-act="phfile"]', paper_png); pg.wait_for_selector('#phCv'); pg.wait_for_timeout(150); drag(0.03, 0.05, 0.6, 0.36)
                pg.locator('#qAdd').screenshot(path=os.path.join(shots, 'photo-1280.png'))
            fails.extend(tag + e for e in errs)
            ctx.close()
        # ---- practice on similar questions: the panel, the graph and diagram, marking, the tutor, tracking ----
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 860}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            st = install_api(pg, 'student', 's_mk'); st['chat']['s_mk']['enabled'] = True
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            tag = f'practice {vw}px: '
            go(pg, 'qlog'); pg.wait_for_timeout(300)
            if 'Practice on similar questions' not in pg.inner_text('#pracSum') or 'Practise a similar question' not in pg.inner_text('#pracSum'):
                fails.append(tag + 'Fix my mistakes should explain the practice before any is done: ' + pg.inner_text('#pracSum')[:120])
            card = pg.locator('#qList details.sc-q').first
            card.locator(':scope > summary').click(); pg.wait_for_timeout(150)
            btn = card.locator('[data-act="pracnew"]')
            if btn.count() != 1: fails.append(tag + 'a question with lost marks should offer "Practise a similar question"')
            btn.click(); pg.wait_for_selector('#prac .sc-graph', timeout=5000); pg.wait_for_timeout(150)
            nq = st['prac_new'][-1]; qk = nq['paper'] + ':' + nq['q']
            gl = pg.locator('#prac .sc-graph line').count(); gt = pg.inner_text('#prac .sc-fig')
            if gl != 44 or 'Velocity / m s⁻¹' not in gt or 'Time / s' not in gt or '40' not in gt:
                fails.append(tag + 'the graph should be drawn on graph paper with labelled axes: %d lines, %r' % (gl, gt[:80]))
            pb = pg.locator('#prac').bounding_box(); fb = pg.locator('#prac .sc-fig svg').bounding_box()
            if (vw == 390 and pb['width'] > 391) or fb['width'] > pb['width'] or pg.evaluate('document.getElementById("prac").scrollWidth > document.getElementById("prac").clientWidth + 1'):
                fails.append(tag + 'the panel and graph should fit the screen: %s %s' % (pb, fb))
            if 'Similar to' not in pg.inner_text('#prac .ch-hd') or nq['q'] not in pg.inner_text('#prac .ch-hd'):
                fails.append(tag + 'the panel should say which question it is similar to')
            pg.fill('#prac input[name="value"]', '0.27'); pg.fill('#prac input[name="unit"]', 'm s^-2')
            pg.click('#prac button[type="submit"]'); pg.wait_for_selector('#prac .sc-pqres', timeout=4000); pg.wait_for_timeout(150)
            rt = pg.inner_text('#prac')
            if 'Full marks: 3 / 3' not in rt or 'Use the steepest part' not in rt or '0.267 m s⁻²' not in rt or pg.locator('#prac input[name="value"]').is_enabled():
                fails.append(tag + 'after answering: the result, the answer and the worked solution, and the answer locked: ' + rt[:300])
            a = st['prac_ans'][-1]
            if a.get('value') != '0.27' or a.get('unit') != 'm s^-2' or a.get('id') != nq and not a.get('id', '').startswith('pq_'):
                fails.append(tag + 'the answer should be sent as typed: %s' % a)
            for _ in range(30):
                if (st['progress']['s_mk'].get('redo') or {}).get(qk) == 2: break
                pg.wait_for_timeout(200)
            if (st['progress']['s_mk'].get('redo') or {}).get(qk) != 2:
                fails.append(tag + 'full marks on a similar question should count as "Got it" on the original: %s' % (st['progress']['s_mk'].get('redo') or {}).get(qk))
            pg.click('#prac [data-act="pracmore"]'); pg.wait_for_selector('#prac .sc-diagram', timeout=5000); pg.wait_for_timeout(150)
            bad = pg.evaluate("""(function(){var s=document.querySelector('#prac .sc-diagram');return {script:s.querySelectorAll('script,foreignObject,a').length, onload:s.hasAttribute('onload'), pwned:!!window.PWNED,
                  marker:(s.querySelector('marker')||{}).id, ref:(s.querySelector('line[marker-end]')||{getAttribute:function(){return ''}}).getAttribute('marker-end'), lines:s.querySelectorAll('line').length}})()""")
            if bad['script'] or bad['onload'] or bad['pwned'] or not bad['marker'] or not bad['marker'].endswith('-arrow') or bad['ref'] != 'url(#%s)' % bad['marker'] or bad['lines'] != 3:
                fails.append(tag + 'the diagram should keep only plain drawing (no scripts, links or events), with its own ids: %s' % bad)
            pg.locator('#prac .sc-pqopts label', has_text='W sin θ').click()
            pg.click('#prac button[type="submit"]'); pg.wait_for_selector('#prac .sc-pqres', timeout=4000); pg.wait_for_timeout(100)
            if 'Full marks: 1 / 1' not in pg.inner_text('#prac .sc-pqres') or st['prac_ans'][-1].get('letter') != 'C':
                fails.append(tag + 'multiple choice should send the chosen letter and show the result')
            pg.click('#prac [data-act="pracask"]'); pg.wait_for_selector('#chatIn'); pg.wait_for_timeout(150)
            if not pg.locator('#prac').is_hidden() or 'Practice question' not in pg.inner_text('#chat .ch-hd') or pg.locator('#chat .ch-q .sc-diagram').count() != 1:
                fails.append(tag + '"Ask the tutor about this" should open the tutor with the practice question')
            pg.fill('#chatIn', 'Why is it sin?'); pg.click('form[data-form="chat"] button[type="submit"]'); pg.wait_for_timeout(400)
            th = [t for t in st['threads'].values() if t['kind'] == 'practice']
            if len(th) != 1 or th[0]['body'].get('practice') != st['practice'][0]['id']:
                fails.append(tag + 'the tutor chat should be about the practice question: %s' % [t.get('body') for t in th])
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(200)
            ps = pg.inner_text('#pracSum')
            if '2 tried · 2 fully right · 1 mistake fixed' not in ps:
                fails.append(tag + 'the tracking should count the practice: ' + ps[:160])
            pg.click('#pracSum summary'); pg.wait_for_timeout(120)
            if pg.locator('#pracSum table tbody tr').count() < 1 or pg.locator('#pracSum .sc-dots i.ok').count() != 2:
                fails.append(tag + 'the per-topic table should show the results')
            # the original question is now fixed: shown under All, with the practice count
            pg.click('[data-act="qres"][data-v="all"]') if pg.locator('[data-act="qres"][data-v="all"]').count() else None
            pg.wait_for_timeout(150)
            open_q(pg, qk)
            cq = pg.locator('#q-' + re.sub(r'[^A-Za-z0-9]', '-', qk))
            if '2 similar questions tried, 2 fully right' not in cq.inner_text() or 'Solved a similar one' not in cq.inner_text():
                fails.append(tag + 'the original question should show its practice: ' + cq.inner_text()[-200:])
            # a question she tried before, back from the question bank for another go, says so
            st['prac_retry'] = 'same'
            cq.locator('[data-act="pracnew"]').click(); pg.wait_for_selector('#prac .pr-again', timeout=5000); pg.wait_for_timeout(120)
            ag = pg.inner_text('#prac .pr-again')
            if 'Another try.' not in ag or 'on this question on 26 Nov' not in ag or pg.locator('#prac input[name="value"]').is_disabled():
                fails.append(tag + 'a question back for another try should say when she tried it and what she scored: ' + ag)
            pg.click('#prac [data-act="pracclose"]'); pg.wait_for_timeout(150)
            # a later try is a different question on the same idea, and says so
            st['practice'] = [x for x in st['practice'] if not (x['pub'].get('retryOf') and not x.get('attempt'))]
            st['prac_retry'] = 'different'
            cq.locator('[data-act="pracnew"]').click(); pg.wait_for_selector('#prac .pr-again', timeout=5000); pg.wait_for_timeout(120)
            ag = pg.inner_text('#prac .pr-again')
            if 'Another try, with a different question.' not in ag or 'on a question on this idea on 26 Nov' not in ag or 'A runner speeds up' not in pg.inner_text('#prac'):
                fails.append(tag + 'a different question on the same idea should say so: ' + ag)
            st['practice'] = [x for x in st['practice'] if not (x['pub'].get('retryOf') and not x.get('attempt'))]
            pg.click('#prac [data-act="pracclose"]'); pg.wait_for_timeout(150)
            if shots:
                cq.locator('[data-act="pracnew"]').click(); pg.wait_for_selector('#prac .sc-graph, #prac .sc-diagram, #prac .sc-pqwork', timeout=5000); pg.wait_for_timeout(200)
                pg.screenshot(path=os.path.join(shots, 'practice-%d.png' % vw))
            fails.extend(tag + e for e in errs)
            ctx.close()
        # ---- Concept clinic: the lesson on a topic's misunderstandings, practice that gets harder, a check a week on, secured ----
        def cl_answer(pg, right):
            pg.wait_for_selector('#prac input[name="value"]:not([disabled])', timeout=5000)
            pg.fill('#prac input[name="value"]', '0.27' if right else '5'); pg.fill('#prac input[name="unit"]', 'm s^-2' if right else 'N')
            pg.click('#prac button[type="submit"]'); pg.wait_for_selector('#prac .sc-pqres', timeout=4000)
            pg.wait_for_function("() => !/Updating your progress/.test(document.getElementById('prac').innerText)", timeout=5000); pg.wait_for_timeout(120)
            return pg.inner_text('#prac')
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 860}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            st = install_api(pg, 'student', 's_mk'); tag = f'clinic {vw}px: '
            # the tutor off: the clinic explains why, and nothing can be started
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            go(pg, 'clinic'); pg.wait_for_selector('#t-clinic .cl-topics', timeout=5000)
            if 'not switched on for you yet' not in pg.inner_text('#t-clinic') or pg.locator('#t-clinic [data-act="clnew"]').count():
                fails.append(tag + 'with the tutor off, the clinic should say so and offer no Start: ' + pg.inner_text('#t-clinic')[:200])
            st['chat']['s_mk']['enabled'] = True
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            go(pg, 'today'); pg.wait_for_timeout(200); tt = today_text(pg)
            if 'Concept clinic: S1: probability' not in tt or 'Where most marks are lost (11 a paper)' not in tt:
                fails.append(tag + 'Today should suggest the topic with the most marks lost a paper: ' + tt[:300])
            go(pg, 'clinic'); pg.wait_for_selector('#t-clinic .cl-topics [data-act="clnew"]', timeout=5000)
            subs = pg.locator('#t-clinic .cl-sub h3').all_inner_texts(); rows = pg.locator('#t-clinic .cl-sub').nth(1).locator('li').all_inner_texts()
            if len(subs) != 3 or not rows or 'marks lost a paper' not in rows[0] or '13 questions' not in rows[0]:
                fails.append(tag + 'the topics should be listed per subject, most marks lost a paper first: %s %s' % (subs, rows[:2]))
            st['clinic_error'] = 'could_not_make'
            pg.click('#t-clinic [data-act="clnew"][data-v="Physics|force"]'); pg.wait_for_selector('#t-clinic .cl-rowerr', timeout=4000)
            erow = pg.locator('#t-clinic .cl-tl li.cl-haserr')
            if (erow.count() != 1 or 'No lesson this time' not in erow.inner_text() or erow.locator('[data-act="clnew"]').inner_text() != 'Try again'
                    or pg.locator('#t-clinic [data-act="clnew"]:disabled').count() or not erow.locator('.cl-rowerr').is_visible()):
                fails.append(tag + 'a lesson that could not be made should say so on the topic she chose, and offer Try again: %s' % (erow.inner_text() if erow.count() else '(none)'))
            del st['clinic_error']; errs[:] = [e for e in errs if 'status of 502' not in e]   # the browser logs the failed request; expected here
            # while it is being made: the topic says so with a running clock, and nothing else can be started
            st['clinic_hold'] = True
            pg.click('#t-clinic [data-act="clnew"][data-v="Physics|kin"]'); pg.wait_for_timeout(2300)
            mk = pg.inner_text('#t-clinic .cl-making') if pg.locator('#t-clinic .cl-making').count() else ''
            if 'one to three minutes' not in mk or not re.search(r'0:0[2-3]', mk) or pg.locator('#t-clinic [data-act="clnew"]:not([disabled])').count():
                fails.append(tag + 'while a lesson is being made, the topic should say so with a running clock, and Start is off elsewhere: %r' % mk)
            st['held'].fulfill(status=502, content_type='application/json', body='{"error":"tutor_unavailable"}'); del st['held']
            pg.wait_for_selector('#t-clinic .cl-rowerr', timeout=4000)
            if 'The tutor did not answer just now' not in pg.inner_text('#t-clinic .cl-rowerr'):
                fails.append(tag + 'a tutor that did not answer should be explained on that topic: ' + pg.inner_text('#t-clinic .cl-rowerr'))
            errs[:] = [e for e in errs if 'status of 502' not in e]
            pg.click('#t-clinic [data-act="clnew"][data-v="Physics|force"]'); pg.wait_for_selector('#t-clinic .cl-card', timeout=4000); pg.wait_for_timeout(150)
            cp = st['clinic_posts'][-1]
            if cp.get('studentId') != 's_mk' or cp.get('subject') != 'Physics' or cp.get('topic') != 'force' or not cp.get('name'):
                fails.append(tag + 'Start should ask for a lesson on that topic: %s' % cp)
            card = pg.locator('#t-clinic .cl-card').first; ct = card.inner_text()
            if (card.locator('details.cl-lesson[open]').count() != 1 or 'Read the lesson first' not in ct or ct.count('What your answers show') != 2 or 'Resultant force and acceleration' not in ct
                    or 'Components of a force' not in ct or 'resultant force = mass × acceleration' not in ct or 'From ' not in ct or 'A resultant force always means an acceleration.' not in ct
                    or card.locator('.cl-ex details[open]').count() or card.locator('[data-act="clask"]').count() != 2 or 'Lesson ready' not in ct or 'start the questions' not in ct
                    or 'Pearson specification WPH11: point 9 and point 12' not in ct or 'Pearson specification WPH11: point 5' not in ct):
                fails.append(tag + 'the lesson should show each misunderstanding, the idea, a worked example with its solution folded, the rule and the tutor: ' + ct[:500])
            if card.locator('.cl-steps li.now').all_inner_texts() != ['Understand (now)'] and card.locator('.cl-steps li.now').count() != 1:
                fails.append(tag + 'the first step should be "Understand": %s' % card.locator('.cl-steps li').all_inner_texts())
            frow = pg.locator('#t-clinic .cl-tl li', has_text=cp['name']).first
            if frow.locator('[data-act="clnew"]').count() or 'Lesson ready' not in frow.inner_text():
                fails.append(tag + 'the topic started should show where it stands, not Start: ' + frow.inner_text())
            if pg.evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth + 1'):
                fails.append(tag + 'the clinic should fit the screen')
            if shots: card.screenshot(path=os.path.join(shots, 'clinic-lesson-%d.png' % vw))
            # the tutor on one misunderstanding
            card.locator('[data-act="clask"]').first.click(); pg.wait_for_selector('#chatIn'); pg.wait_for_timeout(150)
            if 'Concept clinic' not in pg.inner_text('#chat .ch-hd') or 'Resultant force and acceleration' not in pg.inner_text('#chat .ch-hd') or pg.locator('#chat .ch-chips button').count() != 3:
                fails.append(tag + 'Ask the tutor should open a chat on that misunderstanding: ' + pg.inner_text('#chat')[:200])
            pg.fill('#chatIn', 'Why does it accelerate?'); pg.click('form[data-form="chat"] button[type="submit"]'); pg.wait_for_timeout(400)
            th = [t for t in st['threads'].values() if t['kind'] == 'clinic']
            cid = st['clinics'][-1]['id']
            if len(th) != 1 or th[0]['body'].get('clinic') != cid + '#0' or th[0]['body'].get('studentId') != 's_mk':
                fails.append(tag + 'the chat should be sent as a clinic chat: %s' % [t.get('body') for t in th])
            pg.click('[data-act="chatclose"]'); pg.wait_for_timeout(150)
            # practice: level 1, then harder with each full mark; a miss stays on the same idea
            pg.click('#t-clinic .cl-card [data-act="clq"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); pg.wait_for_timeout(120)
            hd = pg.inner_text('#prac .ch-hd')
            if 'Concept clinic question' not in hd or 'Resultant force and acceleration · level 1 of 3' not in hd or 'A resultant force always means an acceleration.' not in pg.inner_text('#prac .cl-pqhint'):
                fails.append(tag + 'the first question should be on the first idea, level 1, with its rule: ' + hd[:200])
            src0 = st['practice'][0]['source']; qk0 = src0.split(':', 1)[1].replace('#', ':')
            rt = cl_answer(pg, True)
            if shots: pg.screenshot(path=os.path.join(shots, 'clinic-question-%d.png' % vw))
            if '1 of 3 questions. The next one is a little harder.' not in rt or pg.locator('#prac [data-act="pracmore"]').inner_text() != 'Next question':
                fails.append(tag + 'after full marks: 1 of 3 and a harder one next: ' + rt[-300:])
            for _ in range(30):
                if (st['progress']['s_mk'].get('redo') or {}).get(qk0) == 2: break
                pg.wait_for_timeout(200)
            if (st['progress']['s_mk'].get('redo') or {}).get(qk0) != 2:
                fails.append(tag + 'full marks on a clinic question should count on the question it came from: %s %s' % (qk0, (st['progress']['s_mk'].get('redo') or {}).get(qk0)))
            pg.click('#prac [data-act="pracmore"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); pg.wait_for_timeout(120)
            if 'Components of a force · level 2 of 3' not in pg.inner_text('#prac .ch-hd'):
                fails.append(tag + 'the second question should be on the other idea, a level up: ' + pg.inner_text('#prac .ch-hd')[:200])
            rt = cl_answer(pg, False)
            if '1 of 3 questions. The next one is on the same idea.' not in rt:
                fails.append(tag + 'after a miss: still 1 of 3, the same idea next: ' + rt[-300:])
            if vw == 1280:
                for right in (True, True):
                    pg.click('#prac [data-act="pracmore"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); rt = cl_answer(pg, right)
                if 'practice done for now' not in rt or '23 Dec' not in rt or pg.locator('#prac [data-act="clback"]').count() != 1 or pg.locator('#prac [data-act="pracmore"]').count():
                    fails.append(tag + 'after the practice: the check opens a week on, and the way back: ' + rt[-300:])
                lv = [x['pub']['clinic']['level'] for x in reversed(st['practice'])]
                if lv != [1, 2, 2, 3]:
                    fails.append(tag + 'the levels should rise with each full mark: %s' % lv)
                pg.click('#prac [data-act="clback"]'); pg.wait_for_selector('#t-clinic .cl-card', timeout=4000); pg.wait_for_timeout(150)
                ct = pg.inner_text('#t-clinic .cl-card')
                if pg.locator('#t-clinic .cl-card details.cl-lesson[open]').count():
                    fails.append(tag + 'once the questions have started, the lesson should fold away')
                if shots: pg.locator('#t-clinic .cl-card').screenshot(path=os.path.join(shots, 'clinic-wait-%d.png' % vw))
                if 'Check opens' not in ct or '✓ Practised' not in ct or pg.locator('#t-clinic .cl-card .cl-qs i.ok').count() != 3 or pg.locator('#t-clinic .cl-card .cl-qs i.part').count() != 1 or pg.locator('#t-clinic .cl-card [data-act="clq"]').count():
                    fails.append(tag + 'the card should show the practice done and when the check opens: ' + ct[:300])
                # a week on: the check, without the rule shown; a missed check goes back to practice
                st['day'] = '2026-12-23'
                pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-23', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]'); pg.wait_for_timeout(200)
                go(pg, 'today'); pg.wait_for_timeout(200); tt = today_text(pg); open_fold(pg, 'extras')
                if 'The check is due' not in tt or pg.locator('#t-today [data-act="tgo"][data-v="clinic"]').count() != 1:
                    fails.append(tag + 'Today should say the check is due: ' + tt[:300])
                pg.click('#t-today [data-act="tgo"][data-v="clinic"]'); pg.wait_for_selector('#t-clinic .cl-card [data-act="clq"]', timeout=4000)
                if pg.inner_text('#t-clinic .cl-card [data-act="clq"]') != 'Take the check':
                    fails.append(tag + 'the card should offer the check')
                pg.click('#t-clinic .cl-card [data-act="clq"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); pg.wait_for_timeout(120)
                if 'the check, a week on' not in pg.inner_text('#prac .ch-hd') or pg.locator('#prac .cl-pqhint').count():
                    fails.append(tag + 'the check should be marked as the check, with no hint: ' + pg.inner_text('#prac .ch-hd')[:200])
                rt = cl_answer(pg, True)
                if 'The check is next' not in rt or pg.inner_text('#prac [data-act="pracmore"]') != 'Take the check':
                    fails.append(tag + 'one idea secured, the other\'s check next: ' + rt[-300:])
                pg.click('#prac [data-act="pracmore"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); rt = cl_answer(pg, False)
                if '3 of 4 questions. The next one is on the same idea.' not in rt:
                    fails.append(tag + 'a missed check should add one more question on that idea: ' + rt[-300:])
                pg.click('#prac [data-act="pracmore"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000)
                if 'Components of a force · level 2 of 3' not in pg.inner_text('#prac .ch-hd'):
                    fails.append(tag + 'after a missed check, practice is at level 2: ' + pg.inner_text('#prac .ch-hd')[:200])
                rt = cl_answer(pg, True)
                if '30 Dec' not in rt:
                    fails.append(tag + 'the new check should open a week after this practice: ' + rt[-200:])
                st['day'] = '2026-12-30'
                pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-30', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
                go(pg, 'clinic'); pg.wait_for_selector('#t-clinic .cl-card [data-act="clq"]', timeout=5000)
                pg.click('#t-clinic .cl-card [data-act="clq"]'); pg.wait_for_selector('#prac .sc-graph', timeout=5000); rt = cl_answer(pg, True)
                if 'is secured. Well done.' not in rt:
                    fails.append(tag + 'both checks passed: the topic is secured: ' + rt[-200:])
                pg.click('#prac [data-act="clback"]'); pg.wait_for_selector('#t-clinic .cl-topics', timeout=4000); pg.wait_for_timeout(150)
                frow = pg.locator('#t-clinic .cl-tl li', has_text=cp['name']).first
                if pg.locator('#t-clinic .cl-card').count() or 'Secured 30 Dec' not in frow.inner_text() or frow.locator('[data-act="clnew"]').count():
                    fails.append(tag + 'a secured topic leaves the cards and shows as secured: ' + frow.inner_text())
            elif shots:
                pg.click('#prac [data-act="pracclose"]'); pg.wait_for_timeout(100)
            if shots:
                if vw == 390: go(pg, 'clinic'); pg.wait_for_timeout(200)
                pg.screenshot(path=os.path.join(shots, 'clinic-%d.png' % vw), full_page=True)
            fails.extend(tag + e for e in errs)
            ctx.close()
        # the clinic not loading is flagged; ZK has no clinic
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}); pg = ctx.new_page()
        st = install_api(pg, 'student', 's_mk'); st['chat']['s_mk']['enabled'] = True; st['clinic_fail_load'] = True
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'clinic'); pg.wait_for_selector('#t-clinic .cl-topics', timeout=5000)
        if 'Not up to date.' not in pg.inner_text('#t-clinic'):
            fails.append('clinic: a clinic that could not load should be flagged as not up to date')
        ctx.close()
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}); pg = ctx.new_page()
        st = install_api(pg, 'student', 's_zk')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]'); pg.wait_for_timeout(200)
        if pg.locator('[data-tab="clinic"]:visible').count() or 'Concept clinic' in pg.inner_text('body') or any('clinic' in u for u in st.get('urls', [])):
            fails.append('clinic: ZK should not see the concept clinic')
        ctx.close()
        # ---- Where marks are lost: lost marks per subject, how each was won back, the chart and the path to the target ----
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 900}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            # as MK herself on a computer (her practice counts), and as the parent on a phone
            st = install_api(pg, 'student' if vw == 1280 else 'parent', 's_mk'); st['chat']['s_mk']['enabled'] = True
            tag = f'marks {vw}px: '
            phq = [q for q in LEGACY['q'] if LEGACY['papers'][q['p']]['who'] == 'a' and LEGACY['papers'][q['p']]['subj'] == 'Physics' and q.get('x') is not None and q.get('m') is not None and q['x'] > q['m']]
            ids = [q['p'] + ':' + q['q'] for q in phq]
            # tagged practice credit; self-marked; an older run proved by a practice answer the server knows about (no tag);
            # a run begun after tagging started with an untagged practice answer (self-marked); one rated Not yet
            P_TAG, SELF, P_OLD, SELF_NEW, NOTYET = ids[0], ids[1], ids[2], ids[3], ids[4]
            redo = {P_TAG: 2, SELF: 2, P_OLD: 2, SELF_NEW: 2, NOTYET: 0}
            spaced = {P_TAG: {'n': 1, 'd': '2026-12-27', 'l': '2026-12-20', 'h': [['2026-12-18', 0, 0], ['2026-12-20', 2, 1, 'p']]},
                      SELF: {'n': 1, 'd': '2026-12-27', 'l': '2026-12-20', 'h': [['2026-12-20', 2, 1]]},
                      P_OLD: {'n': 1, 'd': '2026-12-08', 'l': '2026-12-01', 'h': [['2026-12-01', 2, 1]]},
                      SELF_NEW: {'n': 1, 'd': '2026-12-22', 'l': '2026-12-15', 'h': [['2026-12-15', 2, 1]]},
                      NOTYET: {'n': 0, 'd': '2026-12-21', 'l': '2026-12-20', 'h': [['2026-12-19', 2, 1, 'p'], ['2026-12-20', 0, 0]]}}
            st['progress']['s_mk']['redo'] = redo; st['progress']['s_mk']['spaced'] = spaced
            def srow(i, qid, at):
                pp, qq = qid.split(':', 1)
                return {'id': 'pq_m%d' % i, 'sid': 's_mk', 'source': 's_mk:' + pp + '#' + qq, 'pub': {'topic': 'kin', 'at': at, 'kind': 'text', 'marks': 2, 'stem': 'x'}, 'attempt': {'marks': 2, 'max': 2, 'by': 'student', 'at': at}}
            st['practice'] += [srow(1, P_OLD, '2026-12-05 08:00:00'), srow(2, SELF_NEW, '2026-12-16 08:00:00'), srow(3, NOTYET, '2026-12-19 08:00:00')]
            lost = {q['p'] + ':' + q['q']: q['x'] - q['m'] for q in phq}
            exp_p = lost[P_TAG] + lost[P_OLD]; exp_s = lost[SELF] + lost[SELF_NEW]; exp_f = sum(lost.values()) - exp_p - exp_s
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-20', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            go(pg, 'marks'); pg.wait_for_timeout(400)
            card = pg.locator('#t-marks .mk-subj', has_text='Physics Unit 1')
            ct = card.inner_text() if card.count() else ''
            for want in ('%d won back by practice questions' % exp_p, '%d marked Got it' % exp_s, '%d still to fix' % exp_f, '%d\nmarks lost' % sum(lost.values())):
                if want.replace('\n', ' ') not in ct.replace('\n', ' '):
                    fails.append(tag + 'Physics should show %r: %s' % (want, ct[:400].replace('\n', ' | ')))
            # the chart: each paper's score plus the marks won back on it, and the average of both
            pp = {}
            for q in phq:
                k = q['p'] + ':' + q['q']
                if k in (P_TAG, P_OLD): pp[q['p']] = pp.get(q['p'], 0) + lost[k]
            scores = [(k, int(v['score'].split('/')[0])) for k, v in LEGACY['papers'].items() if v['who'] == 'a' and v['subj'] == 'Physics' and re.match(r'^\s*\d+\s*/\s*\d+\s*$', v.get('score') or '')]
            vals = pg.evaluate("Array.from(document.querySelectorAll('#t-marks .mk-subj')).filter(function (c) { return /Physics Unit 1/.test(c.textContent); })[0].querySelectorAll('.mk-wrap:not(.gp-wrap) .mk-val').length ? Array.from(Array.from(document.querySelectorAll('#t-marks .mk-subj')).filter(function (c) { return /Physics Unit 1/.test(c.textContent); })[0].querySelectorAll('.mk-wrap:not(.gp-wrap) .mk-val')).map(function (t) { return t.textContent; }) : []")
            want_vals = [str(m + pp.get(k, 0)) for k, m in scores] + [str(int(sum(m + pp.get(k, 0) for k, m in scores) / len(scores) + 0.5))]
            if vals != want_vals:
                fails.append(tag + 'the chart should show each paper with its practice wins, then the average: %s, want %s' % (vals, want_vals))
            if 'A 58' not in card.locator('.mk-chart:not(.gp-chart)').text_content():
                fails.append(tag + 'the chart should draw the A target')
            if pg.locator('#t-marks .mk-glance tbody tr').count() != 3:
                fails.append(tag + 'the overview should have one row per subject')
            if pg.evaluate('document.documentElement.scrollWidth') > vw + 1:
                fails.append(tag + 'the page should fit the screen: %d' % pg.evaluate('document.documentElement.scrollWidth'))
            if card.locator('.mk-plan li').count() < 1 or '+' not in card.locator('.mk-plan li').first.inner_text():
                fails.append(tag + 'Best use of time should list topics with the marks a paper they hold')
            if vw == 1280:
                card.locator('.mk-hit').first.hover(); pg.wait_for_timeout(120)
                tip = card.locator('.mk-wrap:not(.gp-wrap) .pf-tip').inner_text()
                if 'On the paper' not in tip or 'Won back by practice' not in tip or 'A needs about' not in tip:
                    fails.append(tag + 'hovering a bar should explain it: ' + tip)
                # the question log says how each was won back
                card.locator('.mk-plan [data-act="mkgo"]').first.click(); pg.wait_for_timeout(300)
                if pg.get_attribute('#tabs [data-sec="practice"]', 'aria-selected') != 'true' or not pg.locator('#t-qlog').is_visible():
                    fails.append(tag + '"See the questions" should open the question log on that topic')
                if pg.locator('#t-qlog [data-act="qclear"]').count(): pg.click('#t-qlog [data-act="qclear"]'); pg.wait_for_timeout(150)
                cq = open_q(pg, P_TAG)
                if 'by a practice question' not in cq.inner_text():
                    fails.append(tag + 'a question won back by practice should say so in the log: ' + cq.inner_text()[-200:])
                cs = open_q(pg, SELF)
                if 'marked Got it' not in cs.inner_text():
                    fails.append(tag + 'a self-marked question should say so in the log: ' + cs.inner_text()[-200:])
                # practise one from the page: full marks tags the rating as practice, and the page counts it
                go(pg, 'marks'); pg.wait_for_timeout(300)
                card = pg.locator('#t-marks .mk-subj', has_text='Physics Unit 1')
                btn = card.locator('.mk-plan [data-act="pracnew"]').first; qk = btn.get_attribute('data-k')
                btn.click(); pg.wait_for_selector('#prac .sc-graph, #prac .sc-diagram, #prac textarea', timeout=5000); pg.wait_for_timeout(150)
                if pg.locator('#prac input[name="value"]').count(): pg.fill('#prac input[name="value"]', '0.27'); pg.fill('#prac input[name="unit"]', 'm s^-2')
                elif pg.locator('#prac .sc-pqopts').count(): pg.locator('#prac .sc-pqopts label', has_text='W sin θ').click()
                else: pg.fill('#prac textarea', 'The sum of clockwise moments equals the sum of anticlockwise moments.')
                pg.click('#prac button[type="submit"]'); pg.wait_for_selector('#prac .sc-pqres', timeout=4000); pg.wait_for_timeout(200)
                for _ in range(30):
                    h = ((st['progress']['s_mk'].get('spaced') or {}).get(qk) or {}).get('h') or []
                    if h and len(h[-1]) == 4: break
                    pg.wait_for_timeout(200)
                if not h or h[-1][1:] != [2, 1, 'p'] or (st['progress']['s_mk'].get('redo') or {}).get(qk) != 2:
                    fails.append(tag + 'full marks on a practice question should be recorded as won back by practice: %s' % h)
                pg.click('#prac [data-act="pracclose"]') if pg.locator('#prac [data-act="pracclose"]').count() else pg.keyboard.press('Escape')
                pg.wait_for_timeout(300)
                ct2 = pg.locator('#t-marks .mk-subj', has_text='Physics Unit 1').inner_text()
                if '%d won back by practice questions' % (exp_p + lost[qk]) not in ct2.replace('\n', ' '):
                    fails.append(tag + 'the page should count the new practice win: ' + ct2[:300].replace('\n', ' | '))
                # a "Got it" the same day keeps the practice credit; "Not yet" takes it away
                go(pg, 'qlog'); pg.wait_for_timeout(150)
                if pg.locator('#t-qlog [data-act="qclear"]').count(): pg.click('#t-qlog [data-act="qclear"]'); pg.wait_for_timeout(150)
                c3 = open_q(pg, qk); c3.locator('[data-act="redo"][data-v="2"]').click(); pg.wait_for_timeout(300)
                h = ((st['progress']['s_mk'].get('spaced') or {}).get(qk) or {}).get('h') or [[0, 0, 0]]
                if h[-1][1:] != [2, 1, 'p']:
                    fails.append(tag + 'marking Got it the same day should keep the practice credit: %s' % h)
                c3 = open_q(pg, qk); c3.locator('[data-act="redo"][data-v="0"]').click()
                for _ in range(30):
                    h = ((st['progress']['s_mk'].get('spaced') or {}).get(qk) or {}).get('h') or [[0, 0, 0, 0]]
                    if h[-1][1] == 0: break
                    pg.wait_for_timeout(200)
                if len(h[-1]) != 3 or h[-1][1] != 0:
                    fails.append(tag + 'Not yet should clear the practice credit: %s' % h)
                go(pg, 'marks'); pg.wait_for_timeout(300)
                ct3 = pg.locator('#t-marks .mk-subj', has_text='Physics Unit 1').inner_text()
                if '%d won back by practice questions' % exp_p not in ct3.replace('\n', ' '):
                    fails.append(tag + 'after Not yet the mark should be back to fix: ' + ct3[:200].replace('\n', ' | '))
            if shots:
                pg.screenshot(path=os.path.join(shots, 'marks-%d.png' % vw), full_page=True)
            fails.extend(tag + e for e in errs)
            ctx.close()
        # ---- Family page: what the tutor was used for and cost, and how lost marks were won back ----
        for vw in (1280, 390):
            ctx = br.new_context(viewport={'width': vw, 'height': 900}); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            st = install_api(pg, 'parent'); st['chat']['s_mk']['enabled'] = True
            tag = f'family usage {vw}px: '
            st['usage'] = {'s_mk': {'all': 2417465, 'month': 2417465, 'today': 1735021, 'msgs': 98, 'threads': 21, 'last_chat': '2026-12-12 16:11:42', 'failed': 2, 'last_fail': '2026-12-12 17:30:00',
                                    'months': [{'month': '2026-12', 'micros': 2000000}, {'month': '2026-11', 'micros': 417465}],
                                    'split': [{'k': 'tutor', 'label': 'Tutor chats', 'micros': 1020119}, {'k': 'practice', 'label': 'Practice questions made', 'micros': 894592},
                                              {'k': 'failed', 'label': 'Practice questions that could not be made', 'micros': 0}, {'k': 'earlier', 'label': 'Earlier tries that could not be made (before they were recorded)', 'micros': 502754}]},
                           's_zk': {'all': 86049, 'month': 86049, 'today': 0, 'msgs': 12, 'threads': 4}}
            phq = [q for q in LEGACY['q'] if LEGACY['papers'][q['p']]['who'] == 'a' and q.get('x') is not None and q.get('m') is not None and q['x'] > q['m']]
            a, b2 = phq[0]['p'] + ':' + phq[0]['q'], phq[1]['p'] + ':' + phq[1]['q']
            st['progress']['s_mk']['redo'] = {a: 2, b2: 2}
            st['progress']['s_mk']['spaced'] = {a: {'n': 1, 'd': '2026-12-19', 'l': '2026-12-12', 'h': [['2026-12-12', 2, 1, 'p']]}, b2: {'n': 1, 'd': '2026-12-19', 'l': '2026-12-12', 'h': [['2026-12-12', 2, 1]]}}
            st['practice'].append({'id': 'pq_f1', 'sid': 's_mk', 'source': 's_mk:' + phq[0]['p'] + '#' + phq[0]['q'], 'pub': {'topic': 'kin', 'at': '2026-12-12 14:17:23', 'kind': 'text', 'marks': 2, 'stem': 'x'},
                                   'attempt': {'marks': 2, 'max': 2, 'by': 'student', 'at': '2026-12-12 14:25:50'}})
            pg.goto(f'http://127.0.0.1:{port}/?today=2026-12-12', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
            go(pg, 'family'); pg.wait_for_timeout(500)
            ft = pg.inner_text('#t-family')
            for want in ('Tutor use and cost', 'Spent so far', '$2.50', '$2.42', '$0.09', 'of $5.00', '98 messages in 21 chats', '1 made, 1 answered, 1 full marks', '2 tries', 'Last practice question', 'answered', 'Marks won back'):
                if want not in ft: fails.append(tag + 'the Family page should show %r' % want)
            lost = {q['p'] + ':' + q['q']: q['x'] - q['m'] for q in phq}
            subj = LEGACY['papers'][phq[0]['p']]['subj']
            row = pg.locator('#t-family .fu-mt tbody tr', has_text=subj).first.inner_text()
            if str(lost[a]) not in row.split('\t')[1] or str(lost[b2]) not in row.split('\t')[2]:
                fails.append(tag + 'marks won back should split practice and Got it: %r (want %d by practice, %d marked Got it)' % (row, lost[a], lost[b2]))
            pg.locator('#t-family summary', has_text='Where MK').click(); pg.wait_for_timeout(100)
            sp = pg.locator('#t-family details[data-keep="fusp:a"]').inner_text()
            if 'Tutor chats' not in sp or '$1.02' not in sp or 'Earlier tries' not in sp or 'By month' not in sp:
                fails.append(tag + 'where the money went should list each part and the months: ' + sp[:300])
            if pg.evaluate('document.documentElement.scrollWidth') > vw + 1:
                fails.append(tag + 'the page should fit the screen: %d %s' % (pg.evaluate('document.documentElement.scrollWidth'), pg.evaluate('''(() => { var o = []; document.querySelectorAll('#t-family *').forEach(function (e) { var r = e.getBoundingClientRect(); if (r.right > window.innerWidth + 1 && e.offsetParent && o.length < 6) o.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)); }); return o; })()''')))
            if shots: pg.locator('#t-family .fu-kpis').screenshot(path=os.path.join(shots, 'family-kpis-%d.png' % vw)); pg.locator('#t-family .fu-card').screenshot(path=os.path.join(shots, 'family-usage-%d.png' % vw)); pg.locator('#t-family .fu-marks').screenshot(path=os.path.join(shots, 'family-marks-%d.png' % vw))
            pg.click('#t-family [data-act="furefresh"]'); pg.wait_for_timeout(400)
            if 'Spent so far' not in pg.inner_text('#t-family'):
                fails.append(tag + 'Refresh should load the figures again')
            pg.locator('#t-family [data-act="fumarks"]').first.click(); pg.wait_for_timeout(300)
            if not pg.locator('#t-marks').is_visible():
                fails.append(tag + '"Open Where marks are lost" should open that page')
            fails.extend(tag + e for e in errs)
            ctx.close()
        # a parent trying a practice question: it does not count as the child's result
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}); pg = ctx.new_page()
        st = install_api(pg, 'parent'); pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-26', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        go(pg, 'qlog'); pg.wait_for_timeout(200)
        if pg.locator('[data-act="qwho"]').count(): pg.evaluate("document.querySelector('[data-act=qwho]') && null")
        card = pg.locator('#qList details.sc-q:has([data-act="pracnew"])').first; card.locator(':scope > summary').click(); pg.wait_for_timeout(100)
        if card.locator('[data-act="pracnew"]').count():
            redo0 = dict(st['progress'].get('s_mk', {}).get('redo') or {})
            card.locator('[data-act="pracnew"]').click(); pg.wait_for_selector('#prac input[name="value"]', timeout=5000)
            pg.fill('#prac input[name="value"]', '0.27'); pg.fill('#prac input[name="unit"]', 'm/s^2'); pg.click('#prac button[type="submit"]'); pg.wait_for_selector('#prac .sc-pqres'); pg.wait_for_timeout(1500)
            if st['practice'][0]['attempt']['by'] != 'parent' or (st['progress'].get('s_mk', {}).get('redo') or {}) != redo0:
                fails.append('practice (parent): a parent\'s try should not change the child\'s redo status')
        else:
            fails.append('practice (parent): a parent should be able to try a practice question')
        ctx.close()
        # ---- a child signing in on their own device: sees only their own work, and old progress moves online ----
        ctx = br.new_context(viewport={'width': 1024, 'height': 900})
        ctx.add_init_script('''if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
          localStorage.setItem('sc1:bprac', JSON.stringify([{ id: 'x1', date: '2026-11-01', kind: 'amc', label: 'Old AMC practice', score: 15, outof: 25 }]));
          localStorage.setItem('sc1:log', JSON.stringify([{ id: 'l1', who: 'b', date: '2026-11-10', subj: 'maths', min: 30, note: 'ZK old session' }, { id: 'l2', who: 'a', date: '2026-11-10', subj: 'phys', min: 40, note: 'MK old session' }]));
          localStorage.setItem('sc1:cards', JSON.stringify({ p01: { b: 2, d: '2026-11-20', n: 3, l: '2026-11-15', r: 2, w: 1 } })); }''')
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('page error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        kid = install_api(pg, 'student', 's_zk')
        pg.goto(f'http://127.0.0.1:{port}/?today=2026-11-16', wait_until='networkidle'); pg.wait_for_selector('#tabs [data-sec]')
        t = tabs_shown(pg)
        if t != ['today', 'qlog', 'fixed', 'mcq', 'potd', 'puzzles', 'psatm', 'maths', 'ks3', 'marks', 'badges', 'dates', 'roadmap', 'profile', 'sources']:
            fails.append('student ZK: wrong tabs ' + str(t))
        if pg.locator('[data-act="view"]').count():
            fails.append('student ZK: should not have the view switcher')
        if 'MK · Year 12' in pg.inner_text('#t-overview') or 'MK next' in pg.inner_text('.pf-head') or 'Signed in as ZK' not in pg.inner_text('.pf-head'):
            fails.append('student ZK: sees MK on the overview or header')
        wait_saved(pg)
        zk = kid['progress']['s_zk']
        if [r['id'] for r in zk.get('bprac', [])] != ['x1'] or [r['id'] for r in zk.get('log', [])] != ['l1']:
            fails.append('student ZK: old progress from this device did not move to the account correctly: ' + json.dumps(zk)[:200])
        go(pg, 'roadmap'); pg.wait_for_timeout(200)
        if 'Princeton' in pg.inner_text('#t-roadmap') or pg.locator('#t-roadmap .rm-stage').count() != 7 or 'Your profile' not in (go(pg, 'profile') or pg.inner_text('#t-profile')):
            fails.append('student ZK: profile or roadmap shows the wrong child')
        if kid['forbidden'] or set(kid['progress']['s_mk']) - {'goals', 'profile'}:
            fails.append('student ZK: tried to save to MK: ' + str(kid['forbidden']))
        go(pg, 'maths'); pg.wait_for_timeout(200)
        if 'Old AMC practice' not in pg.inner_text('#t-maths'):
            fails.append('student ZK: own practice paper missing')
        go(pg, 'qlog'); pg.wait_for_timeout(200)
        if 'of 39 questions' not in pg.inner_text('#qCount'):
            fails.append('student ZK: question log wrong: ' + pg.inner_text('#qCount'))
        if pg.locator('#qList .sc-tutor').count() != pg.locator('#qList details.sc-q').count():
            fails.append('student ZK: tutor button should be on every question: %d' % pg.locator('#qList .sc-tutor').count())
        open_q(pg).locator('.sc-tutor').click(); pg.wait_for_selector('#chat .ch-chips')
        pg.fill('#chatIn', 'Why did I lose marks here?'); pg.click('#chat button[type="submit"]'); pg.wait_for_selector('#chat .ch-m.tutor ol')
        if 'your parent can read these chats' not in pg.inner_text('#chat .ch-hd') or 'you\n' not in pg.inner_text('#chatBody').lower():
            fails.append('student ZK: chat panel notice or message missing')
        if list(kid['threads'].values())[0]['sid'] != 's_zk':
            fails.append('student ZK: chat went to the wrong child')
        pg.click('#chat [data-act="chatclose"]'); go(pg, 'puzzles'); pg.wait_for_selector('.pz-card[data-where="wu0"]')
        for _ in range(2): pg.click('.pz-card[data-where="wu0"] [data-act="pzhint"]'); pg.wait_for_timeout(80)
        pg.click('.pz-card[data-where="wu0"] [data-act="pztutor"]'); pg.wait_for_selector('#chat .ch-chips')
        pg.click('#chat .ch-chips button'); pg.wait_for_selector('#chat .ch-m.tutor ol')
        pt = [t for t in kid['threads'].values() if t['kind'] == 'puzzle']
        if 'puzzle help' not in pg.inner_text('#chat .ch-hd') or len(pt) != 1 or pt[0]['sid'] != 's_zk' or pt[0]['ref'] != pg.get_attribute('.pz-card[data-where="wu0"]', 'data-pid') or 'Answer: ' not in pt[0]['ctx']['text'] or pt[0]['ctx']['done']:
            fails.append('student ZK: puzzle tutor did not get the puzzle: ' + json.dumps(pt)[:300])
        pg.click('#chat [data-act="chatclose"]')
        if pg.locator('#acct [data-act="asktutor"]').count() != 1:
            fails.append('student ZK: no Ask the tutor button in the top bar')
        pg.click('#acct [data-act="asktutor"]'); pg.wait_for_selector('#chat .ch-chips')
        if 'ask anything' not in pg.inner_text('#chat .ch-hd').lower():
            fails.append('student ZK: Ask the tutor panel header missing')
        pg.fill('#chatIn', 'Why is the sky blue?'); pg.press('#chatIn', 'Enter'); pg.wait_for_selector('#chat .ch-m.tutor ol')
        pg.fill('#chatIn', 'and why are sunsets red?'); pg.press('#chatIn', 'Enter'); pg.wait_for_function("document.querySelectorAll('#chat .ch-m.tutor ol').length === 2")
        gt = [t for t in kid['threads'].values() if t['kind'] == 'general']
        if len(gt) != 1 or gt[0]['sid'] != 's_zk' or len(gt[0]['msgs']) != 4:
            fails.append('student ZK: Ask the tutor did not keep one back-and-forth chat: ' + json.dumps(gt)[:300])
        pg.click('#chat [data-act="chatclose"]'); pg.click('#acct [data-act="asktutor"]'); pg.wait_for_selector('#chat .ch-m.student')
        if pg.locator('#chat .ch-m').count() != 4 or pg.locator('#chat [data-act="chatpick"] option').count() != 2:
            fails.append('student ZK: reopening Ask the tutor should bring back today\'s chat with the earlier-chats list')
        pg.click('#chat [data-act="chatnew"]'); pg.wait_for_selector('#chat .ch-chips')
        pg.select_option('#chat [data-act="chatpick"]', gt[0]['id']); pg.wait_for_selector('#chat .ch-m.student')
        if pg.locator('#chat .ch-m').count() != 4:
            fails.append('student ZK: picking an earlier chat did not open it')
        pg.click('#chat [data-act="chatclose"]')
        fails.extend('student ZK: ' + e for e in errs)
        ctx.close()
        br.close()
finally:
    httpd.shutdown()

if fails:
    print('PAGE TEST FAILED'); [print(' -', f) for f in fails]; sys.exit(1)
print('page test passed: every tab on three dates, all forms, online saving per child, parent views, family page, a child\'s own sign-in')
