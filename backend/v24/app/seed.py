"""Seed data: categories, 6 books (incl. `awakening` full demo), 3 admin roles, real sample audio.
All chapter/lesson text is original demo content written for this project."""
from __future__ import annotations

import math
import os
import uuid
import wave
from array import array
from datetime import datetime, timezone

from sqlalchemy import select

from .db import SessionLocal, engine, Base
from .models import (
    AdminUser, Book, BookRevision, Category, Chapter, ChapterRevision, Insight,
    Lesson, LessonVersion, Quiz, QuizVersion,
)
from .security import hash_password

MEDIA_DIR = os.path.join(os.path.dirname(__file__), "..", "media_private")


def _ensure_audio(name: str, freq: int, seconds: int) -> float:
    """Generate a real playable WAV sample using only the Python standard library."""
    os.makedirs(MEDIA_DIR, exist_ok=True)
    path = os.path.join(MEDIA_DIR, name)
    sample_rate = 16000
    if not os.path.isfile(path):
        samples = array('h', (
            int(5000 * math.sin(2 * math.pi * freq * index / sample_rate))
            for index in range(sample_rate * seconds)
        ))
        with wave.open(path, 'wb') as audio:
            audio.setnchannels(1)
            audio.setsampwidth(2)
            audio.setframerate(sample_rate)
            audio.writeframes(samples.tobytes())
    with wave.open(path, 'rb') as audio:
        return audio.getnframes() / audio.getframerate()


def para(blocks, texts, prefix):
    return [{"id": f"{prefix}-b{i+1}", "type": "paragraph", "text": t} for i, t in enumerate(texts)]


