"""
One-off diagnostic script for the Link/Search Link/Delink - SUS/WE-PE
feature. Prints the exact column names (and types) of the LINK_DELINK
table, plus tries to locate a SUS No / Unit master table by name pattern,
so the actual schema can be confirmed before any repository/service code
is written against it.

Run from cue-tms-backend/ with the same venv the app itself uses:
    python introspect_link_delink.py

Safe to delete after use - this doesn't touch application code.
"""

from database.connection import get_connection


def describe_table(cursor, table_name):
    cursor.execute(
        """
        SELECT column_name, data_type, data_length, nullable
        FROM user_tab_columns
        WHERE table_name = :table_name
        ORDER BY column_id
        """,
        table_name=table_name.upper(),
    )
    rows = cursor.fetchall()
    if not rows:
        print(f"  (no table named {table_name.upper()} found for this DB user)")
        return
    for col_name, data_type, data_length, nullable in rows:
        print(f"  {col_name:<30} {data_type:<15} len={data_length:<6} nullable={nullable}")


def find_tables_like(cursor, pattern):
    cursor.execute(
        """
        SELECT table_name FROM user_tables
        WHERE table_name LIKE :pattern
        ORDER BY table_name
        """,
        pattern=pattern.upper(),
    )
    return [row[0] for row in cursor.fetchall()]


def main():
    connection = get_connection()
    try:
        cursor = connection.cursor()

        print("=" * 70)
        print("LINK_DELINK table structure")
        print("=" * 70)
        describe_table(cursor, "LINK_DELINK")
        # Also try the app's usual cue_tms_ prefix, in case it's named that way.
        describe_table(cursor, "CUE_TMS_LINK_DELINK")

        print()
        print("=" * 70)
        print("Tables matching '%SUS%'")
        print("=" * 70)
        sus_tables = find_tables_like(cursor, "%SUS%")
        if not sus_tables:
            print("  (none found)")
        for t in sus_tables:
            print(f"\n-- {t} --")
            describe_table(cursor, t)

        print()
        print("=" * 70)
        print("Tables matching '%UNIT%'")
        print("=" * 70)
        unit_tables = find_tables_like(cursor, "%UNIT%")
        if not unit_tables:
            print("  (none found)")
        for t in unit_tables:
            print(f"\n-- {t} --")
            describe_table(cursor, t)

        cursor.close()
    finally:
        connection.close()


if __name__ == "__main__":
    main()
