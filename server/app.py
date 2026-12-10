# -*- coding: utf-8 -*-
"""MC百科复刻站 · Flask + SQLite 后端

学号：24001010430  姓名：孟思颐佳  日期：2026-12-10

启动：
    python server/app.py            # 默认 http://127.0.0.1:5000
前端：
    http://127.0.0.1:8765 （python -m http.server 8765）

接口一览（详见 docs/API.md）
    POST   /api/login                    登录，返回 token
    POST   /api/logout                   退出
    GET    /api/me                       当前登录用户
    GET    /api/mods                     模组分页列表（cat / mcver / key / page / size）
    GET    /api/mods/<id>                模组详情
    POST   /api/mods                     新增模组
    PUT    /api/mods/<id>                修改模组
    DELETE /api/mods/<id>                删除模组
    GET    /api/posts                    后台内容分页
    POST   /api/posts                    新增内容
    PUT    /api/posts/<id>               审核 / 修改
    DELETE /api/posts/<id>               删除
    GET    /api/comments                 评论分页
    POST   /api/comments                 发表评论
    PUT    /api/comments/<id>            审核评论
    DELETE /api/comments/<id>            删除评论
    GET    /api/users                    用户列表
    POST   /api/users                    新增用户
    PUT    /api/users/<id>               修改角色 / 密码
    DELETE /api/users/<id>               删除用户
    GET    /api/cats                     分类列表（key / page / size 可选）
    POST   /api/cats                     新增分类
    PUT    /api/cats/<name>              修改分类（改名 / 排序）
    DELETE /api/cats/<name>              删除分类
    GET    /api/stats/overview           仪表盘概览
    GET    /api/stats/cats               分类分布
    GET    /api/stats/vers               版本分布
    GET    /api/stats/trend              近 6 个月评论趋势
    POST   /api/chat                     大模型对话（无 Key 时回落站内检索）
"""
import json
import os
import secrets
from datetime import datetime, timedelta
from functools import wraps

from flask import Flask, g, jsonify, request

import db as dbm

app = Flask(__name__)
app.config['JSON_AS_ASCII'] = False

TOKEN_DAYS = 7


# ---------------- 基础工具 ----------------
def get_db():
    if 'db' not in g:
        g.db = dbm.connect()
    return g.db


@app.teardown_appcontext
def close_db(exc):
    conn = g.pop('db', None)
    if conn is not None:
        conn.close()


@app.after_request
def cors(resp):
    resp.headers['Access-Control-Allow-Origin'] = '*'
    resp.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    resp.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
    resp.headers['Access-Control-Max-Age'] = '600'
    return resp


@app.route('/api/<path:_any>', methods=['OPTIONS'])
def preflight(_any):
    return ('', 204)


def rows(cur):
    return [dict(r) for r in cur.fetchall()]


def ok(data=None, status=200, **kw):
    body = {'code': 0}
    if data is not None:
        body['data'] = data
    body.update(kw)
    return jsonify(body), status


def err(msg, status=400, code=1):
    return jsonify({'code': code, 'message': msg}), status


def body():
    return request.get_json(silent=True) or {}


