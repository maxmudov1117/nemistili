from __future__ import annotations

import time

from app.protocol import CEFRLevel, ExamMode, ExaminerPhase
from app.state_machine import BargeInController, ExaminerStateMachine


def test_exam_simulation_full_deterministic_transitions() -> None:
    sm = ExaminerStateMachine(
        task_type_id="goethe_b1_sprechen_teil1",
        mode=ExamMode.EXAM_SIMULATION,
        level=CEFRLevel.B1,
    )
    assert sm.phase == ExaminerPhase.INTRO

    # intro -> prep
    prev, curr, changed, hint = sm.on_user_turn("Guten Tag, ich bin bereit.", request_hint=True)
    assert (prev, curr, changed) == (ExaminerPhase.INTRO, ExaminerPhase.PREP, True)
    assert hint is None  # Exam simulation never gives mid-session hints

    # prep -> answer
    prev, curr, changed, _ = sm.on_user_turn("Ich bin fertig und kann anfangen.")
    assert (prev, curr, changed) == (ExaminerPhase.PREP, ExaminerPhase.ANSWER, True)

    # answer -> qa
    prev, curr, changed, _ = sm.on_user_turn("Ich schlage vor, dass wir die Party am Samstag machen.")
    assert (prev, curr, changed) == (ExaminerPhase.ANSWER, ExaminerPhase.QA, True)

    # qa turn 1 (max_qa_turns=2 for teil1 -> stays in QA)
    prev, curr, changed, _ = sm.on_user_turn("Wir könnten Getränke und Kuchen kaufen.")
    assert (prev, curr, changed) == (ExaminerPhase.QA, ExaminerPhase.QA, False)

    # qa turn 2 -> wrap_up
    prev, curr, changed, _ = sm.on_user_turn("Ja, ich bringe Musik mit.")
    assert (prev, curr, changed) == (ExaminerPhase.QA, ExaminerPhase.WRAP_UP, True)

    # wrap_up -> completed
    prev, curr, changed, _ = sm.on_user_turn("Vielen Dank, auf Wiedersehen.")
    assert (prev, curr, changed) == (ExaminerPhase.WRAP_UP, ExaminerPhase.COMPLETED, True)


def test_exam_simulation_strict_timer_forces_phase_advance() -> None:
    now = time.time()
    sm = ExaminerStateMachine(
        task_type_id="goethe_b2_sprechen_teil1",
        mode=ExamMode.EXAM_SIMULATION,
        level=CEFRLevel.B2,
        phase=ExaminerPhase.PREP,
        phase_started_at=now - 500,  # Well past 120s prep limit
    )
    assert sm.is_phase_expired(now=now) is True
    assert sm.can_retry() is False

    prev, curr, changed, hint = sm.on_user_turn("Ich überlege noch...", retry_phase=True, now=now)
    assert (prev, curr, changed, hint) == (ExaminerPhase.PREP, ExaminerPhase.ANSWER, True, None)


def test_practice_mode_supports_hints_and_retries() -> None:
    now = time.time()
    sm = ExaminerStateMachine(
        task_type_id="goethe_b1_sprechen_teil2",
        mode=ExamMode.PRACTICE,
        level=CEFRLevel.B1,
        phase=ExaminerPhase.ANSWER,
        phase_started_at=now - 40,
    )
    assert sm.can_retry() is True

    # Retry keeps learner in ANSWER phase, resets timer, and returns hint
    prev, curr, changed, hint = sm.on_user_turn(
        "Moment, ich möchte es nochmal versuchen.",
        request_hint=True,
        retry_phase=True,
        now=now,
    )
    assert prev == ExaminerPhase.ANSWER
    assert curr == ExaminerPhase.ANSWER
    assert changed is False
    assert hint is not None and len(hint) > 5
    assert sm.retries_used == 1
    assert sm.hints_used == 1

    # Serialization roundtrip preserves practice state
    restored = ExaminerStateMachine.from_dict(sm.to_dict())
    assert restored.phase == ExaminerPhase.ANSWER
    assert restored.retries_used == 1
    assert restored.hints_used == 1


def test_barge_in_controller_prevents_accidental_interruption() -> None:
    ctrl = BargeInController(min_speech_ms=450, cooldown_ms=1200)
    ctrl.on_agent_speech_start()

    # Disallowed during INTRO in exam_simulation
    assert ctrl.is_barge_in_allowed(ExaminerPhase.INTRO, ExamMode.EXAM_SIMULATION) is False
    assert (
        ctrl.evaluate_user_speech(
            is_speech=True,
            frame_duration_ms=600,
            phase=ExaminerPhase.INTRO,
            mode=ExamMode.EXAM_SIMULATION,
            now=10.0,
        )
        is False
    )

    # Brief cough/filler (< 450ms) during ANSWER should NOT trigger barge-in
    assert (
        ctrl.evaluate_user_speech(
            is_speech=True,
            frame_duration_ms=200,
            phase=ExaminerPhase.ANSWER,
            mode=ExamMode.EXAM_SIMULATION,
            now=10.2,
        )
        is False
    )
    # Sustained learner speech >= 450ms DOES trigger barge-in
    assert (
        ctrl.evaluate_user_speech(
            is_speech=True,
            frame_duration_ms=300,
            phase=ExaminerPhase.ANSWER,
            mode=ExamMode.EXAM_SIMULATION,
            now=10.5,
        )
        is True
    )
