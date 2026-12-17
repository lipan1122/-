#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""web_rag.py — Web 渗透 RAG（SQLite FTS5/BM25，零第三方依赖）

语料源见 knowledge/web-rag.md。用法:
    python tools/web_rag.py index  --corpus ./web_corpus --db ./web.sqlite3
    python tools/web_rag.py query  --db ./web.sqlite3 --q "JWT alg none 绕过" --k 5
    python tools/web_rag.py prompt --db ./web.sqlite3 --q "SSRF 内网探测" --k 5 --out ./prompt.txt
    python tools/web_rag.py eval   --db ./web.sqlite3 --eval eval.jsonl --k 5 --min 0.8
"""
import argparse, html, json, os, re, sqlite3, sys

BASEDIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_CORPUS = os.path.join(BASEDIR, 'knowledge', 'web-corpus')
DEFAULT_DB = os.path.join(os.environ.get('DSH_HOME') or (r'D:\dsh-home' if os.path.isdir(r'D:\dsh-home') else os.path.expanduser('~/.dsh')), 'genie', 'web-rag.sqlite3')
DEFAULT_EVAL = os.path.join(DEFAULT_CORPUS, 'eval.jsonl')

TEXT_EXT = {'.md', '.markdown', '.txt', '.rst', '.html', '.htm', '.json', '.py', '.java',
            '.kt', '.xml', '.js', '.ts', '.go', '.sh', '.ps1', '.yml', '.yaml', '.toml',
            '.cfg', '.ini', '.properties', '.csv'}
SKIP_DIRS = {'.git', 'node_modules', 'build', 'dist', 'out', '.idea', '__pycache__',
             '.venv', 'venv', 'target', 'vendor', 'site-packages'}

SYNONYMS = {
    'sql注入': ['sql', 'sqlinjection', 'union', 'boolean', 'time-based', 'blind', 'sqlmap'],
    'xss': ['cross-site', 'alert', 'payload', 'script', 'stored', 'reflected', 'dom'],
    'ssrf': ['server-side', 'request', 'forgery', '169.254.169.254', 'gopher', 'dns', 'oast'],
    '越权': ['idor', 'bola', 'bfla', 'authorization', 'access', 'control'],
    '上传': ['upload', 'webshell', 'bypass', 'content-type', 'extension'],
    '命令注入': ['command', 'injection', 'rce', 'exec', 'shell', 'sleep'],
    '路径穿越': ['traversal', 'lfi', 'rfi', 'etc/passwd', 'directory'],
    '反序列化': ['deserialization', 'ysoserial', 'phpggc', 'pickle', 'marshalsec'],
    '认证': ['authentication', 'login', 'bypass', 'jwt', 'oauth', 'session', 'cookie'],
    '爆破': ['brute', 'force', 'hydra', 'ffuf', 'wordlist', 'spray'],
    '子域': ['subdomain', 'subfinder', 'amass', 'crt.sh'],
    '端口': ['port', 'nmap', 'naabu', 'service'],
    '指纹': ['fingerprint', 'whatweb', 'wappalyzer', 'tech'],
    '目录': ['directory', 'ffuf', 'gobuster', 'dirb', 'content-discovery'],
    '卡密': ['card', 'cdk', 'license', 'activation', 'vip', 'redeem'],
    'jwt': ['token', 'alg', 'none', 'kid', 'jku', 'hs256', 'rs256'],
    'csrf': ['token', 'origin', 'referer', 'samesite'],
    '注入': ['injection', 'payload', 'sqli', 'xss', 'ssti', 'xxe', 'command'],
    '绕过': ['bypass', 'waf', 'encoding', 'evasion'],
}

CJK_RE = re.compile(r'([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])')
CJK_RUN_RE = re.compile(r'[\u4e00-\u9fff]{2,}')
STOP_CHARS = set('的了吗呢是在和与或及就都也还把被给个么怎如何为哪些这那有没不能可以要会到从对于')

PROMPT_TMPL = """你是 Web 渗透测试知识库的检索问答助手。
规则：
1. 只使用【证据块】中的内容作答，不得引入块外的事实、命令、偏移或 API 名。
2. 每条结论后必须标注来源编号，格式 [S1]、[S2]。
3. 若证据块不足以回答问题，输出「证据不足」并列出还缺什么；不得猜测。
4. 若多个证据块互相冲突，列出两侧原文并说明冲突，不做未经证据支持的裁决。
5. 回答结构：结论 -> 步骤/命令（原样抄自证据）-> 引用 -> 剩余风险。
【证据块】
{blocks}
【问题】
{q}
"""


def norm_cjk(s):
    return re.sub(r'\s+', ' ', CJK_RE.sub(r' \1 ', s.lower())).strip()


def read_text(path):
    try:
        raw = open(path, 'rb').read()
    except OSError:
        return ''
    try:
        s = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        s = raw.decode('utf-8', 'replace').lstrip('\ufeff')
    if path.lower().endswith(('.html', '.htm')):
        s = re.sub(r'(?is)<(script|style)\b[^>]*>.*?</\1>', ' ', s)
        s = re.sub(r'(?is)<[^>]+>', ' ', s)
        s = html.unescape(s)
    return s


def chunk_text(text, size=1800, overlap=200):
    text = text.replace('\r\n', '\n').replace('\r', '\n').strip()
    if not text:
        return []
    out, n, start = [], len(text), 0
    while start < n:
        end = min(n, start + size)
        if end < n:
            cut = text.rfind('\n', start + int(size * 0.6), end)
            if cut > 0:
                end = cut + 1
        piece = text[start:end].strip()
        if piece:
            out.append((start, piece))
        if end >= n:
            break
        start = max(end - overlap, start + 1)
    return out


def cmd_index(a):
    if os.path.exists(a.db):
        os.remove(a.db)
    os.makedirs(os.path.dirname(a.db) or '.', exist_ok=True)
    conn = sqlite3.connect(a.db)
    conn.execute('CREATE TABLE chunks(id INTEGER PRIMARY KEY, source TEXT, start_line INTEGER, text TEXT)')
    conn.execute("CREATE VIRTUAL TABLE chunks_fts USING fts5(text_norm, tokenize='unicode61')")
    nfile = nchunk = 0
    for root, dirs, files in os.walk(a.corpus):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for fn in files:
            if os.path.splitext(fn)[1].lower() not in TEXT_EXT:
                continue
            p = os.path.join(root, fn)
            try:
                if os.path.getsize(p) > 8 * 1024 * 1024:
                    continue
            except OSError:
                continue
            txt = read_text(p)
            if not txt.strip():
                continue
            nfile += 1
            rel = os.path.relpath(p, a.corpus)
            for off, piece in chunk_text(txt, a.chunk_chars, a.overlap):
                line = txt.count('\n', 0, off) + 1
                cur = conn.execute('INSERT INTO chunks(source,start_line,text) VALUES(?,?,?)', (rel, line, piece))
                conn.execute('INSERT INTO chunks_fts(rowid,text_norm) VALUES(?,?)', (cur.lastrowid, norm_cjk(piece)))
                nchunk += 1
    conn.commit()
    conn.close()
    print('[+] files=%d chunks=%d db=%s chunk_chars=%d overlap=%d (~%d tokens/chunk)'
          % (nfile, nchunk, a.db, a.chunk_chars, a.overlap, a.chunk_chars // 4))


def build_match(q):
    terms = []
    for run in CJK_RUN_RE.findall(q):
        terms.append('"%s"' % ' '.join(run))
    for tok in re.findall(r'[A-Za-z0-9_][A-Za-z0-9_.\-/+]*', q):
        terms.append('"%s"' % tok)
    ql = q.lower()
    for k, vs in SYNONYMS.items():
        if k in ql:
            for v in vs:
                for tok in re.findall(r'[A-Za-z0-9_][A-Za-z0-9_.\-/+]*', v):
                    terms.append('"%s"' % tok)
    if not terms:
        for ch in re.findall(r'[\u4e00-\u9fff]', q):
            if ch not in STOP_CHARS:
                terms.append('"%s"' % ch)
    seen, out = set(), []
    for t in terms:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return ' OR '.join(out)


def search(conn, q, k=5):
    m = build_match(q)
    if not m:
        return []
    try:
        return conn.execute(
            "SELECT c.id, c.source, c.start_line, c.text, bm25(chunks_fts) AS score "
            "FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid "
            "WHERE chunks_fts MATCH ? ORDER BY bm25(chunks_fts) ASC LIMIT ?", (m, k)).fetchall()
    except sqlite3.OperationalError:
        return []


def ensure_db(db):
    if not os.path.exists(db):
        import contextlib, io as _io
        class _A: pass
        a = _A(); a.corpus = DEFAULT_CORPUS; a.db = db; a.chunk_chars = 1800; a.overlap = 200
        with contextlib.redirect_stdout(_io.StringIO()):
            cmd_index(a)


def cmd_query(a):
    ensure_db(a.db)
    conn = sqlite3.connect(a.db)
    rows = search(conn, a.q, a.k)
    if getattr(a, 'json', False):
        out = [{'rank': i, 'score': round(score, 4), 'id': cid, 'source': src, 'line': line, 'text': txt[:4000]} for i, (cid, src, line, txt, score) in enumerate(rows, 1)]
        print(json.dumps({'ok': True, 'q': a.q, 'k': a.k, 'hits': out, 'count': len(out)}, ensure_ascii=False))
        return
    for i, (cid, src, line, txt, score) in enumerate(rows, 1):
        print('[S%d] score=%.3f id=%d %s:%d  %s' % (i, score, cid, src, line,
              txt[:a.preview].replace('\n', ' ')))
    if not rows:
        print('[!] no hits for: %s' % a.q)


def cmd_prompt(a):
    ensure_db(a.db)
    conn = sqlite3.connect(a.db)
    rows = search(conn, a.q, a.k)
    if not rows:
        print('[!] no hits for: %s' % a.q)
        return
    blocks = ['[S%d] source=%s line=%d id=%d\n%s' % (i, src, line, cid, txt[:a.max_chars])
              for i, (cid, src, line, txt, score) in enumerate(rows, 1)]
    prompt = PROMPT_TMPL.format(blocks='\n\n'.join(blocks), q=a.q)
    if a.out:
        open(a.out, 'w', encoding='utf-8').write(prompt)
        print('[+] wrote %s blocks=%d bytes=%d' % (a.out, len(blocks), len(prompt.encode('utf-8'))))
    else:
        print(prompt)


def cmd_eval(a):
    ensure_db(a.db)
    items = []
    with open(a.eval, encoding='utf-8-sig') as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            items.append(json.loads(line))
    conn = sqlite3.connect(a.db)
    hits = 0
    details = []
    for it in items:
        q = it.get('q') or it.get('query') or ''
        exp = it.get('expect') or it.get('expected') or []
        if isinstance(exp, str):
            exp = [exp]
        rows = search(conn, q, a.k)
        hit = any(any(e.lower() in ((src or '') + ' ' + (txt or '')).lower() for e in exp)
                  for cid, src, line, txt, score in rows)
        if hit:
            hits += 1
        details.append({'q': q, 'hit': hit, 'top': [r[1] for r in rows]})
        print(('[HIT]  ' if hit else '[MISS] ') + q + ('' if hit else '  expect=' + '|'.join(exp)))
    total = len(items)
    recall = hits / total if total else 0.0
    print('Recall@%d = %d/%d = %.3f (threshold %.2f)' % (a.k, hits, total, recall, a.min))
    if a.json:
        open(a.json, 'w', encoding='utf-8').write(json.dumps(
            {'k': a.k, 'total': total, 'hits': hits, 'recall': recall, 'items': details},
            ensure_ascii=False, indent=2))
    return 0 if (total and recall >= a.min) else 1


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('index')
    p.add_argument('--corpus', default=DEFAULT_CORPUS)
    p.add_argument('--db', default=DEFAULT_DB)
    p.add_argument('--chunk-chars', type=int, default=1800)
    p.add_argument('--overlap', type=int, default=200)
    p.set_defaults(func=cmd_index)
    p = sub.add_parser('query')
    p.add_argument('--db', default=DEFAULT_DB)
    p.add_argument('--q', required=True)
    p.add_argument('--k', type=int, default=5)
    p.add_argument('--preview', type=int, default=160)
    p.add_argument('--json', action='store_true')
    p.set_defaults(func=cmd_query)
    p = sub.add_parser('prompt')
    p.add_argument('--db', default=DEFAULT_DB)
    p.add_argument('--q', required=True)
    p.add_argument('--k', type=int, default=5)
    p.add_argument('--max-chars', type=int, default=2400)
    p.add_argument('--out')
    p.set_defaults(func=cmd_prompt)
    p = sub.add_parser('eval')
    p.add_argument('--db', default=DEFAULT_DB)
    p.add_argument('--eval', default=DEFAULT_EVAL)
    p.add_argument('--k', type=int, default=5)
    p.add_argument('--min', type=float, default=0.8)
    p.add_argument('--json')
    p.set_defaults(func=cmd_eval)
    a = ap.parse_args()
    rc = a.func(a)
    if isinstance(rc, int):
        sys.exit(rc)


if __name__ == '__main__':
    main()