def page_params(default_size=20, max_size=100):
    try:
        page = max(1, int(request.args.get('page', 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        size = min(max_size, max(1, int(request.args.get('size', default_size))))
    except (TypeError, ValueError):
        size = default_size
    return page, size


def paged(items, total, page, size):
    import math
    return ok({'items': items, 'total': total, 'page': page, 'size': size,
               'pages': max(1, math.ceil(total / size))})


# ---------------- 鉴权 ----------------
def current_user():
    auth = request.headers.get('Authorization', '')
    if not auth.startswith('Bearer '):
        return None
    token = auth[7:].strip()
    row = get_db().execute(
        "SELECT u.id,u.username,u.role,s.expires_at FROM sessions s "
        "JOIN users u ON u.id=s.user_id WHERE s.token=?", (token,)).fetchone()
    if not row:
        return None
    if row['expires_at'] < datetime.now().strftime('%Y-%m-%d %H:%M:%S'):
        return None
    return dict(row)


def require_admin(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        u = current_user()
        if not u:
            return err('请先登录', 401, 401)
        if u['role'] != 'admin':
            return err('需要管理员权限', 403, 403)
        g.user = u
        return fn(*a, **kw)
    return wrapper


@app.post('/api/login')
def login():
    d = body()
    username = (d.get('username') or '').strip()
    password = d.get('password') or ''
    if not username or not password:
        return err('用户名和密码不能为空')
    row = get_db().execute('SELECT * FROM users WHERE username=?', (username,)).fetchone()
    if not row or not dbm.check_password(password, row['pwd_hash'], row['salt']):
        return err('用户名或密码错误', 401, 401)
    token = secrets.token_hex(16)
    exp = (datetime.now() + timedelta(days=TOKEN_DAYS)).strftime('%Y-%m-%d %H:%M:%S')
    conn = get_db()
    conn.execute('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)',
                 (token, row['id'], exp))
    conn.commit()
    return ok({'token': token, 'expiresAt': exp,
               'user': {'id': row['id'], 'username': row['username'], 'role': row['role']}})


@app.post('/api/logout')
def logout():
    auth = request.headers.get('Authorization', '')
    if auth.startswith('Bearer '):
        conn = get_db()
        conn.execute('DELETE FROM sessions WHERE token=?', (auth[7:].strip(),))
        conn.commit()
    return ok({'logout': True})


@app.get('/api/me')
def me():
    u = current_user()
    if not u:
        return err('未登录', 401, 401)
    return ok({'id': u['id'], 'username': u['username'], 'role': u['role']})


# ---------------- 模组 ----------------
@app.get('/api/mods')
def list_mods():
    page, size = page_params(24, 1000)   # modlist 列表页需要一次取全量做前端分页
    cat = request.args.get('cat', '').strip()
    mcver = request.args.get('mcver', '').strip()
    key = request.args.get('key', '').strip().lower()
    where, args = [], []
    if cat:
        where.append("cats LIKE ?")
        args.append('%%%s%%' % cat)
    if mcver:
        where.append("vers LIKE ?")
        args.append('%%"%s%%' % mcver)
    if key:
        where.append('(lower(name) LIKE ? OR lower(ename) LIKE ? OR lower(intro) LIKE ?)')
        args += ['%%%s%%' % key] * 3
    w = (' WHERE ' + ' AND '.join(where)) if where else ''
    conn = get_db()
    total = conn.execute('SELECT COUNT(*) c FROM mods' + w, args).fetchone()['c']
    cur = conn.execute('SELECT * FROM mods' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?',
                       args + [size, (page - 1) * size])
    items = []
    for r in rows(cur):
        r['cats'] = json.loads(r['cats'] or '[]')
        r['vers'] = json.loads(r['vers'] or '[]')
        r['items'] = json.loads(r['items'] or '[]')
        items.append(r)
    return paged(items, total, page, size)


@app.get('/api/mods/<int:mid>')
def get_mod(mid):
    r = get_db().execute('SELECT * FROM mods WHERE id=?', (mid,)).fetchone()
    if not r:
        return err('模组不存在', 404, 404)
    d = dict(r)
    for k in ('cats', 'vers', 'items'):
        d[k] = json.loads(d[k] or '[]')
    return ok(d)


@app.post('/api/mods')
@require_admin
def create_mod():
    d = body()
    if not d.get('name'):
        return err('模组名称不能为空')
    conn = get_db()
    mid = d.get('id') or (conn.execute('SELECT IFNULL(MAX(id),0)+1 n FROM mods').fetchone()['n'])
    conn.execute('INSERT INTO mods(id,name,ename,intro,cover,cats,vers,items) VALUES(?,?,?,?,?,?,?,?)',
                 (mid, d['name'], d.get('ename', ''), d.get('intro', ''), d.get('cover', ''),
                  json.dumps(d.get('cats') or [], ensure_ascii=False),
                  json.dumps(d.get('vers') or [], ensure_ascii=False),
                  json.dumps(d.get('items') or [], ensure_ascii=False)))
    conn.commit()
    return ok({'id': mid}, status=201)


@app.put('/api/mods/<int:mid>')
@require_admin
def update_mod(mid):
    d = body()
    conn = get_db()
    if not conn.execute('SELECT 1 FROM mods WHERE id=?', (mid,)).fetchone():
        return err('模组不存在', 404, 404)
    fields, args = [], []
    for k in ('name', 'ename', 'intro', 'cover'):
        if k in d:
            fields.append('%s=?' % k)
            args.append(d[k])
    for k in ('cats', 'vers', 'items'):
        if k in d:
            fields.append('%s=?' % k)
            args.append(json.dumps(d[k], ensure_ascii=False))
    if not fields:
        return err('没有需要修改的字段')
    conn.execute('UPDATE mods SET %s WHERE id=?' % ','.join(fields), args + [mid])
    conn.commit()
    return ok({'id': mid, 'updated': len(fields)})


@app.delete('/api/mods/<int:mid>')
@require_admin
def delete_mod(mid):
    conn = get_db()
    cur = conn.execute('DELETE FROM mods WHERE id=?', (mid,))
    conn.commit()
    if not cur.rowcount:
        return err('模组不存在', 404, 404)
    return ok({'deleted': mid})


# ---------------- 后台内容 ----------------
@app.get('/api/posts')
def list_posts():
    page, size = page_params()
    status = request.args.get('status', '').strip()
    w, args = ('', [])
    if status:
        w, args = (' WHERE status=?', [status])
    conn = get_db()
    total = conn.execute('SELECT COUNT(*) c FROM posts' + w, args).fetchone()['c']
    cur = conn.execute('SELECT * FROM posts' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?',
                       args + [size, (page - 1) * size])
    return paged(rows(cur), total, page, size)


@app.post('/api/posts')
@require_admin
def create_post():
    d = body()
    if not d.get('title'):
        return err('标题不能为空')
    conn = get_db()
    cur = conn.execute('INSERT INTO posts(title,type,author,body,status) VALUES(?,?,?,?,?)',
                       (d['title'], d.get('type', '帖子'), d.get('author', 'admin'),
                        d.get('body', ''), d.get('status', 'pending')))
    conn.commit()
    return ok({'id': cur.lastrowid}, status=201)


@app.put('/api/posts/<int:pid>')
@require_admin
def update_post(pid):
    d = body()
    conn = get_db()
    fields, args = [], []
    for k in ('title', 'type', 'author', 'body', 'status'):
        if k in d:
            fields.append('%s=?' % k)
            args.append(d[k])
    if not fields:
        return err('没有需要修改的字段')
    cur = conn.execute('UPDATE posts SET %s WHERE id=?' % ','.join(fields), args + [pid])
    conn.commit()
    if not cur.rowcount:
        return err('内容不存在', 404, 404)
    return ok({'id': pid})


@app.delete('/api/posts/<int:pid>')
@require_admin
def delete_post(pid):
    conn = get_db()
    cur = conn.execute('DELETE FROM posts WHERE id=?', (pid,))
    conn.commit()
    if not cur.rowcount:
        return err('内容不存在', 404, 404)
    return ok({'deleted': pid})


# ---------------- 评论 ----------------
@app.get('/api/comments')
def list_comments():
    page, size = page_params()
    status = request.args.get('status', '').strip()
    w, args = ('', [])
    if status:
        w, args = (' WHERE status=?', [status])
    conn = get_db()
    total = conn.execute('SELECT COUNT(*) c FROM comments' + w, args).fetchone()['c']
    cur = conn.execute('SELECT * FROM comments' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?',
                       args + [size, (page - 1) * size])
    return paged(rows(cur), total, page, size)


@app.post('/api/comments')
def create_comment():
    d = body()
    if not (d.get('text') or '').strip():
        return err('评论内容不能为空')
    author = (d.get('author') or '匿名玩家').strip()[:20]
    conn = get_db()
    cur = conn.execute('INSERT INTO comments(mod_id,author,text,status) VALUES(?,?,?,?)',
                       (d.get('mod_id') or 2021, author, d['text'].strip()[:500], 'pending'))
    conn.commit()
    return ok({'id': cur.lastrowid, 'status': 'pending'}, status=201)


@app.put('/api/comments/<int:cid>')
@require_admin
def update_comment(cid):
    d = body()
    st = d.get('status')
    if st not in ('pending', 'ok', 'reject'):
        return err('status 只能是 pending / ok / reject')
    conn = get_db()
    cur = conn.execute('UPDATE comments SET status=? WHERE id=?', (st, cid))
    conn.commit()
    if not cur.rowcount:
        return err('评论不存在', 404, 404)
    return ok({'id': cid, 'status': st})


@app.delete('/api/comments/<int:cid>')
@require_admin
def delete_comment(cid):
    conn = get_db()
    cur = conn.execute('DELETE FROM comments WHERE id=?', (cid,))
    conn.commit()
    if not cur.rowcount:
        return err('评论不存在', 404, 404)
    return ok({'deleted': cid})


# ---------------- 用户 ----------------
@app.get('/api/users')
@require_admin
def list_users():
    page, size = page_params()
    conn = get_db()
    total = conn.execute('SELECT COUNT(*) c FROM users').fetchone()['c']
    cur = conn.execute('SELECT id,username,role,created_at FROM users ORDER BY id LIMIT ? OFFSET ?',
                       (size, (page - 1) * size))
    return paged(rows(cur), total, page, size)


@app.post('/api/users')
@require_admin
def create_user():
    d = body()
    username = (d.get('username') or '').strip()
    pwd = d.get('password') or ''
    if not username or len(pwd) < 6:
        return err('用户名不能为空，密码至少 6 位')
    h, s = dbm.make_password(pwd)
    conn = get_db()
    try:
        cur = conn.execute('INSERT INTO users(username,pwd_hash,salt,role) VALUES(?,?,?,?)',
                           (username, h, s, d.get('role', 'user')))
        conn.commit()
    except Exception:
        return err('用户名已存在', 409, 409)
    return ok({'id': cur.lastrowid}, status=201)


@app.put('/api/users/<int:uid>')
@require_admin
def update_user(uid):
    d = body()
    conn = get_db()
    if not conn.execute('SELECT 1 FROM users WHERE id=?', (uid,)).fetchone():
        return err('用户不存在', 404, 404)
    if d.get('password'):
        if len(d['password']) < 6:
            return err('密码至少 6 位')
        h, s = dbm.make_password(d['password'])
        conn.execute('UPDATE users SET pwd_hash=?,salt=? WHERE id=?', (h, s, uid))
    if d.get('role') in ('admin', 'user'):
        conn.execute('UPDATE users SET role=? WHERE id=?', (d['role'], uid))
    conn.commit()
    return ok({'id': uid})


@app.delete('/api/users/<int:uid>')
@require_admin
def delete_user(uid):
    conn = get_db()
    cur = conn.execute('DELETE FROM users WHERE id=?', (uid,))
    conn.commit()
    if not cur.rowcount:
        return err('用户不存在', 404, 404)
    return ok({'deleted': uid})


# ---------------- 分类 ----------------
@app.get('/api/cats')
def list_cats():
    """分类列表。带 page 参数时分页（后台），不带时返回全量（前台筛选栏）。"""
    conn = get_db()
    key = (request.args.get('key') or '').strip()
    sql = 'SELECT * FROM categories'
    args = []
    if key:
        sql += ' WHERE name LIKE ?'
        args.append('%' + key + '%')
    sql += ' ORDER BY sort,id'

    items = []
    for r in conn.execute(sql, args):
        c = dict(r)
        c['count'] = conn.execute("SELECT COUNT(*) c FROM mods WHERE cats LIKE ?",
                                  ('%%%s%%' % c['name'],)).fetchone()['c']
        items.append(c)

    total = len(items)
    if request.args.get('page'):
        page, size = page_params(9, 100)
        start = (page - 1) * size
        return ok({'items': items[start:start + size], 'total': total,
                   'page': page, 'size': size,
                   'pages': max(1, -(-total // size))})
    return ok({'items': items, 'total': total})


@app.put('/api/cats/<name>')
@require_admin
def update_cat(name):
    """修改分类：改名或调整排序；改名时同步改写模组上的分类标签。"""
    b = body()
    new_name = (b.get('name') or name).strip()
    if not new_name:
        return err('分类名不能为空')
    conn = get_db()
    row = conn.execute('SELECT * FROM categories WHERE name=?', (name,)).fetchone()
    if not row:
        return err('分类不存在', 404, 404)
    if new_name != name and conn.execute('SELECT 1 FROM categories WHERE name=?',
                                         (new_name,)).fetchone():
        return err('分类已存在', 409, 409)
    try:
        sort = int(b.get('sort', row['sort']))
    except (TypeError, ValueError):
        sort = row['sort']
    conn.execute('UPDATE categories SET name=?, sort=? WHERE name=?', (new_name, sort, name))

    moved = 0
    if new_name != name:
        for r in conn.execute('SELECT id, cats FROM mods').fetchall():
            try:
                arr = json.loads(r['cats'] or '[]')
            except (TypeError, ValueError):
                continue
            if isinstance(arr, list) and name in arr:
                arr = [new_name if x == name else x for x in arr]
                conn.execute('UPDATE mods SET cats=? WHERE id=?',
                             (json.dumps(arr, ensure_ascii=False), r['id']))
                moved += 1
    conn.commit()
    return ok({'name': new_name, 'sort': sort, 'modsUpdated': moved})


@app.post('/api/cats')
@require_admin
def create_cat():
    name = (body().get('name') or '').strip()
    if not name:
        return err('分类名不能为空')
    conn = get_db()
    try:
        cur = conn.execute('INSERT INTO categories(name,sort) VALUES(?,?)',
                           (name, body().get('sort', 99)))
        conn.commit()
    except Exception:
        return err('分类已存在', 409, 409)
    return ok({'id': cur.lastrowid, 'name': name}, status=201)


@app.delete('/api/cats/<name>')
@require_admin
def delete_cat(name):
    conn = get_db()
    cur = conn.execute('DELETE FROM categories WHERE name=?', (name,))
    conn.commit()
    if not cur.rowcount:
        return err('分类不存在', 404, 404)
    return ok({'deleted': name})


# ---------------- 统计（仪表盘） ----------------
@app.get('/api/stats/overview')
def stats_overview():
    conn = get_db()
    q = lambda s: conn.execute(s).fetchone()['c']
    return ok({
        'mods': q('SELECT COUNT(*) c FROM mods'),
        'users': q('SELECT COUNT(*) c FROM users'),
        'comments': q('SELECT COUNT(*) c FROM comments'),
        'pendingComments': q("SELECT COUNT(*) c FROM comments WHERE status='pending'"),
        'posts': q('SELECT COUNT(*) c FROM posts'),
        'pendingPosts': q("SELECT COUNT(*) c FROM posts WHERE status='pending'"),
        'cats': q('SELECT COUNT(*) c FROM categories'),
        'updatedAt': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    })


@app.get('/api/stats/cats')
def stats_cats():
    conn = get_db()
    out = []
    for r in conn.execute('SELECT name FROM categories ORDER BY sort,id'):
        n = conn.execute("SELECT COUNT(*) c FROM mods WHERE cats LIKE ?",
                         ('%%%s%%' % r['name'],)).fetchone()['c']
        out.append({'name': r['name'], 'value': n})
    out.sort(key=lambda x: -x['value'])
    return ok(out)


@app.get('/api/stats/vers')
def stats_vers():
    conn = get_db()
    cnt = {}
    for r in conn.execute('SELECT vers FROM mods'):
        try:
            for v in json.loads(r['vers'] or '[]'):
                cnt[v] = cnt.get(v, 0) + 1
        except Exception:
            pass
    out = [{'name': k, 'value': v} for k, v in cnt.items()]
    out.sort(key=lambda x: -x['value'])
    return ok(out[:10])


@app.get('/api/stats/trend')
def stats_trend():
    """近 6 个月评论数（含当月）"""
    conn = get_db()
    now = datetime.now()
    months, out = [], []
    y, m = now.year, now.month
    for i in range(5, -1, -1):
        yy, mm = y, m - i
        while mm <= 0:
            mm += 12
            yy -= 1
        months.append('%04d-%02d' % (yy, mm))
    for k in months:
        n = conn.execute("SELECT COUNT(*) c FROM comments WHERE substr(created_at,1,7)=?",
                         (k,)).fetchone()['c']
        out.append({'month': k, 'value': n})
    return ok(out)


# ---------------- 大模型对话（无 Key 时回落） ----------------
@app.post('/api/chat')
def chat():
    from llm import reply as llm_reply
    d = body()
    q = (d.get('message') or '').strip()
    if not q:
        return err('请输入内容')
    hist = d.get('history') or []
    text, source = llm_reply(q, hist, get_db())
    return ok({'reply': text, 'source': source})


if __name__ == '__main__':
    conn, seeded = dbm.ensure_ready()
    conn.close()
    print('[db] ready, seeded =', seeded)
    app.run(host='127.0.0.1', port=5000, debug=False)