from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any

from app.protocol import CEFRLevel, ExamMode, ExaminerPhase


PHASE_SEQUENCE: tuple[ExaminerPhase, ...] = (
    ExaminerPhase.INTRO,
    ExaminerPhase.PREP,
    ExaminerPhase.ANSWER,
    ExaminerPhase.QA,
    ExaminerPhase.WRAP_UP,
    ExaminerPhase.COMPLETED,
)


@dataclass(frozen=True)
class TaskTypeSpec:
    task_type_id: str
    title: str
    level: CEFRLevel
    topic_prompt: str
    phase_durations_exam: dict[ExaminerPhase, int]
    phase_durations_practice: dict[ExaminerPhase, int]
    max_qa_turns: int = 3
    vocab_hints: tuple[str, ...] = (
        "Meiner Meinung nach ...",
        "Einerseits ..., andererseits ...",
        "Ich würde vorschlagen, dass ...",
    )


TASK_TYPE_CATALOG: dict[str, TaskTypeSpec] = {
    "goethe_b1_sprechen_teil1": TaskTypeSpec(
        task_type_id="goethe_b1_sprechen_teil1",
        title="Goethe-Zertifikat B1 Sprechen Teil 1: Gemeinsam etwas planen",
        level=CEFRLevel.B1,
        topic_prompt="Planen Sie gemeinsam mit Ihrem Gesprächspartner eine Abschiedsparty für einen Deutschkurs.",
        phase_durations_exam={
            ExaminerPhase.INTRO: 30,
            ExaminerPhase.PREP: 60,
            ExaminerPhase.ANSWER: 180,
            ExaminerPhase.QA: 90,
            ExaminerPhase.WRAP_UP: 20,
            ExaminerPhase.COMPLETED: 0,
        },
        phase_durations_practice={
            ExaminerPhase.INTRO: 60,
            ExaminerPhase.PREP: 120,
            ExaminerPhase.ANSWER: 300,
            ExaminerPhase.QA: 180,
            ExaminerPhase.WRAP_UP: 45,
            ExaminerPhase.COMPLETED: 0,
        },
        max_qa_turns=2,
        vocab_hints=(
            "Wann hast du Zeit?",
            "Ich schlage vor, dass wir ...",
            "Was hältst du davon, wenn wir ...?",
        ),
    ),
    "goethe_b1_sprechen_teil2": TaskTypeSpec(
        task_type_id="goethe_b1_sprechen_teil2",
        title="Goethe-Zertifikat B1 Sprechen Teil 2: Ein Thema präsentieren",
        level=CEFRLevel.B1,
        topic_prompt="Präsentieren Sie das Thema 'Brauchen Jugendliche ein eigenes Smartphone?' (Erfahrungen, Vor- und Nachteile, Ihre Meinung).",
        phase_durations_exam={
            ExaminerPhase.INTRO: 30,
            ExaminerPhase.PREP: 90,
            ExaminerPhase.ANSWER: 180,
            ExaminerPhase.QA: 120,
            ExaminerPhase.WRAP_UP: 25,
            ExaminerPhase.COMPLETED: 0,
        },
        phase_durations_practice={
            ExaminerPhase.INTRO: 60,
            ExaminerPhase.PREP: 180,
            ExaminerPhase.ANSWER: 300,
            ExaminerPhase.QA: 180,
            ExaminerPhase.WRAP_UP: 45,
            ExaminerPhase.COMPLETED: 0,
        },
        max_qa_turns=3,
        vocab_hints=(
            "Zuerst möchte ich über meine persönlichen Erfahrungen sprechen.",
            "Ein wichtiger Vorteil ist, dass ...",
            "Zusammenfassend bin ich der Meinung, dass ...",
        ),
    ),
    "goethe_b2_sprechen_teil1": TaskTypeSpec(
        task_type_id="goethe_b2_sprechen_teil1",
        title="Goethe-Zertifikat B2 Sprechen Teil 1: Vortrag halten",
        level=CEFRLevel.B2,
        topic_prompt="Halten Sie einen kurzen Vortrag zum Thema 'Homeoffice: Chancen und Risiken für die Arbeitswelt' und nennen Sie Alternativen.",
        phase_durations_exam={
            ExaminerPhase.INTRO: 30,
            ExaminerPhase.PREP: 120,
            ExaminerPhase.ANSWER: 240,
            ExaminerPhase.QA: 120,
            ExaminerPhase.WRAP_UP: 30,
            ExaminerPhase.COMPLETED: 0,
        },
        phase_durations_practice={
            ExaminerPhase.INTRO: 60,
            ExaminerPhase.PREP: 180,
            ExaminerPhase.ANSWER: 360,
            ExaminerPhase.QA: 240,
            ExaminerPhase.WRAP_UP: 60,
            ExaminerPhase.COMPLETED: 0,
        },
        max_qa_turns=3,
        vocab_hints=(
            "Einerseits bietet Homeoffice mehr Flexibilität, andererseits ...",
            "Als Alternative wäre ein hybrides Arbeitsmodell denkbar.",
            "Abschließend lässt sich sagen, dass ...",
        ),
    ),
    "goethe_b2_sprechen_teil2": TaskTypeSpec(
        task_type_id="goethe_b2_sprechen_teil2",
        title="Goethe-Zertifikat B2 Sprechen Teil 2: Diskussion",
        level=CEFRLevel.B2,
        topic_prompt="Diskutieren Sie die Frage: 'Sollte der öffentliche Nahverkehr in Großstädten kostenlos sein?'",
        phase_durations_exam={
            ExaminerPhase.INTRO: 30,
            ExaminerPhase.PREP: 90,
            ExaminerPhase.ANSWER: 210,
            ExaminerPhase.QA: 150,
            ExaminerPhase.WRAP_UP: 30,
            ExaminerPhase.COMPLETED: 0,
        },
        phase_durations_practice={
            ExaminerPhase.INTRO: 60,
            ExaminerPhase.PREP: 150,
            ExaminerPhase.ANSWER: 300,
            ExaminerPhase.QA: 240,
            ExaminerPhase.WRAP_UP: 60,
            ExaminerPhase.COMPLETED: 0,
        },
        max_qa_turns=3,
        vocab_hints=(
            "Ich stimme dir teilweise zu, allerdings muss man bedenken, dass ...",
            "Aus finanzieller Sicht stellt sich die Frage, ...",
            "Könnten wir uns darauf einigen, dass ...?",
        ),
    ),
}