def seed(db):
    # ---------- categories (two levels) ----------
    def cat(name, slug, parent=None, order=0):
        c = db.execute(select(Category).where(Category.slug == slug)).scalar_one_or_none()
        if c:
            return c
        c = Category(name=name, slug=slug, parent_id=parent.id if parent else None,
                     enabled=True, sort_order=order)
        db.add(c)
        db.flush()
        return c

    growth = cat("自我成长", "self-growth", order=1)
    thinking_cat = cat("思维科学", "thinking-science", parent=growth, order=1)
    history = cat("历史人文", "history", order=2)
    philosophy = cat("心理哲学", "philosophy", order=3)
    finance = cat("财富智慧", "wealth", order=4)
    method = cat("阅读方法", "reading-method", order=5)

    # ---------- admin accounts (passwords configurable via env) ----------
    def admin(username, role, env_name, default):
        a = db.execute(select(AdminUser).where(AdminUser.username == username)).scalar_one_or_none()
        if a:
            return a
        a = AdminUser(username=username, role=role,
                      password_hash=hash_password(os.environ.get(env_name, default)))
        db.add(a)
        db.flush()
        return a

    admin("editor", "editor", "ADMIN_EDITOR_PASSWORD", "Editor1234")
    admin("publisher", "publisher", "ADMIN_PUBLISHER_PASSWORD", "Publisher1234")
    admin("superadmin", "super_admin", "ADMIN_SUPERADMIN_PASSWORD", "SuperAdmin1234")

    # ---------- books ----------
    def book(book_id, title, author, primary, cats, desc, long_desc, rating, readers,
             color, accent, mark, pick=False, new=False):
        b = db.get(Book, book_id)
        if b:
            return b
        b = Book(id=book_id, title=title, author=author,
                 primary_category_id=primary.id,
                 category_ids=[str(c.id) for c in cats],
                 description=desc, long_description=long_desc,
                 rating=rating, readers=readers, color=color, accent=accent, mark=mark,
                 is_editors_pick=pick, is_new=new, status="draft")
        db.add(b)
        db.flush()
        return b

    def add_chapter(b, title, order, unit, minutes, blocks):
        ch = Chapter(book_id=b.id, title=title, order=order, unit=unit,
                     estimated_minutes=minutes)
        db.add(ch)
        db.flush()
        rev = ChapterRevision(chapter_id=ch.id, version=1, blocks=blocks)
        db.add(rev)
        db.flush()
        ch.draft_revision_id = rev.id
        return ch

    def add_lesson(b, title, order, script, outline, audio_name):
        l = Lesson(book_id=b.id, title=title, order=order)
        db.add(l)
        db.flush()
        dur = _audio_meta(audio_name)
        lv = LessonVersion(lesson_id=l.id, version=1, audio_file=audio_name,
                           duration_seconds=dur, audio_status="ready",
                           script=script, outline=outline)
        db.add(lv)
        db.flush()
        l.draft_version_id = lv.id
        return l

    def _audio_meta(name):
        with wave.open(os.path.join(MEDIA_DIR, name), 'rb') as audio:
            return audio.getnframes() / audio.getframerate()

    def publish(b, admin_user=None):
        chapters = db.execute(select(Chapter).where(Chapter.book_id == b.id)).scalars().all()
        lessons = db.execute(select(Lesson).where(Lesson.book_id == b.id)).scalars().all()
        quizzes = db.execute(select(Quiz).where(Quiz.book_id == b.id)).scalars().all()
        rev = BookRevision(book_id=b.id, kind="published", snapshot={
            "title": b.title, "author": b.author, "map": b.map_json,
            "outline": b.outline_json,
            "chapters": [{"id": str(c.id), "revision_id": str(c.draft_revision_id)} for c in chapters],
            "lessons": [{"id": str(l.id), "version_id": str(l.draft_version_id)} for l in lessons],
            "quizzes": [{"id": str(q.id), "version_id": str(q.published_version_id)} for q in quizzes],
        })
        db.add(rev)
        db.flush()
        for c in chapters:
            c.published_revision_id = c.draft_revision_id
        for l in lessons:
            l.published_version_id = l.draft_version_id
            l.status = "published"
        for q in quizzes:
            q.status = "published"
        b.published_revision_id = rev.id
        b.status = "published"
        b.published_at = datetime.now(timezone.utc)
        db.flush()

    if db.get(Book, "awakening") is None:
        # ----- sample audio (real playable files) -----
        aud1 = _ensure_audio("awakening-lesson-1.wav", 440, 24)
        aud2 = _ensure_audio("awakening-lesson-2.wav", 523, 26)
        aud3 = _ensure_audio("awakening-lesson-3.wav", 392, 28)

        # ----- awakening: full demo content (original text) -----
        aw = book("awakening", "认知觉醒", "周岭", growth, [growth, thinking_cat],
                  "看清思维运行的底层规律，开启自我改变的原动力。",
                  "这是一份为演示系统原创编写的导读内容，围绕注意力、习惯与学习方法三个主题展开，"
                  "帮助读者理解自身认知模式的形成过程，并给出可操作的练习建议。",
                  "8.8", "12,640", "#173f35", "#d6e5a8", "觉", pick=True)
        ch1 = add_chapter(aw, "第一章：认识你的注意力", 1, "单元一 觉醒起点", 8, para(None, [
            "注意力是我们最宝贵的资源，却常常在不知不觉中被切割成碎片。本章先带你观察自己的注意力去了哪里。",
            "试着做一个简单实验：记录一小时之内你主动拿起手机想要查看的次数。多数人会惊讶于这个数字。",
            "碎片化的刺激让大脑习惯了即时反馈，深度思考因此变得费力。认识到这一点，是改变的第一步。",
        ], "ch1"))
        ch2 = add_chapter(aw, "第二章：习惯如何塑造你", 2, "单元一 觉醒起点", 9, para(None, [
            "习惯不是意志力的产物，而是环境设计的结果。当线索足够稳定，行为就会自动发生。",
            "把想养成的行为和固定的场景绑定在一起，例如「早餐后读两页书」，成功率会显著提高。",
            "不要试图一次改变太多习惯。每次只调整一个变量，让改变可以累积而不是相互抵消。",
        ], "ch2"))
        ch3 = add_chapter(aw, "第三章：深度学习的三个台阶", 3, "单元二 方法进阶", 10, para(None, [
            "第一台阶是理解：用自己的话复述刚学到的概念，讲不清楚的地方就是没理解的地方。",
            "第二台阶是关联：把新概念与已有经验连接起来，关联越多，记忆越牢固。",
            "第三台阶是输出：写作、讲解或实践，都是把知识从短期记忆搬进长期记忆的过程。",
        ], "ch3"))
        ch4 = add_chapter(aw, "第四章：情绪与决策", 4, "单元二 方法进阶", 7, para(None, [
            "情绪不是决策的敌人，而是决策的输入信号。学会命名情绪，就能在反应之前留出选择的余地。",
            "当你感到烦躁时，先问自己：这个烦躁来自事件本身，还是来自我对事件的解释？",
        ], "ch4"))
        ch5 = add_chapter(aw, "第五章：长期主义的练习", 5, "单元三 持续行动", 8, para(None, [
            "长期主义不是忍耐，而是把目标拆小、把反馈提前。看得见的进步才能支撑看不见的结果。",
            "为长期目标设计周级别的里程碑，每周复盘一次，调整远比坚持更重要。",
        ], "ch5"))
        ch6 = add_chapter(aw, "第六章：觉醒之后的日常", 6, "单元三 持续行动", 6, para(None, [
            "觉醒不是一个瞬间，而是一种日常状态：知道自己在想什么、在做什么、为什么而做。",
            "把这本书的方法当成工具箱，而不是任务清单。用得上的时候拿出来，用不上的时候放回去。",
        ], "ch6"))

        l1 = add_lesson(aw, "精读课一：注意力观察练习", 1,
                        "这节课带你完成一次注意力审计：先记录一周内的分心时刻，再按场景分类，"
                        "最后为高频场景设计一个替代动作。练习的核心是观察而不评判，让数据自己说话。",
                        [{"title": "为什么要做注意力审计"}, {"title": "记录与分类方法"},
                         {"title": "设计替代动作"}], "awakening-lesson-1.wav")
        l2 = add_lesson(aw, "精读课二：习惯回路拆解", 2,
                        "我们把「线索—行为—奖励」三段回路拆开讲，并用两个生活中的例子演示如何改写线索，"
                        "让好行为自动触发、坏行为失去入口。",
                        [{"title": "习惯回路模型"}, {"title": "改写线索的两个例子"}], "awakening-lesson-2.wav")
        l3 = add_lesson(aw, "精读课三：输出式学习法", 3,
                        "从复述、关联到输出，这节课示范如何把一段刚读完的内容转化为一次五分钟的口头讲解，"
                        "并给出三个评分维度：完整度、清晰度、连接度。",
                        [{"title": "三个台阶回顾"}, {"title": "五分钟讲解示范"}, {"title": "自评维度"}],
                        "awakening-lesson-3.wav")

        quiz = Quiz(book_id=aw.id, title="第一关：觉醒测试")
        db.add(quiz)
        db.flush()
        qv = QuizVersion(quiz_id=quiz.id, version=1, questions=[
            {"id": "q1", "text": "根据本章内容，习惯的形成更依赖于什么？",
             "options": ["强大的意志力", "稳定的环境线索", "昂贵的外部监督", "随机的心情"],
             "answer": 1, "explanation": "习惯是环境设计的结果，稳定线索让行为自动发生。"},
            {"id": "q2", "text": "「深度学习三台阶」的正确顺序是？",
             "options": ["输出—理解—关联", "关联—输出—理解", "理解—关联—输出", "理解—输出—关联"],
             "answer": 2, "explanation": "先理解、再关联、最后输出。"},
            {"id": "q3", "text": "注意力审计的第一步是什么？",
             "options": ["立刻戒掉手机", "记录并观察分心时刻", "给自己打分", "制定惩罚规则"],
             "answer": 1, "explanation": "先观察而不评判，让数据自己说话。"},
        ])
        db.add(qv)
        db.flush()
        quiz.published_version_id = qv.id
        aw.map_json = {"units": [
            {"id": "u1", "title": "单元一 觉醒起点", "nodes": [
                {"id": "n1", "title": "认识注意力", "type": "chapter", "ref": str(ch1.id)},
                {"id": "n2", "title": "习惯如何塑造你", "type": "chapter", "ref": str(ch2.id)},
                {"id": "n3", "title": "精读：注意力观察", "type": "lesson", "ref": str(l1.id)},
            ]},
            {"id": "u2", "title": "单元二 方法进阶", "nodes": [
                {"id": "n4", "title": "深度学习三台阶", "type": "chapter", "ref": str(ch3.id)},
                {"id": "n5", "title": "精读：习惯回路", "type": "lesson", "ref": str(l2.id)},
                {"id": "n6", "title": "第一关：觉醒测试", "type": "quiz", "ref": str(quiz.id)},
            ]},
            {"id": "u3", "title": "单元三 持续行动", "nodes": [
                {"id": "n7", "title": "长期主义的练习", "type": "chapter", "ref": str(ch5.id)},
                {"id": "n8", "title": "觉醒之后的日常", "type": "chapter", "ref": str(ch6.id)},
                {"id": "n9", "title": "精读：输出式学习", "type": "lesson", "ref": str(l3.id)},
            ]},
        ]}
        aw.outline_json = {"outline": [
            {"title": "第一部分 认识自我", "children": [
                {"title": "注意力与习惯", "children": [
                    {"title": "第一章 认识你的注意力", "chapter_id": str(ch1.id)},
                    {"title": "第二章 习惯如何塑造你", "chapter_id": str(ch2.id)},
                ]},
                {"title": "情绪与决策", "chapter_id": str(ch4.id)},
            ]},
            {"title": "第二部分 方法与实践", "children": [
                {"title": "深度学习三台阶", "chapter_id": str(ch3.id)},
                {"title": "持续行动", "children": [
                    {"title": "第五章 长期主义的练习", "chapter_id": str(ch5.id)},
                    {"title": "第六章 觉醒之后的日常", "chapter_id": str(ch6.id)},
                ]},
            ]},
        ]}
        publish(aw)

    # ----- the other five books: basic info + original demo content -----
    others = [
        ("how-to-read", "如何阅读一本书", "莫提默·艾德勒 / 查尔斯·范多伦", method, [method],
         "系统讲解阅读的四个层次与主动阅读的方法。",
         "本演示内容为原创导读：介绍基础阅读、检视阅读、分析阅读与主题阅读四个层次的核心差异，"
         "并给出一份「带着问题读书」的实操清单。", "9.0", "8,320", "#3b2f2f", "#e8d5a3", "阅", True, False,
         [("第一章：阅读的四个层次", "基础阅读解决识字与理解字面意思，检视阅读帮助你在短时间内抓住书的骨架。"
           "分析阅读要求你拆解作者的论证，而主题阅读则把多本书放在同一个问题下对照。", "h2r-ch1")]),
        ("courage", "被讨厌的勇气", "岸见一郎 / 古贺史健", philosophy, [philosophy],
         "以对话体介绍阿德勒心理学的自我解放之路。",
         "本演示内容为原创导读：通过青年与哲人的对话形式，讨论「目的论」与「课题分离」两个关键概念，"
         "帮助读者理解人际关系中的自由从何而来。", "8.6", "15,200", "#2c3e50", "#c8b8a0", "勇", True, False,
         [("第一章：课题分离", "分清「这是谁的课题」是人际烦恼的减法：不为别人的期待而活，也不干涉别人的选择。"
           "这并不意味着冷漠，而是把精力放在自己能改变的事情上。", "cou-ch1")]),
        ("sapiens", "人类简史", "尤瓦尔·赫拉利", history, [history],
         "从认知革命到科技革命，俯瞰智人的演化之路。",
         "本演示内容为原创导读：梳理认知革命、农业革命与科学革命三个关键转折点，"
         "讨论「想象的共同体」如何塑造大规模协作。", "9.1", "21,000", "#4a2c2a", "#d9b08c", "史", False, False,
         [("第一章：认知革命", "大约七万年前，智人开始能够谈论不存在的事物——神话、图腾与规则。"
           "正是这种虚构能力，让陌生人得以大规模合作，最终站上食物链顶端。", "sap-ch1")]),
        ("thinking", "思考，快与慢", "丹尼尔·卡尼曼", thinking_cat, [thinking_cat, growth],
         "双系统思维框架，看清判断与决策中的偏见。",
         "本演示内容为原创导读：介绍系统一（快速直觉）与系统二（慢速推理）的分工，"
         "以及锚定效应、可得性偏差在日常决策中的表现。", "8.7", "9,860", "#1f3a5f", "#a8c5e8", "思", False, True,
         [("第一章：两个系统", "系统一快速、省力、常错；系统二缓慢、费力、较可靠。"
           "了解两者的分工，才能在重要决策时主动调用系统二，避免被直觉牵着走。", "thi-ch1")]),
        ("naval", "纳瓦尔宝典", "埃里克·乔根森", finance, [finance, growth],
         "关于财富、判断与幸福的纳瓦尔智慧语录集。",
         "本演示内容为原创导读：整理「用判断力赚钱」「把自己产品化」「幸福是技能」三条主线，"
         "并给出将杠杆（代码与媒体）应用于个人成长的练习。", "8.9", "7,450", "#26333b", "#9fd8c9", "纳", True, True,
         [("第一章：把自己产品化", "找到自己擅长且社会需要的交叉点，然后用可复制的方式放大它。"
           "代码与媒体是普通人触手可及的杠杆：一次投入，多次回报。", "nav-ch1")]),
    ]
    for (bid, title, author, primary, cats, desc, long_desc, rating, readers,
         color, accent, mark, pick, new, chapters_spec) in others:
        if db.get(Book, bid):
            continue
        b = book(bid, title, author, primary, cats, desc, long_desc, rating, readers,
                 color, accent, mark, pick, new)
        for order, (ch_title, ch_text, prefix) in enumerate(chapters_spec, start=1):
            add_chapter(b, ch_title, order, "基础单元", 8,
                        para(None, [ch_text, "（本章节为原创演示正文，用于展示阅读与同步功能。）"], prefix))
        b.map_json = {"units": []}
        b.outline_json = {"outline": [{"title": ch_title, "children": []}
                                      for ch_title, _, _ in chapters_spec]}
        publish(b)

    # ----- V2.4 样书：与现有前端使用同一稳定 ID、正文、观点和锚点 -----
    if db.get(Book, "sunk-cost") is None:
        pc = book("sunk-cost", "花了钱的课，一定要学完吗？", "我爱阅读内容组",
                  growth, [growth, thinking_cat],
                  "花 600 元买了一门课，听到第三节就觉得不合适。下个周六，你还要继续听吗？",
                  "用五个问题，分清哪些钱已经收不回，哪些选择还在你手里。通过一次关于课程、"
                  "时间和替代方案的小练习，看清继续的代价，也为下一个周六找到可以执行的选择。",
                  "0", "验收样书", "#6d4931", "#e6c98f", "课", new=True)
        pc_ch1 = add_chapter(pc, "第一章 收据上的数字", 1, "看见已经发生的成本", 1, [
            {"id": "S01", "type": "paragraph",
             "text": "林乔把那张六百元的收据压在桌角。课程已经听了三节，她却越来越确定，"
                     "里面的布光方法并不适合自己想拍的家庭照片。下个周六还要不要继续，她一直没有答案。"},
            {"id": "S02", "type": "paragraph",
             "text": "收据记录的是已经发生的选择，而周六还没有被用掉。把这两件事分开，才有机会看清："
                     "接下来的两小时，究竟应该交给什么。"},
        ])
        pc_ch2 = add_chapter(pc, "第二章 她拿出一张纸", 2, "比较仍然拥有的选择", 1, [
            {"id": "S03", "type": "paragraph",
             "text": "林乔买的是早鸟班。她拿出一张纸，在左边写“再听两小时布光课”，"
                     "右边写“今天就去客厅试拍”。她挪开茶几，拉开窗帘，让女儿沿窗边跑了两趟。"
                     "第一张脸是黑的，第二张表情清楚了，手还在画面里拖出一条影子。"
                     "她终于知道自己想找的下一课叫什么了。"},
            {"id": "S04", "type": "paragraph",
             "text": "继续听课和出门试拍都不是必须坚持的义务，而是此刻可以比较的方案。"
                     "真正重要的，不是哪一个更像“有始有终”，而是哪一个更能帮助她解决眼前的问题。"},
        ])
        pc_ch3 = add_chapter(pc, "第三章 下一个周六", 3, "把判断变成行动", 1, [
            {"id": "S05", "type": "paragraph",
             "text": "她在纸上写下新的安排：先用二十分钟试拍，再列出三个最不清楚的问题。"
                     "如果课程能回答，就找出对应片段；如果不能，就把时间留给另一份更合适的练习。"},
            {"id": "S06", "type": "paragraph",
             "text": "放下一段不合适的内容，并不等于否认过去的自己。有时，"
                     "它只是承认今天的目标已经变得更清楚。"},
        ])

        def source(chapter, block_id, start, end, quote):
            return [{"chapter_version_id": str(chapter.draft_revision_id), "block_id": block_id,
                     "start": start, "end": end, "quote": quote, "order": 1}]

        pc_insights = [
            ("花了钱的课，一定要学完吗？", "已经支付的费用，不应该独自决定你的下一步。",
             "付款发生在过去，而接下来的时间仍然可以由你安排。判断要不要继续时，需要比较的是今后的收益与代价，而不是只盯着收据上的数字。",
             "同样花六百元买课，一个人想系统转行，一个人只想改善家庭照片。即使课程完全相同，他们继续学习的理由也可以不同。\n\n适用边界：如果课程有明确的阶段要求，或你正需要完整训练，坚持仍然可能是更好的选择。",
             source(pc_ch1, "S01", 5, 8, "六百元")),
            ("觉得不合适，是自己的问题吗？", "先分清“暂时有困难”和“内容与目标不匹配”。",
             "学习遇到阻力并不罕见，但阻力不一定意味着必须原路坚持。写下你想解决的问题，再核对课程能够提供什么，比笼统地责备自己更有帮助。",
             "想拍清楚好动的孩子，却一直听影棚布光，可能缺少的是移动场景下的对焦与用光练习，而不是更多自律。\n\n适用边界：如果还没有尝试课程建议的练习，可以先做一次小实验，再判断它是否适合自己。",
             source(pc_ch1, "S02", 0, 10, "收据记录的是已经发生")),
            ("腾出来的两小时能做什么？", "把最好的可行替代方案写出来，才容易看清继续的代价。",
             "同样一个周六，听课可以学到布光，试拍可以暴露具体问题。哪一个更有用，取决于你最想解决的事。休息也可以是一个正当选择。",
             "林乔把“再听两小时布光课”和“今天就去客厅试拍”写在同一张纸上。比较之后，她发现自己更需要一次真实拍摄，而不是马上增加新知识。\n\n适用边界：替代方案要具体、可执行。“做点更有用的事”不是方案，“在客厅试拍二十分钟”才是。",
             source(pc_ch2, "S03", 9, 15, "她拿出一张纸")),
            ("已经学的三节有没有用？", "学过的内容可以保留价值，即使你不继续学完整门课。",
             "结束学习不等于把过去的收获清零。可以记下已经理解的一点、仍没解决的一个问题，让前面的时间转化为下一次选择的依据。",
             "林乔已经知道柔和光线的重要性。即使不再继续，她也可以带着这个认识去观察家里的窗户和拍摄时间。\n\n适用边界：如果后续内容会改变前面的理解，可以先查看目录或试读相关章节，避免只凭局部下结论。",
             source(pc_ch2, "S04", 0, 12, "继续听课和出门试拍都不是")),
            ("下个周六，怎样重新选择？", "用一次低成本的小实验，代替无休止的犹豫。",
             "给下一步设定一个足够小、能够观察结果的动作。实验之后，你可以继续、换路或暂停，而不必一次决定整门课的归属。",
             "先试拍二十分钟，列出三个最不清楚的问题，再决定课程里是否有值得回看的片段。\n\n适用边界：涉及资格要求、长期承诺或重要目标时，小实验只能提供部分信息，还需要结合完整条件判断。",
             source(pc_ch3, "S05", 0, 10, "她在纸上写下新的安排")),
        ]
        for order, (question, judgment, content, case_text, sources) in enumerate(pc_insights, start=1):
            db.add(Insight(book_id=pc.id, order=order, question=question, judgment=judgment,
                           content=content, case_text=case_text, status="published", sources=sources))

        pc_quiz = Quiz(book_id=pc.id, title="情境自测：两小时的选择")
        db.add(pc_quiz)
        db.flush()
        pc_qv = QuizVersion(quiz_id=pc_quiz.id, version=1, questions=[
            {"id": "sq1", "text": "花六百元买的课听三节后发现不合适，下一步更应该先做什么？",
             "options": ["因为付过钱，必须听完整门课", "比较继续听课与其他可行选择的收益和代价", "立刻否定已经学过的内容"],
             "answer": 1, "explanation": "已经支付的费用属于过去，下一步应比较仍然拥有的时间和可选方案。"},
            {"id": "sq2", "text": "想看清继续听课的机会成本，哪种做法最有帮助？",
             "options": ["写出一个具体、可执行的替代方案", "反复提醒自己不能浪费钱", "不做比较，直接再听两小时"],
             "answer": 0, "explanation": "具体的替代方案能让继续选择所放弃的价值变得可见。"},
            {"id": "sq3", "text": "不确定课程是否适合当前目标时，哪种安排更稳妥？",
             "options": ["做一次低成本的小实验，再根据结果判断", "承诺自己以后每天学完整门课", "因为可能不合适，不再保留任何学习笔记"],
             "answer": 0, "explanation": "小实验能够带来新信息，同时保留继续、换路或暂停的选择。"},
        ])
        db.add(pc_qv)
        db.flush()
        pc_quiz.published_version_id = pc_qv.id
        pc.map_json = {"units": [{"id": "u1", "title": "样稿", "nodes": [
            {"id": "n1", "title": "收据上的数字", "type": "chapter", "ref": str(pc_ch1.id)},
            {"id": "n2", "title": "她拿出一张纸", "type": "chapter", "ref": str(pc_ch2.id)},
            {"id": "n3", "title": "下一个周六", "type": "chapter", "ref": str(pc_ch3.id)},
            {"id": "n4", "title": "情境自测：两小时的选择", "type": "quiz", "ref": str(pc_quiz.id)},
        ]}]}
        pc.outline_json = {"outline": [
            {"title": "第一章 收据上的数字", "chapter_id": str(pc_ch1.id), "children": []},
            {"title": "第二章 她拿出一张纸", "chapter_id": str(pc_ch2.id), "children": []},
            {"title": "第三章 下一个周六", "chapter_id": str(pc_ch3.id), "children": []},
        ]}
        publish(pc)  # 无课时：样稿尚未配置录音，听精读入口不下发

    db.commit()


def main():
    db = SessionLocal()
    try:
        seed(db)
        print("seed complete")
    finally:
        db.close()


if __name__ == "__main__":
    main()
