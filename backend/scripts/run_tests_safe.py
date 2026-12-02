"""Run backend tests only against the explicitly allowed isolated test DB."""
from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

from dotenv import load_dotenv


BACKEND_DIR = Path(__file__).resolve().parents[1]
os.environ["SIGD_ST_TEST_MODE"] = "1"
load_dotenv(BACKEND_DIR / ".env.test", override=False)
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database_safety import (  # noqa: E402
    TEST_DATABASE_URL_ENV,
    validate_test_database_url,
)


def main() -> int:
    value = os.getenv(TEST_DATABASE_URL_ENV)
    validate_test_database_url(value, require_writable_database=True)

    if len(sys.argv) > 1:
        suite = unittest.defaultTestLoader.loadTestsFromNames(sys.argv[1:])
    else:
        suite = unittest.defaultTestLoader.discover(
            str(BACKEND_DIR / "tests"),
        )
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