def get_task_type_spec(task_type_id: str, level: CEFRLevel) -> TaskTypeSpec:
    if task_type_id in TASK_TYPE_CATALOG:
        return TASK_TYPE_CATALOG[task_type_id]
    return TaskTypeSpec(
        task_type_id=task_type_id,
        title=f"Mündliche Prüfung {level.value} ({task_type_id})",
        level=level,
        topic_prompt=f"Sprechen Sie strukturiert zu Ihrer Prüfungsaufgabe auf Niveau {level.value}.",
        phase_durations_exam={
            ExaminerPhase.INTRO: 30,
            ExaminerPhase.PREP: 90,
            ExaminerPhase.ANSWER: 180,
            ExaminerPhase.QA: 120,
            ExaminerPhase.WRAP_UP: 25,
            ExaminerPhase.COMPLETED: 0,
        },
        phase_durations_practice={
            ExaminerPhase.INTRO: 60,
            ExaminerPhase.PREP: 150,
            ExaminerPhase.ANSWER: 300,
            ExaminerPhase.QA: 180,
            ExaminerPhase.WRAP_UP: 45,
            ExaminerPhase.COMPLETED: 0,
        },
        max_qa_turns=2,
    )


class BargeInController:
    """Prevents unnecessary interruptions while permitting deliberate learner barge-in."""

    def __init__(
        self,
        min_speech_ms: int = 450,
        cooldown_ms: int = 1200,
    ) -> None:
        self.min_speech_ms = min_speech_ms
        self.cooldown_ms = cooldown_ms
        self.agent_speaking: bool = False
        self._continuous_speech_ms: int = 0
        self._last_barge_in_ts: float = 0.0

    def is_barge_in_allowed(self, phase: ExaminerPhase, mode: ExamMode) -> bool:
        if phase in (ExaminerPhase.COMPLETED,):
            return False
        if mode == ExamMode.EXAM_SIMULATION and phase in (ExaminerPhase.INTRO, ExaminerPhase.WRAP_UP):
            return False
        return True

    def on_agent_speech_start(self) -> None:
        self.agent_speaking = True
        self._continuous_speech_ms = 0

    def on_agent_speech_end(self) -> None:
        self.agent_speaking = False
        self._continuous_speech_ms = 0

    def evaluate_user_speech(
        self,
        *,
        is_speech: bool,
        frame_duration_ms: int,
        phase: ExaminerPhase,
        mode: ExamMode,
        now: float | None = None,
    ) -> bool:
        """Return True only when user speech should interrupt the agent."""
        if not self.agent_speaking:
            return False
        if not self.is_barge_in_allowed(phase, mode):
            return False
        if not is_speech:
            self._continuous_speech_ms = 0
            return False

        self._continuous_speech_ms += max(0, frame_duration_ms)
        current_ts = now if now is not None else time.monotonic()
        if (current_ts - self._last_barge_in_ts) * 1000.0 < self.cooldown_ms:
            return False

        if self._continuous_speech_ms >= self.min_speech_ms:
            self._last_barge_in_ts = current_ts
            self.agent_speaking = False
            self._continuous_speech_ms = 0
            return True
        return False


