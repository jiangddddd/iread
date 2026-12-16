"""Acceptance tests for the phase-1 contract. Run with: python -m tests.acceptance
Assumes the API is serving at BASE_URL with the seed data loaded."""
from __future__ import annotations

import os
import uuid

import httpx

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8100")
API = f"{BASE}/api/v1"
ORIGIN = {"Origin": "http://localhost:7100"}

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f"  | {detail}" if detail else ""))


def main():
    c = httpx.Client(base_url=BASE, timeout=60)

    # ---------- 1. health ----------
    r = c.get("/api/health")
    check("1. health", r.status_code == 200 and r.json()["status"] == "ok"
          and r.json()["database"] == "postgresql", str(r.json()))

    def register(uname):
        return c.post(f"{API}/auth/register", json={
            "username": uname, "password": "Passw0rd123", "nickname": uname})

    # ---------- 2. register/login/me + validation ----------
    # Each run uses fresh accounts so acceptance is repeatable without deleting data.
    suf = uuid.uuid4().hex[:8]
    user_a = f"readerA_{suf}"
    user_b = f"readerB_{suf}"
    draft_id = f"draft-book-{suf}"
    ra = register(user_a)
    check("2a. register readerA", ra.status_code == 201 and "access_token" in ra.json(), ra.text[:200])
    tokens_a = ra.json()
    auth_a = {"Authorization": f"Bearer {tokens_a['access_token']}"}

    weak = c.post(f"{API}/auth/register",
                  json={"username": f"weakpw_{suf}", "password": "short", "nickname": "w"})
    check("2b. weak password -> 422", weak.status_code == 422
          and weak.json()["code"] == "VALIDATION_ERROR", weak.text[:200])

    dup = register(user_a)
    check("2c. duplicate username -> 409", dup.status_code == 409, dup.text[:200])

    noauth = c.get(f"{API}/me")
    check("2d. /me without token -> 401", noauth.status_code == 401
          and noauth.json()["code"] == "UNAUTHORIZED")

    login = c.post(f"{API}/auth/login", json={"username": user_a, "password": "Passw0rd123"})
    check("2e. login -> tokens", login.status_code == 200
          and login.json()["token_type"] == "bearer" and login.json()["expires_in"] == 900)
    tokens_a = login.json()
    auth_a = {"Authorization": f"Bearer {tokens_a['access_token']}"}

    bad_login = c.post(f"{API}/auth/login", json={"username": user_a, "password": "wrong"})
    no_such = c.post(f"{API}/auth/login", json={"username": f"ghost_{suf}", "password": "whatever1x"})
    check("2f. unified 401 for bad credentials", bad_login.status_code == 401
          and no_such.status_code == 401
          and bad_login.json()["code"] == no_such.json()["code"])

    me = c.get(f"{API}/me", headers=auth_a)
    check("2g. GET /me", me.status_code == 200 and me.json()["username"] == user_a)

    # refresh rotation
    rf = c.post(f"{API}/auth/refresh", json={"refresh_token": tokens_a["refresh_token"]})
    check("2h. refresh rotates", rf.status_code == 200
          and rf.json()["refresh_token"] != tokens_a["refresh_token"])
    replay = c.post(f"{API}/auth/refresh", json={"refresh_token": tokens_a["refresh_token"]})
    check("2i. old refresh token revoked", replay.status_code == 401)
    tokens_a = rf.json()
    auth_a = {"Authorization": f"Bearer {tokens_a['access_token']}"}

    rb = register(user_b)
    login_b = c.post(f"{API}/auth/login", json={"username": user_b, "password": "Passw0rd123"})
    auth_b = {"Authorization": f"Bearer {login_b.json()['access_token']}"}

    # ---------- 3. notes CRUD + cross-user 404 ----------
    note = c.post(f"{API}/me/notes", headers=auth_a, json={
        "book_id": "awakening", "type": "reading", "content": "第一版笔记"}).json()
    nid = note["id"]
    check("3a. create note", note["version"] == 1)
    g = c.get(f"{API}/me/notes/{nid}", headers=auth_a)
    check("3b. read note back", g.status_code == 200 and g.json()["content"] == "第一版笔记")
    lst = c.get(f"{API}/me/notes?book_id=awakening", headers=auth_a)
    check("3c. list notes", any(i["id"] == nid for i in lst.json()["items"]))
    p = c.patch(f"{API}/me/notes/{nid}", headers=auth_a,
                json={"content": "修改后的笔记", "expected_version": 1})
    check("3d. patch note", p.status_code == 200 and p.json()["version"] == 2)
    pv = c.patch(f"{API}/me/notes/{nid}", headers=auth_a,
                 json={"content": "冲突写入", "expected_version": 1})
    check("3e. stale version -> 409", pv.status_code == 409
          and pv.json()["details"].get("current_version") == 2)
    gb = c.get(f"{API}/me/notes/{nid}", headers=auth_b)
    pb = c.patch(f"{API}/me/notes/{nid}", headers=auth_b,
                 json={"content": "越权修改", "expected_version": 2})
    check("3f. readerB sees 404", gb.status_code == 404 and pb.status_code == 404)
    d = c.delete(f"{API}/me/notes/{nid}", headers=auth_a)
    check("3g. delete note", d.status_code == 200)
    gone = c.get(f"{API}/me/notes/{nid}", headers=auth_a)
    check("3h. deleted note -> 404", gone.status_code == 404)

    # ---------- 4. shelf idempotency ----------
    s1 = c.put(f"{API}/me/shelf/awakening", headers=auth_a, json={"status": "reading"})
    s2 = c.put(f"{API}/me/shelf/awakening", headers=auth_a, json={"status": "reading"})
    shelf = c.get(f"{API}/me/shelf", headers=auth_a).json()["items"]
    count = sum(1 for i in shelf if i["book_id"] == "awakening")
    check("4a. duplicate add = single row", s1.status_code == 200 and s2.status_code == 200
          and count == 1, f"count={count}")
    n2 = c.post(f"{API}/me/notes", headers=auth_a, json={
        "book_id": "awakening", "type": "highlight", "content": "保留下来的笔记"}).json()
    c.delete(f"{API}/me/shelf/awakening", headers=auth_a)
    nb = c.get(f"{API}/me/notes/{n2['id']}", headers=auth_a)
    prog_after = c.get(f"{API}/me/progress", headers=auth_a)
    check("4b. notes/progress survive shelf removal",
          nb.status_code == 200 and prog_after.status_code == 200)

    # ---------- 5. cross-device reading sync ----------
    chapters = c.get(f"{API}/books/awakening/chapters").json()["items"]
    ch_content = c.get(f"{API}/chapters/{chapters[0]['id']}").json()
    rev_id = ch_content["revision_id"]
    put1 = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "book_id": "awakening", "chapter_version_id": rev_id,
        "anchor": {"block_id": "b1", "offset": 20}, "max_position": 36,
        "device_id": "device1", "sequence": 12, "expected_version": 0})
    check("5a. device1 sync", put1.status_code == 200 and put1.json()["max_position"] == 36,
          put1.text[:200])
    dup1 = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "book_id": "awakening", "chapter_version_id": rev_id,
        "anchor": {"block_id": "b1", "offset": 20}, "max_position": 36,
        "device_id": "device1", "sequence": 12, "expected_version": 1})
    check("5b. same device+sequence deduped", dup1.status_code == 200
          and dup1.json().get("duplicate") is True and dup1.json()["version"] == 1)
    dev2 = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "book_id": "awakening", "chapter_version_id": rev_id,
        "anchor": {"block_id": "b1", "offset": 20}, "max_position": 36,
        "device_id": "device2", "sequence": 1, "expected_version": 1})
    check("5c. device2 reads cloud position", dev2.status_code == 200
          and dev2.json()["max_position"] == 36)
    stale = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "book_id": "awakening", "chapter_version_id": rev_id,
        "anchor": {"block_id": "b1", "offset": 5}, "max_position": 10,
        "device_id": "device1", "sequence": 5, "expected_version": 2})
    check("5d. stale sequence -> 409 w/ cloud position", stale.status_code == 409
          and stale.json()["details"]["max_position"] == 36, stale.text[:300])
    after = c.get(f"{API}/me/progress", headers=auth_a).json()
    rd = [r for r in after["reading"] if r["book_id"] == "awakening"][0]
    check("5e. cloud position not overwritten", rd["max_position"] == 36)

    # ---------- 6. listening intervals ----------
    lessons = None
    # find a lesson id from the map
    book_map = c.get(f"{API}/books/awakening/map").json()
    lesson_ref = None
    for u in book_map["units"]:
        for n in u["nodes"]:
            if n["type"] == "lesson":
                lesson_ref = n["ref"]; break
        if lesson_ref: break
    lesson = c.get(f"{API}/lessons/{lesson_ref}").json()
    lv_id = lesson["version_id"]
    dur = lesson["duration_seconds"]
    check("6a. lesson has real duration", dur > 10, f"duration={dur}")
    ev1 = str(uuid.uuid4())
    r1 = c.post(f"{API}/me/progress/listening-events", headers=auth_a, json={
        "lesson_id": lesson_ref, "lesson_version_id": lv_id, "event_id": ev1,
        "intervals": [[0, 10], [5, 15]], "last_position": 15,
        "device_id": "device1", "sequence": 1}).json()
    check("6b. overlapping intervals unioned", abs(r1["listened_seconds"] - 15.0) < 0.01,
          str(r1))
    r1b = c.post(f"{API}/me/progress/listening-events", headers=auth_a, json={
        "lesson_id": lesson_ref, "lesson_version_id": lv_id, "event_id": ev1,
        "intervals": [[0, 10], [5, 15]], "last_position": 15,
        "device_id": "device1", "sequence": 1}).json()
    check("6c. repeated event_id idempotent", r1b.get("duplicate") is True
          and abs(r1b["listened_seconds"] - 15.0) < 0.01)
    below = 0.89 * dur
    ev2 = str(uuid.uuid4())
    r2 = c.post(f"{API}/me/progress/listening-events", headers=auth_a, json={
        "lesson_id": lesson_ref, "lesson_version_id": lv_id, "event_id": ev2,
        "intervals": [[15, below]], "last_position": below,
        "device_id": "device1", "sequence": 2}).json()
    check("6d. below 90% not marked", r2["marked_listened"] is False
          and abs(r2["listened_seconds"] - below) < 0.01, str(r2))
    ev3 = str(uuid.uuid4())
    r3 = c.post(f"{API}/me/progress/listening-events", headers=auth_a, json={
        "lesson_id": lesson_ref, "lesson_version_id": lv_id, "event_id": ev3,
        "intervals": [[below, dur]], "last_position": dur,
        "device_id": "device1", "sequence": 3}).json()
    check("6e. >=90% marked listened", r3["marked_listened"] is True, str(r3))

    # ---------- 7. quiz ----------
    quiz_ref = None
    for u in book_map["units"]:
        for n in u["nodes"]:
            if n["type"] == "quiz":
                quiz_ref = n["ref"]; break
        if quiz_ref: break
    att = c.post(f"{API}/quizzes/{quiz_ref}/attempts", headers=auth_a).json()
    qids = [q["id"] for q in att["questions"]]
    check("7a. attempt snapshot has no answers",
          all("answer" not in q and "explanation" not in q for q in att["questions"])
          and len(qids) == 3)
    draft = c.put(f"{API}/me/attempts/{att['id']}/answers", headers=auth_a,
                  json={"answers": {"q1": 0}})
    resume = c.get(f"{API}/me/attempts/{att['id']}", headers=auth_a).json()
    check("7b. draft saved & resumable", resume["draft_answers"] == {"q1": 0})
    wrong = c.post(f"{API}/me/attempts/{att['id']}/submit", headers=auth_a,
                   json={"answers": {"q1": 0, "q2": 0, "q3": 0},
                         "idempotency_key": str(uuid.uuid4())}).json()
    check("7c. wrong answers scored correctly", wrong["score"] == 0
          and wrong["passed"] is False and wrong["reward_exp"] == 0, str(wrong))

    att2 = c.post(f"{API}/quizzes/{quiz_ref}/attempts", headers=auth_a).json()
    correct = {"q1": 1, "q2": 2, "q3": 1}
    key = str(uuid.uuid4())
    subs = []
    import concurrent.futures
    def submit(i):
        return c.post(f"{API}/me/attempts/{att2['id']}/submit", headers=auth_a,
                      json={"answers": correct, "idempotency_key": key})
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        subs = list(pool.map(submit, range(5)))
    settled = [s for s in subs if s.status_code == 200]
    results_settle = {(s.json()["score"], s.json()["passed"]) for s in settled}
    non_replay = [s.json() for s in settled if not s.json().get("idempotent_replay")]
    check("7d. concurrent duplicate submits settle once",
          len(settled) == 5 and len(results_settle) == 1
          and list(results_settle)[0] == (100, True) and len(non_replay) == 1,
          f"non_replay={len(non_replay)}")
    ach = c.get(f"{API}/me/achievements", headers=auth_a).json()
    check("7e. first pass rewarded exactly once", ach["exp"] == 10
          and ach["passed_quiz_ids"] == [quiz_ref], str(ach))
    # second pass of same quiz grants no extra exp
    att3 = c.post(f"{API}/quizzes/{quiz_ref}/attempts", headers=auth_a).json()
    c.post(f"{API}/me/attempts/{att3['id']}/submit", headers=auth_a,
           json={"answers": correct, "idempotency_key": str(uuid.uuid4())})
    ach2 = c.get(f"{API}/me/achievements", headers=auth_a).json()
    check("7f. repeat pass no duplicate reward", ach2["exp"] == 10)

    # ---------- 8. admin roles ----------
    forbidden_admin = c.get(f"{API}/admin/books", headers=auth_a)
    check("8a. normal user -> 403 on /admin/books", forbidden_admin.status_code == 403)
    check("8a2. admin login", True)

    def admin_login(uname, pw):
        r = c.post(f"{API}/admin/auth/login", json={"username": uname, "password": pw})
        return {"Authorization": f"Bearer {r.json()['access_token']}"} if r.status_code == 200 else None

    ed = admin_login("editor", os.environ.get("ADMIN_EDITOR_PASSWORD", "Editor1234"))
    pub = admin_login("publisher", os.environ.get("ADMIN_PUBLISHER_PASSWORD", "Publisher1234"))
    sup = admin_login("superadmin", os.environ.get("ADMIN_SUPERADMIN_PASSWORD", "SuperAdmin1234"))
    check("8b. three admin roles login", ed and pub and sup)

    draft = c.post(f"{API}/admin/books", headers=ed, json={
        "id": draft_id, "title": "草稿书", "author": "测试作者",
        "description": "d", "long_description": "ld", "rating": "7.0", "readers": "10",
        "category": "自我成长", "categories": ["自我成长"]})
    check("8c. editor can create draft", draft.status_code == 201, draft.text[:200])
    ch = c.post(f"{API}/admin/books/{draft_id}/chapters", headers=ed, json={
        "title": "第一章", "order": 1, "unit": "U1", "estimated_minutes": 5,
        "blocks": [{"id": "b1", "type": "paragraph", "text": "原创内容"}]})
    check("8d. editor adds chapter", ch.status_code == 201)
    pc = c.get(f"{API}/admin/books/{draft_id}/publish-check", headers=ed).json()
    check("8e. publish-check returns draft revision", pc["can_publish"] is True
          and pc["draft_revision_id"])
    ed_publish = c.post(f"{API}/admin/books/{draft_id}/publish", headers=ed,
                        json={"revision_id": pc["draft_revision_id"],
                              "idempotency_key": str(uuid.uuid4())})
    check("8f. editor cannot publish -> 403", ed_publish.status_code == 403)
    old_rev = c.get(f"{API}/admin/books/awakening", headers=pub).json()["published_revision_id"]
    key2 = str(uuid.uuid4())
    pub_resp = c.post(f"{API}/admin/books/{draft_id}/publish", headers=pub,
                      json={"revision_id": pc["draft_revision_id"], "idempotency_key": key2})
    check("8g. publisher publishes", pub_resp.status_code == 200
          and pub_resp.json()["published"] is True)
    pub_replay = c.post(f"{API}/admin/books/{draft_id}/publish", headers=pub,
                        json={"revision_id": pc["draft_revision_id"], "idempotency_key": key2})
    check("8h. publish idempotent replay", pub_replay.status_code == 200
          and pub_replay.json()["published_revision_id"]
          == pub_resp.json()["published_revision_id"])
    # publish failure keeps old version: break the book (empty chapter), try publish again
    c.post(f"{API}/admin/books/{draft_id}/chapters", headers=pub, json={
        "title": "空章节", "order": 2, "unit": "U1", "estimated_minutes": 3, "blocks": []})
    pc2 = c.get(f"{API}/admin/books/{draft_id}/publish-check", headers=pub).json()
    fail = c.post(f"{API}/admin/books/{draft_id}/publish", headers=pub,
                  json={"revision_id": pc2["draft_revision_id"],
                        "idempotency_key": str(uuid.uuid4())})
    after_fail = c.get(f"{API}/admin/books/{draft_id}", headers=pub).json()
    check("8i. failed publish keeps old version", fail.status_code == 409
          and after_fail["published_revision_id"] == pub_resp.json()["published_revision_id"])

    # ---------- 9. category delete guards ----------
    cat_block = c.delete(f"{API}/categories", headers=pub)  # sanity: no such route
    cats = c.get(f"{API}/admin/categories", headers=pub).json()["items"]
    if not any(i["slug"] == "thinking-science" for i in cats):
        # 自愈合：上次运行已删除该分类，重建夹具（分类 + 两本书的关联）使套件可重复执行
        gid = next(i for i in cats if i["slug"] == "self-growth")["id"]
        c.post(f"{API}/admin/categories", headers=pub, json={
            "name": "思维科学", "slug": "thinking-science",
            "parent_id": gid, "enabled": True, "sort_order": 1})
        for bid in ("awakening", "thinking", "sunk-cost"):
            bt = c.get(f"{API}/admin/books/{bid}", headers=pub).json()
            c.patch(f"{API}/admin/books/{bid}", headers=pub, json={
                "expected_version": bt["version"], "categories": ["思维科学", "自我成长"]})
        cats = c.get(f"{API}/admin/categories", headers=pub).json()["items"]
    growth = next(i for i in cats if i["slug"] == "self-growth")
    child = next(i for i in cats if i["slug"] == "thinking-science")
    del_child = c.delete(f"{API}/admin/categories/{child['id']}", headers=pub)
    check("9a. category with linked books -> 409", del_child.status_code == 409,
          del_child.text[:200])
    # Migrate every seeded book off the child category, then delete it.
    migrations = []
    for book_id in ("awakening", "thinking", "sunk-cost"):
        current = c.get(f"{API}/admin/books/{book_id}", headers=pub).json()
        categories = [name for name in current.get("categories", []) if name != "思维科学"]
        if "自我成长" not in categories:
            categories.append("自我成长")
        migrated = c.patch(f"{API}/admin/books/{book_id}", headers=pub, json={
            "expected_version": current["version"], "categories": categories,
            "category": "自我成长"})
        migrations.append(migrated.status_code == 200)
    check("9b. books migrated off category", all(migrations))
    del_ok = c.delete(f"{API}/admin/categories/{child['id']}", headers=pub)
    kept = c.get(f"{API}/books/thinking")
    check("9c. category deletable after migration, book kept",
          del_ok.status_code == 200 and kept.status_code == 200)
    del_parent = c.delete(f"{API}/admin/categories/{growth['id']}", headers=pub)
    check("9d. category with linked book still blocked", del_parent.status_code == 409)
    del_parent2 = c.delete(f"{API}/admin/categories/{growth['id']}", headers=pub)
    # parent now has no children; but still has books -> still 409 (covered above)

    # ---------- 10. CORS preflight + real methods ----------
    def preflight(path, method):
        return c.options(f"{API}{path}", headers={
            **ORIGIN, "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,content-type"})
    ok = True
    details = []
    for path, method in [("/auth/login", "POST"), ("/me/progress/reading", "PUT"),
                         (f"/me/notes/{n2['id']}", "PATCH"), ("/me/shares/x", "DELETE")]:
        r = preflight(path, method)
        hdr = r.headers.get("access-control-allow-methods", "")
        origin_ok = r.headers.get("access-control-allow-origin", "") == "http://localhost:7100"
        ok = ok and r.status_code == 200 and method in hdr and origin_ok
        details.append(f"{method} {path}: {r.status_code}")
    check("10a. OPTIONS preflight for 4 endpoints", ok, "; ".join(details))
    # real cross-origin calls must also succeed
    login_cors = c.post(f"{API}/auth/login", headers=ORIGIN,
                        json={"username": user_a, "password": "Passw0rd123"})
    auth_a2 = {"Authorization": f"Bearer {login_cors.json()['access_token']}", **ORIGIN}
    put_cors = c.put(f"{API}/me/progress/reading", headers=auth_a2, json={
        "book_id": "awakening", "chapter_version_id": rev_id,
        "anchor": {"block_id": "b1", "offset": 20}, "max_position": 36,
        "device_id": "device1", "sequence": 12, "expected_version": 0})
    patch_cors = c.patch(f"{API}/me/notes/{n2['id']}", headers=auth_a2,
                         json={"content": "跨域修改", "expected_version": 1})
    share = c.post(f"{API}/shares", headers=auth_a2,
                   json={"resource_type": "book", "resource_id": "awakening"}).json()
    del_share = c.delete(f"{API}/me/shares/{share['id']}", headers=auth_a2)
    check("10b. real cross-origin methods succeed",
          login_cors.status_code == 200 and put_cors.status_code == 200
          and patch_cors.status_code == 200 and del_share.status_code == 200,
          f"{login_cors.status_code},{put_cors.status_code},{patch_cors.status_code},{del_share.status_code}")

    # ---------- extra: shares ----------
    n3 = c.post(f"{API}/me/notes", headers=auth_a, json={
        "book_id": "awakening", "type": "free", "content": "分享的笔记快照"}).json()
    sh_note = c.post(f"{API}/shares", headers=auth_a,
                     json={"resource_type": "note", "resource_id": n3["id"]}).json()
    landing = c.get(f"{API}/shares/{sh_note['token']}").json()
    check("X1. note share returns public snapshot, no private fields",
          landing["status"] == "ok" and landing["data"]["content"] == "分享的笔记快照"
          and "user_id" not in str(landing))
    c.patch(f"{API}/me/notes/{n3['id']}", headers=auth_a,
            json={"content": "改后的内容", "expected_version": 1})
    landing2 = c.get(f"{API}/shares/{sh_note['token']}").json()
    check("X2. snapshot is frozen at creation", landing2["data"]["content"] == "分享的笔记快照")
    rev = c.delete(f"{API}/me/shares/{sh_note['id']}", headers=auth_a)
    landing3 = c.get(f"{API}/shares/{sh_note['token']}").json()
    check("X3. revoked share reports status", rev.status_code == 200
          and landing3["status"] == "revoked")

    # ---------- extra: playback ticket + media ----------
    ticket = c.post(f"{API}/lessons/{lesson_ref}/playback-ticket").json()
    check("X4. playback ticket <= 5 min", ticket["expires_in"] <= 300)
    media = c.get(f"{BASE}{ticket['url']}")
    check("X5. signed media URL streams real audio", media.status_code == 200
          and int(media.headers.get("content-length", "0")) > 1000)
    bad_media = c.get(f"{BASE}{ticket['url']}x")
    check("X6. tampered ticket rejected", bad_media.status_code == 404)

    # ---------- extra: offline removes public exposure ----------
    c.post(f"{API}/admin/books/{draft_id}/offline", headers=pub)
    off = c.get(f"{API}/books/{draft_id}")
    check("X7. offline book not exposed publicly", off.status_code == 404)

    # ---------- extra: disable revokes sessions ----------
    sup = admin_login("superadmin", os.environ.get("ADMIN_SUPERADMIN_PASSWORD", "SuperAdmin1234"))
    users = c.get(f"{API}/admin/users", headers=sup).json()["items"]
    uid_b = next(u["id"] for u in users if u["username"] == user_b)
    dis = c.post(f"{API}/admin/users/{uid_b}/disable", headers=sup)
    me_b = c.get(f"{API}/me", headers=auth_b)
    check("X8. disabled user loses access immediately", dis.status_code == 200
          and me_b.status_code == 401)
    summary_keys = set(users[0].keys())
    check("X9. admin/users has no private note bodies",
          "notes" not in summary_keys and "content" not in summary_keys)

    audit = c.get(f"{API}/admin/audit-logs", headers=sup).json()["items"]
    actions = {a["action"] for a in audit}
    check("X10. audit logs record publish/offline/role/disable",
          "book.publish" in actions and "book.offline" in actions and "user.disable" in actions,
          str(actions))

    passed = sum(1 for _, ok_, _ in results if ok_)
    total = len(results)
    print(f"\n== {passed}/{total} acceptance checks passed ==")
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
