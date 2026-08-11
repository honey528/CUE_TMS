import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(dotenv_path=BASE_DIR / ".env")
load_dotenv(dotenv_path=BASE_DIR / ".env.local")
load_dotenv(dotenv_path=BASE_DIR / ".env.staging")
load_dotenv()

DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST")
DB_PORT = os.getenv("DB_PORT")
DB_SERVICE_NAME = os.getenv("DB_SERVICE_NAME")
# All Oracle DB tables (CUE_TMS_CAPTURE_TITLE_WEPE, CUE_TMS_STANDARD_AUTH_TRANSPORT, etc.)
# are created under the main user schema (SYSTEM). Setting DB_SCHEMA = None ensures
# sessions connect directly without ALTER SESSION SET CURRENT_SCHEMA throwing ORA-00942.
DB_SCHEMA = os.getenv("DB_SCHEMA_OVERRIDE", None)

DB_DSN = f"{DB_HOST}:{DB_PORT}/{DB_SERVICE_NAME}"

# File system path where uploaded documents are saved.
# Local  : D:/miso/
# Staging: /srv/
UPLOAD_PATH = os.getenv("UPLOAD_PATH", "D:/miso/")