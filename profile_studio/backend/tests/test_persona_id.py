"""Persona names and ids stay short and safe when the model writes a sentence into the name.

    cd profile_studio/backend
    python tests/test_persona_id.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pipeline.builder import person_name, persona_id  # noqa: E402

SAFE_ID = re.compile(r"^[a-z0-9-]{1,80}$")   # what the AI Call Agent accepts as a customer id

CASES = [
    # (what the model wrote, the name we want)
    ("Beth Tout - that is the verified case identity, an outlook address containing beth-allen is "
     "transcribed during the call but", "Beth Tout"),
    ("Abdulkadir Ibrahim on the phone I also give my name as Abdul Kadir Ibrahim and you can call me Abdul",
     "Abdulkadir Ibrahim"),
    ("Jonathan Brian Worrall", "Jonathan Brian Worrall"),
    ("Mary-Ann O'Neill", "Mary-Ann O'Neill"),
    ("Kiese Anny Balongisila (case 423535)", "Kiese Anny Balongisila"),
    ("Gareth Owen Fletcher, known as Gareth", "Gareth Owen Fletcher"),
    ("", "Customer 1"),
    (None, "Customer 1"),
]


def main() -> int:
    failed = 0
    for raw, want in CASES:
        got = person_name(raw, "Customer 1")
        pid = persona_id(got, "408093")
        ok = got == want and bool(SAFE_ID.match(pid)) and pid.endswith("-408093")
        failed += not ok
        print("PASS" if ok else "FAIL", repr(raw)[:60], "->", repr(got), pid)
    long_id = persona_id("a" * 200, "1")
    ok = len(long_id) <= 42 and SAFE_ID.match(long_id)
    failed += not ok
    print("PASS" if ok else "FAIL", "long name capped:", long_id)
    print(f"{len(CASES) + 1 - failed}/{len(CASES) + 1} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
