import os
from pathlib import Path

from dotenv import load_dotenv

from app.core.database_safety import (
    TEST_DATABASE_URL_ENV,
    is_test_process,
    validate_test_database_url,
)


APP_NAME = "SIGD-ST"
APP_VERSION = "0.6.0"
APP_STATE = "ALFA"

BASE_DIR = Path(__file__).resolve().parents[2]
_DATABASE_URL_EXPLICIT_AT_PROCESS_START = os.getenv("SIGD_ST_DATABASE_URL")

# In a test process, load only the dedicated .env.test file. backend/.env can
# point to the operational DB and is never consulted as a test fallback.
if is_test_process():
    load_dotenv(dotenv_path=BASE_DIR / ".env.test", override=False)
else:
    load_dotenv(dotenv_path=BASE_DIR / ".env", override=False)

STORAGE_DIR = BASE_DIR / "storage"
EXPEDIENTES_STORAGE_DIR = STORAGE_DIR / "expedientes"


def get_database_url(*, explicit_only: bool = False) -> str | None:
    if is_test_process():
        value = os.getenv(TEST_DATABASE_URL_ENV)
        return validate_test_database_url(value).render_as_string(
            hide_password=False
        )
    if explicit_only:
        return _DATABASE_URL_EXPLICIT_AT_PROCESS_START
    return os.getenv("SIGD_ST_DATABASE_URL")
