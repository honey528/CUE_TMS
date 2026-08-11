import oracledb
from config.settings import DB_USER, DB_PASSWORD, DB_DSN, DB_SCHEMA

pool = None


def get_pool():
    global pool
    if pool is None:
        pool = oracledb.create_pool(
            user=DB_USER,
            password=DB_PASSWORD,
            dsn=DB_DSN,
            min=2,
            max=10,
            increment=1,
        )
    return pool


def get_connection():
    p = get_pool()
    conn = p.acquire()
    if DB_SCHEMA:
        with conn.cursor() as cur:
            cur.execute(f"ALTER SESSION SET CURRENT_SCHEMA = {DB_SCHEMA}")
    return conn