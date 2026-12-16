"""V2.4 契约验收：独立原文/精读进度、lookup 禁写、continue_here、operation_id 去重、
版本冲突、笔记 client_note_id 去重、观点分享、未取整判分、首页活动版本。
运行：python -m tests.acceptance_v24   （需已迁移并播种的服务运行在 BASE_URL）"""
from __future__ import annotations

import os
import threading
import time
import uuid

import httpx

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8100")
API = f"{BASE}/api/v1"

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f"  | {detail}" if detail else ""))


def main():
    c = httpx.Client(base_url=BASE, timeout=60)
    suf = uuid.uuid4().hex[:8]

    def register(uname):
        r = c.post(f"{API}/auth/register", json={
            "username": uname, "password": "Passw0rd123", "nickname": uname})
        assert r.status_code == 201, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    auth_a = register(f"v24a_{suf}")
    auth_b = register(f"v24b_{suf}")

    # ---------- V1. 观点目录 ----------
    ins = c.get(f"{API}/books/sunk-cost/insights")
    items = ins.json().get("items", []) if ins.status_code == 200 else []
    check("V1a. insights list: 5 published, ordered", ins.status_code == 200
          and len(items) == 5 and [i["order"] for i in items] == [1, 2, 3, 4, 5],
          ins.text[:200])
    p03 = items[2] if len(items) >= 3 else {}
    src = (p03.get("sources") or [{}])[0]
    check("V1b. P03 source anchors S03 quote [9,15)",
          p03.get("question") == "腾出来的两小时能做什么？"
          and src.get("block_id") == "S03" and src.get("start") == 9
          and src.get("end") == 15 and src.get("quote") == "她拿出一张纸", str(src)[:200])
    check("V1c. sample book has no audio (未配置录音)",
          ins.json().get("has_audio") is False
          and all(i.get("audio_available") is False for i in items))
    old_ins = c.get(f"{API}/books/awakening/insights")
    check("V1d. 无观点的书返回空集合", old_ins.status_code == 200
          and old_ins.json()["items"] == [] and old_ins.json()["total"] == 0)

    # 章节定位：S01 在第一章，S03 在第二章
    chapters = c.get(f"{API}/books/sunk-cost/chapters").json()["items"]
    ch1 = c.get(f"{API}/chapters/{chapters[0]['id']}").json()
    ch2 = c.get(f"{API}/chapters/{chapters[1]['id']}").json()
    cv1, cv2 = ch1["revision_id"], ch2["revision_id"]
    s01 = [b for b in ch1["blocks"] if b["id"] == "S01"][0]
    check("V1e. 章节块保留 S01/S03 代号",
          s01["id"] == "S01" and any(b["id"] == "S03" for b in ch2["blocks"]))

    # ---------- V2. lookup 禁止写入（D03：查证期间原文写入为 0 次） ----------
    lookup = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "operation_id": f"lk-{suf}", "device_id": "phone-A", "sequence": 1,
        "expected_version": 0, "book_id": "sunk-cost", "mode": "lookup",
        "anchor": {"chapter_version_id": cv2, "block_id": "S03", "offset": 9}})
    check("V2a. lookup 写入被拒绝", lookup.status_code == 400
          and lookup.json()["code"] == "LOOKUP_WRITE_FORBIDDEN", lookup.text[:200])
    prog0 = c.get(f"{API}/me/progress", headers=auth_a).json()
    check("V2b. lookup 未产生原文进度",
          all(r["book_id"] != "sunk-cost" for r in prog0["reading"]))
    home0 = c.get(f"{API}/me/reading-home", headers=auth_a).json()
    check("V2c. lookup 未写入首页活动", home0["mode"] is None
          and home0["activity_version"] == 0, str(home0)[:200])

    # ---------- V3. 原文进度（S01）与精读进度（P03）相互独立 ----------
    put_s01 = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "operation_id": f"rd1-{suf}", "device_id": "phone-A", "sequence": 2,
        "expected_version": 0, "book_id": "sunk-cost", "mode": "primary",
        "anchor": {"chapter_version_id": cv1, "block_id": "S01", "offset": 0}})
    check("V3a. 原文进度设在 S01", put_s01.status_code == 200
          and put_s01.json()["version"] == 1, put_s01.text[:200])
    put_p03 = c.put(f"{API}/me/progress/insights", headers=auth_a, json={
        "operation_id": f"in1-{suf}", "device_id": "phone-A", "sequence": 1,
        "expected_version": 0, "book_id": "sunk-cost", "insight_id": p03["id"],
        "mode": "primary"})
    check("V3b. 精读进度停在 P03", put_p03.status_code == 200
          and put_p03.json()["version"] == 1, put_p03.text[:200])
    prog1 = c.get(f"{API}/me/progress", headers=auth_a).json()
    rd1 = [r for r in prog1["reading"] if r["book_id"] == "sunk-cost"][0]
    ip1 = [i for i in prog1["insights"] if i["book_id"] == "sunk-cost"][0]
    check("V3c. 两类进度分别保存", rd1["anchor"]["block_id"] == "S01"
          and ip1["insight_id"] == p03["id"])

    # continue_here：从查证处主动采用 S03（U07）
    put_ch = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "operation_id": f"ch-{suf}", "device_id": "phone-A", "sequence": 3,
        "expected_version": 1, "book_id": "sunk-cost", "mode": "primary",
        "intent": "continue_here",
        "anchor": {"chapter_version_id": cv2, "block_id": "S03", "offset": 9}})
    check("V3d. continue_here 更新原文到 S03", put_ch.status_code == 200
          and put_ch.json()["anchor"]["block_id"] == "S03"
          and put_ch.json()["anchor"]["offset"] == 9
          and put_ch.json()["version"] == 2, put_ch.text[:200])
    prog2 = c.get(f"{API}/me/progress", headers=auth_a).json()
    ip2 = [i for i in prog2["insights"] if i["book_id"] == "sunk-cost"][0]
    rd2 = [r for r in prog2["reading"] if r["book_id"] == "sunk-cost"][0]
    check("V3e. 精读位置保留，最远锚点推进到 S03",
          ip2["insight_id"] == p03["id"]
          and rd2["max_anchor"]["block_id"] == "S03")

    # ---------- V4. 首页最近活动与活动版本 ----------
    home1 = c.get(f"{API}/me/reading-home", headers=auth_a).json()
    check("V4a. 首页返回最近主动模式与目标", home1["mode"] == "reading"
          and home1["target"]["book_id"] == "sunk-cost"
          and home1["target"]["block_id"] == "S03"
          and home1["activity_version"] >= 1, str(home1)[:200])
    check("V4b. 其他进度随首页返回",
          any(r["book_id"] == "sunk-cost" for r in home1["other_progress"]["reading"])
          and any(i["book_id"] == "sunk-cost" for i in home1["other_progress"]["insights"]))
    # 迟到的请求不得把首页切回旧模式（活动版本过期：只更新进度，不回切首页）
    stale_home = c.put(f"{API}/me/progress/insights", headers=auth_a, json={
        "operation_id": f"in2-{suf}", "device_id": "phone-A", "sequence": 2,
        "expected_version": 1, "expected_activity_version": 0,
        "book_id": "sunk-cost", "insight_id": items[0]["id"], "mode": "primary"})
    home2 = c.get(f"{API}/me/reading-home", headers=auth_a).json()
    check("V4c. 活动版本过期：进度更新但首页不回切",
          stale_home.status_code == 200 and home2["mode"] == "reading",
          f"{stale_home.status_code} home={home2['mode']}")

    # ---------- V5. operation_id 去重与版本冲突（D04） ----------
    payload_x = {"operation_id": f"opx-{suf}", "device_id": "dev-X", "sequence": 1,
                 "expected_version": 2, "book_id": "sunk-cost", "mode": "primary",
                 "anchor": {"chapter_version_id": cv1, "block_id": "S02", "offset": 3}}
    ok1 = c.put(f"{API}/me/progress/reading", headers=auth_a, json=payload_x)
    check("V5a. 条件写入成功", ok1.status_code == 200 and ok1.json()["version"] == 3,
          ok1.text[:200])
    replay = c.put(f"{API}/me/progress/reading", headers=auth_a, json=payload_x)
    check("V5b. 同 operation_id 同载荷重放返回原结果，版本不再增加",
          replay.status_code == 200 and replay.json()["version"] == 3
          and replay.json()["anchor"]["block_id"] == "S02", replay.text[:200])
    mismatch = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        **payload_x, "anchor": {"chapter_version_id": cv1, "block_id": "S01", "offset": 1},
        "sequence": 9})
    check("V5c. 同 operation_id 不同载荷拒绝写入", mismatch.status_code == 409
          and mismatch.json()["code"] == "OPERATION_ID_MISMATCH", mismatch.text[:200])

    # 并发：两端同一初始版本提交不同位置 -> 一次成功、一次冲突
    barrier = threading.Barrier(2)
    outcomes = {}

    def concurrent(name, block, offset):
        barrier.wait()
        r = c.put(f"{API}/me/progress/reading", headers=auth_b, json={
            "operation_id": f"cc-{name}-{suf}", "device_id": f"dev-{name}", "sequence": 1,
            "expected_version": 1, "book_id": "sunk-cost", "mode": "primary",
            "anchor": {"chapter_version_id": cv1, "block_id": block, "offset": offset}})
        outcomes[name] = r

    # 先给账号 B 建一行进度，使两端以同一版本（1）竞争
    c.put(f"{API}/me/progress/reading", headers=auth_b, json={
        "device_id": "dev-seed", "sequence": 1, "expected_version": 0,
        "book_id": "sunk-cost", "mode": "primary",
        "anchor": {"chapter_version_id": cv1, "block_id": "S01", "offset": 0}})
    t1 = threading.Thread(target=concurrent, args=("p", "S01", 5))
    t2 = threading.Thread(target=concurrent, args=("q", "S02", 8))
    for t in (t1, t2):
        t.start()
    for t in (t1, t2):
        t.join()
    codes = sorted(r.status_code for r in outcomes.values())
    winner = next(r for r in outcomes.values() if r.status_code == 200)
    loser = next(r for r in outcomes.values() if r.status_code != 200)
    check("V5d. 并发同版本：一次成功一次 409", codes == [200, 409], str(codes))
    d = loser.json()
    check("V5e. 409 返回云端位置与可读标签", d["code"] == "PROGRESS_CONFLICT"
          and d["details"]["version"] == 2 and d["details"].get("anchor")
          and d["details"].get("label") == "第一章 收据上的数字", str(d)[:300])
    # 重放成功方请求（同 operation_id 同载荷）：返回原结果，版本不再增加
    win_name = "p" if outcomes["p"].status_code == 200 else "q"
    win_replay = c.put(f"{API}/me/progress/reading", headers=auth_b, json={
        "operation_id": f"cc-{win_name}-{suf}", "device_id": f"dev-{win_name}",
        "sequence": 1, "expected_version": 1, "book_id": "sunk-cost", "mode": "primary",
        "anchor": {"chapter_version_id": cv1,
                   "block_id": "S01" if win_name == "p" else "S02",
                   "offset": 5 if win_name == "p" else 8}})
    check("V5f. 重放成功方请求：原结果、版本不增加",
          win_replay.status_code == 200
          and win_replay.json()["version"] == winner.json()["version"] == 2,
          f"{win_replay.status_code} v={win_replay.json().get('version')}")

    # ---------- V5g/h. 浏览器毫秒级序号不会溢出 PostgreSQL INTEGER ----------
    millis = int(time.time() * 1000)
    large_reading = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "operation_id": f"rd-ms-{suf}", "device_id": "phone-A", "sequence": millis,
        "expected_version": 3, "book_id": "sunk-cost", "mode": "primary",
        "anchor": {"chapter_version_id": cv1, "block_id": "S01", "offset": 4}})
    check("V5g. 原文接受毫秒级同步序号", large_reading.status_code == 200
          and large_reading.json()["version"] == 4, large_reading.text[:200])
    large_insight = c.put(f"{API}/me/progress/insights", headers=auth_a, json={
        "operation_id": f"in-ms-{suf}", "device_id": "phone-A", "sequence": millis + 1,
        "expected_version": 2, "book_id": "sunk-cost", "insight_id": p03["id"],
        "mode": "primary"})
    check("V5h. 精读接受毫秒级同步序号", large_insight.status_code == 200
          and large_insight.json()["version"] == 3, large_insight.text[:200])

    # ---------- V6. 修订变更 ----------
    rev_changed = c.put(f"{API}/me/progress/reading", headers=auth_a, json={
        "operation_id": f"rv-{suf}", "device_id": "phone-A", "sequence": millis + 2,
        "expected_version": 4, "book_id": "sunk-cost", "mode": "primary",
        "revision_id": str(uuid.uuid4()),
        "anchor": {"chapter_version_id": cv1, "block_id": "S01", "offset": 2}})
    check("V6. 修订不一致返回 REVISION_CHANGED", rev_changed.status_code == 409
          and rev_changed.json()["code"] == "REVISION_CHANGED", rev_changed.text[:200])

    # ---------- V7. 笔记 client_note_id 去重（D05） ----------
    note1 = c.post(f"{API}/me/notes", headers=auth_a, json={
        "book_id": "sunk-cost", "client_note_id": f"cn-{suf}",
        "type": "reading", "content": "周六先试拍再决定", "quote": "她拿出一张纸",
        "chapter_version_id": cv2, "block_id": "S03", "anchor_start": 9, "anchor_end": 15})
    note2 = c.post(f"{API}/me/notes", headers=auth_a, json={
        "book_id": "sunk-cost", "client_note_id": f"cn-{suf}",
        "type": "reading", "content": "周六先试拍再决定", "quote": "她拿出一张纸",
        "chapter_version_id": cv2, "block_id": "S03", "anchor_start": 9, "anchor_end": 15})
    check("V7a. 同 client_note_id 重试返回同一笔记", note1.status_code == 201
          and note2.status_code == 200 and note2.json()["id"] == note1.json()["id"],
          f"{note1.status_code},{note2.status_code}")
    lst = c.get(f"{API}/me/notes", headers=auth_a, params={"book_id": "sunk-cost"}).json()
    same = [n for n in lst["items"] if n.get("client_note_id") == f"cn-{suf}"]
    check("V7b. 服务端只有一条笔记", len(same) == 1)
    cross = c.get(f"{API}/me/notes/{note1.json()['id']}", headers=auth_b)
    check("V7c. 其他账号读取返回 404", cross.status_code == 404)

    # ---------- V8. 观点分享（U02：直达、撤销） ----------
    sh = c.post(f"{API}/shares", headers=auth_a,
                json={"resource_type": "insight", "resource_id": p03["id"]})
    check("V8a. 创建观点分享", sh.status_code == 201 and sh.json().get("token"),
          sh.text[:200])
    landing = c.get(f"{API}/shares/{sh.json()['token']}").json()
    check("V8b. 分享落地页直达观点内容", landing.get("status") == "ok"
          and landing["data"]["question"] == "腾出来的两小时能做什么？"
          and landing["data"]["sources"][0]["quote"] == "她拿出一张纸"
          and "user_id" not in str(landing), str(landing)[:200])
    c.delete(f"{API}/me/shares/{sh.json()['id']}", headers=auth_a)
    landing2 = c.get(f"{API}/shares/{sh.json()['token']}").json()
    check("V8c. 撤销后旧链接不再交付内容", landing2.get("status") == "revoked")
    bad_share = c.post(f"{API}/shares", headers=auth_a,
                       json={"resource_type": "insight", "resource_id": str(uuid.uuid4())})
    check("V8d. 分享不存在的观点返回 404", bad_share.status_code == 404)

    # ---------- V9. 未取整判分（T09：BAC 未通过、BAA 通过、重交不重复计奖） ----------
    quiz_id = None
    for u in c.get(f"{API}/books/sunk-cost/map").json()["units"]:
        for n in u["nodes"]:
            if n["type"] == "quiz":
                quiz_id = n["ref"]
    at1 = c.post(f"{API}/quizzes/{quiz_id}/attempts", headers=auth_a)
    qids = [q["id"] for q in at1.json()["questions"]]
    check("V9a. 取题不含答案", all("answer" not in q for q in at1.json()["questions"]))
    sub1 = c.post(f"{API}/me/attempts/{at1.json()['id']}/submit", headers=auth_a,
                  json={"answers": {qids[0]: 1, qids[1]: 0, qids[2]: 2},
                        "idempotency_key": f"sub1-{suf}"})  # B,A,C：两题正确
    check("V9b. B,A,C 两题正确未通过", sub1.status_code == 200
          and sub1.json()["passed"] is False and sub1.json()["score"] == 67
          and sub1.json()["reward_exp"] == 0, sub1.text[:200])
    at2 = c.post(f"{API}/quizzes/{quiz_id}/attempts", headers=auth_a)
    sub2 = c.post(f"{API}/me/attempts/{at2.json()['id']}/submit", headers=auth_a,
                  json={"answers": {qids[0]: 1, qids[1]: 0, qids[2]: 0},
                        "idempotency_key": f"sub2-{suf}"})  # B,A,A
    check("V9c. B,A,A 满分通过并发奖", sub2.status_code == 200
          and sub2.json()["passed"] is True and sub2.json()["score"] == 100
          and sub2.json()["reward_exp"] == 10, sub2.text[:200])
    sub2b = c.post(f"{API}/me/attempts/{at2.json()['id']}/submit", headers=auth_a,
                   json={"answers": {qids[0]: 1, qids[1]: 0, qids[2]: 0},
                         "idempotency_key": f"sub2-{suf}"})
    check("V9d. 重复交卷返回原结果不重复计奖", sub2b.status_code == 200
          and sub2b.json()["reward_exp"] == 0 and sub2b.json()["score"] == 100)

    # ---------- V10. 听讲区间并集（D06 等比：100s→24s，覆盖 50% 未达 90%） ----------
    lesson_id = None
    for u in c.get(f"{API}/books/awakening/map").json()["units"]:
        for n in u["nodes"]:
            if n["type"] == "lesson":
                lesson_id = n["ref"]
                break
        if lesson_id:
            break
    lesson = c.get(f"{API}/lessons/{lesson_id}").json()
    dur = lesson["duration_seconds"]
    k = dur / 100.0
    for i, (a, b) in enumerate([(0, 20), (80, 100), (10, 30)]):
        r = c.post(f"{API}/me/progress/listening-events", headers=auth_a, json={
            "lesson_id": lesson_id, "lesson_version_id": lesson["version_id"],
            "event_id": f"d06-{i}-{suf}", "intervals": [[a * k, b * k]],
            "last_position": b * k, "device_id": "phone-A", "sequence": 10 + i})
    body = r.json()
    check("V10. 区间合并为两段共 50%，未标记已听",
          abs(body["listened_seconds"] - 50 * k) < 0.05
          and body["marked_listened"] is False,
          f"listened={body['listened_seconds']} dur={dur}")

    # ---------- V11. 旧客户端载荷兼容（无 operation_id / mode / intent） ----------
    legacy = c.put(f"{API}/me/progress/reading", headers=auth_b, json={
        "book_id": "awakening", "chapter_version_id": None,
        "anchor": {"block_id": "b1", "offset": 7}, "max_position": 7,
        "device_id": "old-app", "sequence": 1, "expected_version": 0})
    check("V11a. 一期载荷仍可写入", legacy.status_code == 200
          and legacy.json()["max_position"] == 7, legacy.text[:200])
    legacy_dup = c.put(f"{API}/me/progress/reading", headers=auth_b, json={
        "book_id": "awakening", "chapter_version_id": None,
        "anchor": {"block_id": "b1", "offset": 7}, "max_position": 7,
        "device_id": "old-app", "sequence": 1, "expected_version": 0})
    check("V11b. 一期设备序号去重仍生效", legacy_dup.status_code == 200
          and legacy_dup.json()["duplicate"] is True
          and legacy_dup.json()["version"] == 1)

    # ---------- summary ----------
    failed = [n for n, ok, _ in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    if failed:
        print("FAILED:", failed)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
