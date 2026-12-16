"""Quiz attempts: fixed-version snapshots without answers, drafts, server-side scoring, rewards."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..deps import current_user, get_db
from ..errors import conflict, not_found
from ..models import (
    Book, Quiz, QuizAttempt, QuizVersion, User, UserExp, UserQuizPass,
)
from ..schemas import AttemptAnswersIn, AttemptSubmitIn

router = APIRouter()

PASS_SCORE = 80
FIRST_PASS_EXP = 10


def _public_questions(questions: list) -> list:
    """Never leak answers or explanations to clients."""
    return [{"id": q["id"], "text": q["text"], "options": q["options"]} for q in questions]


def _attempt_dict(db: Session, attempt: QuizAttempt, include_result: bool = True) -> dict:
    qv = db.get(QuizVersion, attempt.quiz_version_id)
    out = {
        "id": str(attempt.id),
        "quiz_id": str(attempt.quiz_id),
        "quiz_version_id": str(attempt.quiz_version_id),
        "questions": _public_questions(qv.questions if qv else []),
        "draft_answers": attempt.draft_answers,
        "settled": attempt.settled,
    }
    if include_result and attempt.settled:
        out["score"] = attempt.score
        out["passed"] = attempt.passed
        out["final_answers"] = attempt.final_answers
    return out


@router.post("/quizzes/{quiz_id}/attempts", status_code=201)
def create_attempt(quiz_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        qid = uuid.UUID(quiz_id)
    except (ValueError, TypeError):
        raise not_found("关卡不存在")
    quiz = db.get(Quiz, qid)
    if quiz is None or quiz.status != "published":
        raise not_found("关卡不存在或未发布")
    qv = db.get(QuizVersion, quiz.published_version_id)  # fixed question version
    attempt = QuizAttempt(quiz_id=quiz.id, user_id=user.id, quiz_version_id=qv.id)
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_dict(db, attempt)


def _own_attempt(db: Session, user: User, attempt_id: str) -> QuizAttempt:
    try:
        aid = uuid.UUID(attempt_id)
    except (ValueError, TypeError):
        raise not_found("答题记录不存在")
    a = db.get(QuizAttempt, aid)
    if a is None or a.user_id != user.id:
        raise not_found("答题记录不存在")
    return a


@router.get("/me/attempts/{attempt_id}")
def get_attempt(attempt_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    a = _own_attempt(db, user, attempt_id)
    return _attempt_dict(db, a)


@router.put("/me/attempts/{attempt_id}/answers")
def save_answers(attempt_id: str, body: AttemptAnswersIn,
                 db: Session = Depends(get_db), user: User = Depends(current_user)):
    a = _own_attempt(db, user, attempt_id)
    if a.settled:
        raise conflict("ALREADY_SETTLED", "该答题已结算，不能修改草稿")
    a.draft_answers = body.answers
    db.commit()
    return _attempt_dict(db, a)


def _judge(questions: list, answers: dict) -> tuple[int, bool]:
    """展示分四舍五入；通过与否按未取整的正确率判定（整数比较，避免浮点误差）。"""
    if not questions:
        return 0, False
    correct = sum(1 for q in questions if answers.get(q["id"]) == q["answer"])
    score = round(100 * correct / len(questions))
    passed = correct * 100 >= len(questions) * PASS_SCORE
    return score, passed


def _settle(db: Session, a: QuizAttempt, answers: dict, idem_key: str) -> dict:
    qv = db.get(QuizVersion, a.quiz_version_id)
    score, passed = _judge(qv.questions if qv else [], answers)
    a.settled = True
    a.score = score
    a.passed = passed
    a.final_answers = answers
    a.settled_at = datetime.now(timezone.utc)
    a.idempotency_key = idem_key
    reward = 0
    if passed:
        # first pass per quiz grants exp exactly once (unique constraint enforces it)
        try:
            with db.begin_nested():
                db.add(UserQuizPass(user_id=a.user_id, quiz_id=a.quiz_id))
            reward = FIRST_PASS_EXP
            exp_row = db.get(UserExp, a.user_id)
            if exp_row is None:
                exp_row = UserExp(user_id=a.user_id, exp=0)
                db.add(exp_row)
                db.flush()
            exp_row.exp += FIRST_PASS_EXP
        except IntegrityError:
            pass  # already rewarded for this quiz
    return {"score": score, "passed": passed, "reward_exp": reward}


@router.post("/me/attempts/{attempt_id}/submit")
def submit_attempt(attempt_id: str, body: AttemptSubmitIn,
                   db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        aid = uuid.UUID(attempt_id)
    except (ValueError, TypeError):
        raise not_found("答题记录不存在")
    # lock first, validate ownership from the locked row: pre-loading the entity into
    # the identity map would mask the FOR UPDATE re-read after lock-wait
    locked = db.execute(
        select(QuizAttempt).where(QuizAttempt.id == aid).with_for_update()
    ).scalar_one_or_none()
    if locked is None or locked.user_id != user.id:
        raise not_found("答题记录不存在")
    if locked.settled:
        # repeated submission returns the same result, no second settlement
        result = {"score": locked.score, "passed": locked.passed, "reward_exp": 0,
                  "idempotent_replay": True}
        return {"attempt_id": str(locked.id), **result}
    result = _settle(db, locked, body.answers, body.idempotency_key)
    db.commit()
    return {"attempt_id": str(locked.id), **result, "idempotent_replay": False}


@router.get("/me/achievements")
def achievements(db: Session = Depends(get_db), user: User = Depends(current_user)):
    passes = db.execute(select(UserQuizPass).where(UserQuizPass.user_id == user.id)).scalars().all()
    exp_row = db.get(UserExp, user.id)
    badges = []
    if passes:
        badges.append({"id": "first_pass", "name": "初闯关", "description": "首次通过任意关卡"})
    if len(passes) >= 3:
        badges.append({"id": "quiz_master", "name": "闯关达人", "description": "通过 3 个关卡"})
    return {
        "exp": exp_row.exp if exp_row else 0,
        "passed_quiz_ids": [str(p.quiz_id) for p in passes],
        "badges": badges,
    }
