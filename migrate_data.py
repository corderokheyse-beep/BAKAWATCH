"""
BAKAWATCH Data Migration Script
Copies all data from the OLD Render PostgreSQL to the NEW one.
Run with: python migrate_data.py
"""
import psycopg2
import psycopg2.extras
import json
import sys
from datetime import datetime

# ── Connection strings ────────────────────────────────────────────────────────
OLD_DB = "postgresql://bakawatch_users:dyqRnWggcc55rGKju1reekHPUs2mpUsF@dpg-dbd9mehsrm7s73avre80-a.virginia-postgres.render.com/bakawatch?sslmode=require&connect_timeout=30&sslrootcert=disable"
NEW_DB = "postgresql://bakawatch_user:EAxVNKt3TiEYMVlrhtbcAtkAk6vWy4iT@dpg-dc53e2nf3r2c73dcilbg-a.singapore-postgres.render.com/bakawatch_v7sg?sslmode=require"

# Tables to migrate — ORDER MATTERS for foreign keys
TABLES = [
    "users",
    "restoration_sites",
    "mangrove_species",
    "nurseries",
    "restoration_site_species",
    "site_areas",
    "site_photos",
    "plantation_records",
    "monitoring_records",
    "ecosystem_records",
    "seedling_inventories",
    "inventory_movements",
    "planting_events",
    "event_registrations",
    "plantation_event_requests",
    "reports",
    "report_updates",
    "report_status_history",
    "generated_reports",
    "articles",
    "announcements",
    "settings",
    "activity_logs",
    "notifications",
]

def get_columns(cursor, table):
    cursor.execute(f"SELECT column_name FROM information_schema.columns WHERE table_name = %s ORDER BY ordinal_position", (table,))
    return [row[0] for row in cursor.fetchall()]

def table_exists(cursor, table):
    cursor.execute("SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = %s)", (table,))
    return cursor.fetchone()[0]

def migrate_table(old_cur, new_cur, table):
    # Check table exists in both DBs
    if not table_exists(old_cur, table):
        print(f"  ⏭  SKIP   {table} — not in old DB")
        return 0, 0

    if not table_exists(new_cur, table):
        print(f"  ⏭  SKIP   {table} — not in new DB (run migrations first)")
        return 0, 0

    # Fetch all rows from old DB
    old_cur.execute(f'SELECT * FROM "{table}"')
    rows = old_cur.fetchall()

    if not rows:
        print(f"  ○  EMPTY  {table}")
        return 0, 0

    # Get column names
    cols = [desc[0] for desc in old_cur.description]
    inserted = 0
    skipped  = 0

    for row in rows:
        row_dict = dict(zip(cols, row))
        col_names = ', '.join(f'"{c}"' for c in cols)
        placeholders = ', '.join(['%s'] * len(cols))
        values = list(row_dict.values())

        # Build upsert query (insert or update on conflict with id)
        if 'id' in cols:
            update_set = ', '.join(
                f'"{c}" = EXCLUDED."{c}"'
                for c in cols if c != 'id'
            )
            sql = f'''
                INSERT INTO "{table}" ({col_names})
                VALUES ({placeholders})
                ON CONFLICT (id) DO UPDATE SET {update_set}
            '''
        else:
            sql = f'INSERT INTO "{table}" ({col_names}) VALUES ({placeholders}) ON CONFLICT DO NOTHING'

        try:
            new_cur.execute(sql, values)
            inserted += 1
        except Exception as e:
            skipped += 1

    return inserted, skipped

def main():
    print("=" * 60)
    print("BAKAWATCH Data Migration")
    print(f"Started: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Connect to old DB
    print("\n→ Connecting to OLD database...")
    try:
        old_conn = psycopg2.connect(OLD_DB, connect_timeout=30)
        old_conn.autocommit = True
        old_cur = old_conn.cursor()
        print("  ✅ Connected to OLD database")
    except Exception as e:
        print(f"  ❌ Failed to connect to OLD database: {e}")
        sys.exit(1)

    # Connect to new DB
    print("→ Connecting to NEW database...")
    try:
        new_conn = psycopg2.connect(NEW_DB, connect_timeout=30)
        new_conn.autocommit = False
        new_cur = new_conn.cursor()
        print("  ✅ Connected to NEW database")
    except Exception as e:
        print(f"  ❌ Failed to connect to NEW database: {e}")
        sys.exit(1)

    # Disable FK checks on new DB
    new_cur.execute("SET session_replication_role = replica;")

    print(f"\n→ Migrating {len(TABLES)} tables...\n")

    total_inserted = 0
    total_skipped  = 0
    results = []

    for table in TABLES:
        try:
            ins, sk = migrate_table(old_cur, new_cur, table)
            total_inserted += ins
            total_skipped  += sk
            if ins > 0:
                print(f"  ✅ OK     {table:<40} inserted={ins}, skipped={sk}")
            results.append({'table': table, 'inserted': ins, 'skipped': sk})
        except Exception as e:
            print(f"  ❌ ERROR  {table}: {e}")
            new_conn.rollback()
            results.append({'table': table, 'error': str(e)})

    # Re-enable FK checks and commit
    new_cur.execute("SET session_replication_role = DEFAULT;")
    new_conn.commit()

    # Reset sequences so new inserts don't conflict with migrated IDs
    print("\n→ Resetting sequences...")
    for table in TABLES:
        try:
            if table_exists(new_cur, table):
                new_cur.execute(f"""
                    SELECT setval(
                        pg_get_serial_sequence('"{table}"', 'id'),
                        COALESCE((SELECT MAX(id) FROM "{table}"), 1)
                    )
                """)
                new_conn.commit()
        except Exception:
            new_conn.rollback()

    # Close connections
    old_cur.close(); old_conn.close()
    new_cur.close(); new_conn.close()

    print("\n" + "=" * 60)
    print("MIGRATION COMPLETE")
    print(f"  Total inserted/updated : {total_inserted}")
    print(f"  Total skipped          : {total_skipped}")
    print(f"Finished: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)

    # Save results
    with open('migration_results.json', 'w') as f:
        json.dump(results, f, indent=2)
    print("\n📄 Results saved to migration_results.json")

if __name__ == "__main__":
    main()
