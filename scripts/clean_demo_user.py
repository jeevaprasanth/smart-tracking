import sqlite3, os, glob

db_paths = [
    'backend/users.db',
    os.path.join(os.environ.get('APPDATA', ''), 'DiaTrack', 'users.db')
] + glob.glob('backend/**/users.db', recursive=True) + glob.glob('release/**/users.db', recursive=True)

for p in set(db_paths):
    if os.path.exists(p):
        try:
            conn = sqlite3.connect(p)
            c = conn.cursor()
            c.execute("SELECT id, ps_no, username FROM users WHERE UPPER(ps_no) = 'PS1001' AND LOWER(username) = 'user'")
            rows = c.fetchall()
            if rows:
                print(f"Deleting demo user from {p}: {rows}")
                for uid, ps, un in rows:
                    try:
                        c.execute("DELETE FROM dashboard_access WHERE user_id = ?", (uid,))
                    except Exception:
                        pass
                    try:
                        c.execute("DELETE FROM user_project_settings WHERE user_id = ?", (uid,))
                    except Exception:
                        pass
                    try:
                        c.execute("DELETE FROM password_requests WHERE user_id = ? OR UPPER(ps_no) = ?", (uid, ps))
                    except Exception:
                        pass
                    c.execute("DELETE FROM users WHERE id = ?", (uid,))
                conn.commit()
            print(f"Remaining users in {p}:", c.execute("SELECT id, ps_no, username, role FROM users").fetchall())
            conn.close()
        except Exception as e:
            print(f"Error processing {p}: {e}")