class ExaminerStateMachine:
    """Deterministic per-TaskType German examiner state machine.

    Enforces: intro -> prep -> answer -> qa -> wrap_up -> completed.
    """

    def __init__(
        self,
        *,
        task_type_id: str,
        mode: ExamMode,
        level: CEFRLevel,
        phase: ExaminerPhase = ExaminerPhase.INTRO,
        phase_started_at: float | None = None,
        qa_turns_completed: int = 0,
        answer_turns_completed: int = 0,
        retries_used: int = 0,
        hints_used: int = 0,
        barge_in_min_speech_ms: int = 450,
        barge_in_cooldown_ms: int = 1200,
    ) -> None:
        self.spec = get_task_type_spec(task_type_id, level)
        self.task_type_id = self.spec.task_type_id
        self.mode = mode
        self.level = level
        self.phase = phase
        self.phase_started_at = phase_started_at if phase_started_at is not None else time.time()
        self.qa_turns_completed = qa_turns_completed
        self.answer_turns_completed = answer_turns_completed
        self.retries_used = retries_used
        self.hints_used = hints_used
        self.barge_in = BargeInController(
            min_speech_ms=barge_in_min_speech_ms,
            cooldown_ms=barge_in_cooldown_ms,
        )

    @property
    def phase_duration_seconds(self) -> int:
        durations = (
            self.spec.phase_durations_exam
            if self.mode == ExamMode.EXAM_SIMULATION
            else self.spec.phase_durations_practice
        )
        return durations.get(self.phase, 0)

    def remaining_seconds(self, now: float | None = None) -> int:
        if self.phase == ExaminerPhase.COMPLETED:
            return 0
        current = now if now is not None else time.time()
        elapsed = max(0.0, current - self.phase_started_at)
        return max(0, int(round(self.phase_duration_seconds - elapsed)))

    def is_phase_expired(self, now: float | None = None) -> bool:
        if self.phase == ExaminerPhase.COMPLETED:
            return False
        return self.remaining_seconds(now) <= 0

    def can_retry(self) -> bool:
        return self.mode == ExamMode.PRACTICE and self.phase in (
            ExaminerPhase.PREP,
            ExaminerPhase.ANSWER,
            ExaminerPhase.QA,
        )

    def retry_current_phase(self, now: float | None = None) -> bool:
        """Reset timer for current phase in practice mode only."""
        if not self.can_retry():
            return False
        self.retries_used += 1
        self.phase_started_at = now if now is not None else time.time()
        return True

    def next_hint(self) -> str | None:
        """Return a vocabulary/structure hint in practice mode only."""
        if self.mode != ExamMode.PRACTICE:
            return None
        hints = self.spec.vocab_hints
        if not hints:
            return None
        hint = hints[self.hints_used % len(hints)]
        self.hints_used += 1
        return hint

    def advance(self, now: float | None = None) -> tuple[ExaminerPhase, ExaminerPhase]:
        """Deterministically advance to the next phase in PHASE_SEQUENCE."""
        previous = self.phase
        idx = PHASE_SEQUENCE.index(self.phase)
        if idx < len(PHASE_SEQUENCE) - 1:
            self.phase = PHASE_SEQUENCE[idx + 1]
            self.phase_started_at = now if now is not None else time.time()
        return previous, self.phase

    def on_user_turn(
        self,
        user_text: str,
        *,
        request_hint: bool = False,
        retry_phase: bool = False,
        now: float | None = None,
    ) -> tuple[ExaminerPhase, ExaminerPhase, bool, str | None]:
        """Process a user turn and determine deterministic phase transition.

        Returns: (previous_phase, current_phase, phase_changed, optional_hint)
        """
        current_ts = now if now is not None else time.time()
        previous = self.phase

        if self.phase == ExaminerPhase.COMPLETED:
            return previous, self.phase, False, None

        # Practice-mode retry keeps learner in current phase with fresh timer.
        if retry_phase and self.retry_current_phase(now=current_ts):
            return previous, self.phase, False, self.next_hint() if request_hint else None

        # Strict exam timer expiry forces advancement.
        if self.mode == ExamMode.EXAM_SIMULATION and self.is_phase_expired(now=current_ts):
            prev, curr = self.advance(now=current_ts)
            return prev, curr, prev != curr, None

        hint = self.next_hint() if (request_hint and self.mode == ExamMode.PRACTICE) else None
        lowered = user_text.strip().lower()

        if self.phase == ExaminerPhase.INTRO:
            prev, curr = self.advance(now=current_ts)
            return prev, curr, True, hint

        if self.phase == ExaminerPhase.PREP:
            ready_markers = ("bereit", "fertig", "anfangen", "start", "los", "ja", "ready")
            if self.is_phase_expired(now=current_ts) or any(m in lowered for m in ready_markers) or len(lowered.split()) >= 4:
                prev, curr = self.advance(now=current_ts)
                return prev, curr, True, hint
            return previous, self.phase, False, hint

        if self.phase == ExaminerPhase.ANSWER:
            self.answer_turns_completed += 1
            if self.mode == ExamMode.EXAM_SIMULATION or self.answer_turns_completed >= 1:
                prev, curr = self.advance(now=current_ts)
                return prev, curr, True, hint
            return previous, self.phase, False, hint

        if self.phase == ExaminerPhase.QA:
            self.qa_turns_completed += 1
            if self.qa_turns_completed >= self.spec.max_qa_turns or self.is_phase_expired(now=current_ts):
                prev, curr = self.advance(now=current_ts)
                return prev, curr, True, hint
            return previous, self.phase, False, hint

        if self.phase == ExaminerPhase.WRAP_UP:
            prev, curr = self.advance(now=current_ts)
            return prev, curr, True, hint

        return previous, self.phase, False, hint

    def build_system_prompt(self) -> str:
        """Concise, prompt-cache-friendly German examiner system instruction."""
        if self.mode == ExamMode.EXAM_SIMULATION:
            persona = (
                f"Du bist ein offizieller, höflicher, aber strenger Prüfer für das {self.spec.title} ({self.level.value}). "
                "Sprich ausschließlich klares Hochdeutsch. "
                "Gib KEINE Korrekturen, KEINE Tipps und KEINE Bewertung während der Prüfung. "
                "Antworte knapp (1-3 Sätze), damit die Latenz niedrig bleibt."
            )
        else:
            persona = (
                f"Du bist ein freundlicher Deutsch-Prüfungscoach für {self.spec.title} ({self.level.value}). "
                "Sprich überwiegend auf Deutsch. Gib kurze, ermutigende Rückmeldungen, sanfte Korrekturen "
                "und hilfreiche Redemittel, wenn der Lernende unsicher ist. Antworte knapp (2-3 Sätze)."
            )
        return (
            f"{persona}\n"
            f"Aktuelle Phase: {self.phase.value}. "
            f"Aufgabe: {self.spec.topic_prompt}"
        )

    def prompt_summary(self) -> str:
        return f"[{self.phase.value}] {self.spec.title} ({self.mode.value})"

    def to_dict(self) -> dict[str, Any]:
        return {
            "task_type_id": self.task_type_id,
            "mode": self.mode.value,
            "level": self.level.value,
            "phase": self.phase.value,
            "phase_started_at": self.phase_started_at,
            "qa_turns_completed": self.qa_turns_completed,
            "answer_turns_completed": self.answer_turns_completed,
            "retries_used": self.retries_used,
            "hints_used": self.hints_used,
            "barge_in_min_speech_ms": self.barge_in.min_speech_ms,
            "barge_in_cooldown_ms": self.barge_in.cooldown_ms,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ExaminerStateMachine":
        return cls(
            task_type_id=data["task_type_id"],
            mode=ExamMode(data["mode"]),
            level=CEFRLevel(data["level"]),
            phase=ExaminerPhase(data["phase"]),
            phase_started_at=float(data.get("phase_started_at", time.time())),
            qa_turns_completed=int(data.get("qa_turns_completed", 0)),
            answer_turns_completed=int(data.get("answer_turns_completed", 0)),
            retries_used=int(data.get("retries_used", 0)),
            hints_used=int(data.get("hints_used", 0)),
            barge_in_min_speech_ms=int(data.get("barge_in_min_speech_ms", 450)),
            barge_in_cooldown_ms=int(data.get("barge_in_cooldown_ms", 1200)),
        )
