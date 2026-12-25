from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Protocol

from .schemas import LearnerState


class Store(Protocol):
    def get(self, student_id: str) -> LearnerState | None: ...
    def put(self, state: LearnerState) -> None: ...
    def list_ids(self) -> list[str]: ...
    def delete(self, student_id: str) -> None: ...


class MemoryStore:
    def __init__(self):
        self._d: dict[str, str] = {}
        self._lock = threading.Lock()

    def get(self, student_id: str) -> LearnerState | None:
        with self._lock:
            raw = self._d.get(student_id)
        return LearnerState.model_validate_json(raw) if raw else None

    def put(self, state: LearnerState) -> None:
        with self._lock:
            self._d[state.student_id] = state.model_dump_json()

    def list_ids(self) -> list[str]:
        with self._lock:
            return sorted(self._d)

    def delete(self, student_id: str) -> None:
        with self._lock:
            self._d.pop(student_id, None)


class JSONFileStore:
    def __init__(self, directory: str | Path):
        self.dir = Path(directory)
        self.dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    def _path(self, student_id: str) -> Path:
        safe = "".join(c for c in student_id if c.isalnum() or c in "-_")
        if not safe:
            raise ValueError("invalid student_id")
        return self.dir / f"{safe}.json"

    def get(self, student_id: str) -> LearnerState | None:
        p = self._path(student_id)
        if not p.exists():
            return None
        return LearnerState.model_validate_json(p.read_text())

    def put(self, state: LearnerState) -> None:
        p = self._path(state.student_id)
        tmp = p.with_suffix(".tmp")
        with self._lock:
            tmp.write_text(state.model_dump_json(indent=1))
            tmp.replace(p)

    def list_ids(self) -> list[str]:
        return sorted(p.stem for p in self.dir.glob("*.json"))

    def delete(self, student_id: str) -> None:
        p = self._path(student_id)
        if p.exists():
            p.unlink()


def dump_json(obj) -> str:
    return json.dumps(obj, indent=2, default=str)
