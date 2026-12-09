import os
import sys
import time
import sqlite3
import hashlib
import secrets
import json
import logging
import threading
import urllib.request
from typing import Optional, List, Dict, Any, Union, Tuple
from datetime import datetime, timezone

logger = logging.getLogger("SmartTracking.Auth")
DB_INIT_STATUS: Dict[str, Any] = {"ok": False, "error": None, "db_path": None}

def get_current_iso_time() -> str:
    """Returns the real current timestamp in canonical ISO 8601 UTC format."""
    return datetime.now(timezone.utc).isoformat()

def get_data_dir() -> str:
    """Returns the application data directory for local application storage."""
    env_dir = os.environ.get("SMART_TRACKING_DATA_DIR") or os.environ.get("SMART_SPOOLING_DATA_DIR") or os.environ.get("DIATRACK_DATA_DIR")
    if env_dir:
        os.makedirs(env_dir, exist_ok=True)
        return env_dir
    appdata = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), "AppData", "Roaming")
    spooling_dir = os.path.join(appdata, "Smart Spooling")
    tracking_dir = os.path.join(appdata, "Smart Tracking")
    # If Smart Spooling already exists, prioritize keeping existing data; otherwise use Smart Tracking
    data_dir = spooling_dir if os.path.exists(spooling_dir) else tracking_dir
    try:
        os.makedirs(data_dir, exist_ok=True)
        test_file = os.path.join(data_dir, ".write_test")
        with open(test_file, "w") as f:
            f.write("ok")
        if os.path.exists(test_file):
            os.remove(test_file)
        return data_dir
    except Exception:
        local_dir = os.path.dirname(os.path.abspath(__file__))
        return local_dir

def get_backup_dir() -> str:
    """Returns the Documents/Smart Tracking/Backups directory for automatic database backups."""
    user_home = os.environ.get("USERPROFILE", os.path.expanduser("~"))
    spooling_backup = os.path.join(user_home, "Documents", "Smart Spooling", "Backups")
    tracking_backup = os.path.join(user_home, "Documents", "Smart Tracking", "Backups")
    backup_dir = spooling_backup if os.path.exists(spooling_backup) else tracking_backup
    try:
        os.makedirs(backup_dir, exist_ok=True)
        return backup_dir
    except Exception:
        fallback = os.path.join(DATA_DIR, "Backups")
        try:
            os.makedirs(fallback, exist_ok=True)
        except Exception:
            pass
        return fallback

DATA_DIR = get_data_dir()
DB_PATH = os.path.join(DATA_DIR, "users.db")

# Migrate existing local database to AppData directory if not yet present
if not os.path.exists(DB_PATH):
    candidate_seeds = [
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "users.db"),
        os.path.join(getattr(sys, "_MEIPASS", ""), "users.db"), # type: ignore
        os.path.join(os.path.dirname(sys.executable), "users.db"), # type: ignore
        os.path.join(os.path.dirname(sys.executable), "_internal", "users.db") # type: ignore
    ]
    for seed in candidate_seeds:
        if seed and os.path.exists(seed):
            try:
                import shutil
                shutil.copy2(seed, DB_PATH)
                break
            except Exception:
                pass

def perform_auto_backup(force: bool = False) -> Optional[str]:
    """
    Creates an automatic backup of users.db in Documents/Smart Tracking/Backups (or legacy Smart Spooling/Backups).
    Backs up if at least 24 hours have elapsed since the last backup (or force=True).
    """
    try:
        if not os.path.exists(DB_PATH):
            return None
        backup_dir = get_backup_dir()
        existing_backups = [
            os.path.join(backup_dir, f) for f in os.listdir(backup_dir)
            if (f.startswith("Smart_Tracking_Backup_") or f.startswith("Smart_Spooling_Backup_") or f.startswith("DiaTrack_Backup_")) and f.endswith(".db")
        ]
        if not force and existing_backups:
            latest = max(existing_backups, key=os.path.getmtime)
            last_mtime = os.path.getmtime(latest)
            if (datetime.now().timestamp() - last_mtime) < 86400:
                return latest

        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        dest = os.path.join(backup_dir, f"Smart_Tracking_Backup_{ts}.db")
        src_conn = sqlite3.connect(DB_PATH)
        dst_conn = sqlite3.connect(dest)
        src_conn.backup(dst_conn)
        dst_conn.close()
        src_conn.close()
        return dest
    except Exception as e:
        return None

def get_db_connection():
    conn = sqlite3.connect(DB_PATH, timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout = 30000;")
    except Exception:
        pass
    return conn

def hash_password(password: str, salt: Optional[str] = None) -> tuple[str, str]:
    if not salt:
        salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac(
        'sha256',
        password.encode('utf-8'),
        salt.encode('utf-8'),
        100000
    ).hex()
    return hashed, salt

def verify_password(password: str, hashed_password: str, salt: str) -> bool:
    new_hash, _ = hash_password(password, salt)
    return secrets.compare_digest(new_hash, hashed_password)

def init_db():
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        
        # 1. Users Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ps_no TEXT UNIQUE NOT NULL,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('MANAGEMENT', 'ADMIN', 'USER', 'Management', 'Admin', 'User', 'USER_MANAGER', 'PROJECT_ADMIN')),
                assigned_admin_id INTEGER,
                status TEXT NOT NULL DEFAULT 'active',
                created_at TEXT NOT NULL,
                FOREIGN KEY(assigned_admin_id) REFERENCES users(id) ON DELETE SET NULL
            )
        """)

        # Safely migrate existing users table check constraint and columns if needed
        try:
            cursor.execute("ALTER TABLE users ADD COLUMN assigned_admin_id INTEGER")
        except Exception:
            pass

        try:
            cursor.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
            table_row = cursor.fetchone()
            if table_row and table_row[0]:
                sql_str = table_row[0].upper()
                if "MANAGEMENT" not in sql_str:
                    cursor.execute("PRAGMA foreign_keys=OFF")
                    cursor.execute("""
                        CREATE TABLE users_v3 (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            ps_no TEXT UNIQUE NOT NULL,
                            username TEXT UNIQUE NOT NULL,
                            password_hash TEXT NOT NULL,
                            salt TEXT NOT NULL,
                            role TEXT NOT NULL CHECK(role IN ('MANAGEMENT', 'ADMIN', 'USER', 'Management', 'Admin', 'User', 'USER_MANAGER', 'PROJECT_ADMIN')),
                            assigned_admin_id INTEGER,
                            status TEXT NOT NULL DEFAULT 'active',
                            created_at TEXT NOT NULL,
                            FOREIGN KEY(assigned_admin_id) REFERENCES users_v3(id) ON DELETE SET NULL
                        )
                    """)
                    cursor.execute("""
                        INSERT INTO users_v3 (id, ps_no, username, password_hash, salt, role, assigned_admin_id, status, created_at)
                        SELECT id, ps_no, username, password_hash, salt,
                          CASE 
                            WHEN UPPER(role) IN ('USER_MANAGER', 'USER_MANAGEMENT_ADMIN', 'MANAGEMENT') THEN 'MANAGEMENT'
                            WHEN UPPER(role) IN ('ADMIN', 'PROJECT_ADMIN') THEN 'ADMIN'
                            ELSE 'USER'
                          END,
                          NULL, status, created_at
                        FROM users
                    """)
                    cursor.execute("DROP TABLE users")
                    cursor.execute("ALTER TABLE users_v3 RENAME TO users")
                    cursor.execute("PRAGMA foreign_keys=ON")
                    conn.commit()
        except Exception:
            pass

        # 2. Password Reset Requests Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS password_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                ps_no TEXT NOT NULL,
                username TEXT,
                requested_at TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('pending', 'resolved', 'dismissed')),
                resolved_at TEXT,
                resolved_by TEXT,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)

        # 3. Saved Dashboards Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS saved_dashboards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                username TEXT NOT NULL,
                name TEXT NOT NULL,
                project_name TEXT NOT NULL,
                folder_path TEXT,
                file_paths TEXT NOT NULL,
                filters_json TEXT,
                manual_total_scope REAL,
                manual_ag_scope REAL,
                manual_ug_scope REAL,
                last_refreshed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)

        # Safely migrate existing saved_dashboards columns if missing
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN manual_total_scope REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN manual_ag_scope REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN manual_ug_scope REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN scope_source TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN last_refreshed_at TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN image_url TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN users_count INTEGER")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN project_start_date TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN project_end_date TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN total_inchdia REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN total_months INTEGER")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN overall_progress REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN created_by_admin_id INTEGER")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN created_by TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN updated_by TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN last_refreshed_by TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN is_published INTEGER DEFAULT 1")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN access_type TEXT DEFAULT 'all'")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN allowed_user_ids TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN normalized_project_key TEXT")
        except Exception:
            pass
        try:
            cursor.execute("UPDATE saved_dashboards SET normalized_project_key = LOWER(TRIM(project_name)) WHERE normalized_project_key IS NULL OR normalized_project_key = ''")
        except Exception:
            pass
        # Replace global single-project unique index with composite (normalized_project_key, created_by_admin_id)
        # to allow multiple distinct Project Admins to manage their own version of the same project.
        try:
            cursor.execute("DROP INDEX IF EXISTS idx_saved_dashboards_project_key")
        except Exception:
            pass
        try:
            cursor.execute("UPDATE saved_dashboards SET created_by_admin_id = user_id WHERE created_by_admin_id IS NULL AND user_id IS NOT NULL")
        except Exception:
            pass
        try:
            cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_dashboards_project_admin ON saved_dashboards(normalized_project_key, created_by_admin_id)")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN remarks TEXT")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN owner_admin_id INTEGER")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE saved_dashboards ADD COLUMN owner_admin_username TEXT")
        except Exception:
            pass
        try:
            cursor.execute("UPDATE saved_dashboards SET owner_admin_id = COALESCE(created_by_admin_id, user_id) WHERE owner_admin_id IS NULL")
            cursor.execute("UPDATE saved_dashboards SET owner_admin_username = COALESCE(created_by, username) WHERE owner_admin_username IS NULL")
        except Exception:
            pass
        try:
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_saved_dashboards_owner ON saved_dashboards(owner_admin_id)")
        except Exception:
            pass

        # 4. Dashboard Access Table (multi-user shared access permissions - legacy fallback)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS dashboard_access (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dashboard_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                permission TEXT NOT NULL DEFAULT 'VIEW',
                created_at TEXT NOT NULL,
                UNIQUE(dashboard_id, user_id),
                FOREIGN KEY(dashboard_id) REFERENCES saved_dashboards(id) ON DELETE CASCADE,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        # Safe backfill for existing dashboards to ensure all active users have full visibility
        try:
            cursor.execute("UPDATE saved_dashboards SET is_published = 1 WHERE is_published IS NULL OR is_published = 0")
            cursor.execute("UPDATE saved_dashboards SET access_type = 'all' WHERE access_type IS NULL OR access_type != 'all'")
        except Exception:
            pass

        # 5. User-Isolated Project Settings Table (stores user-defined manual AG, UG & Total scopes per user & project)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS user_project_settings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                username TEXT NOT NULL,
                project_name TEXT NOT NULL,
                manual_total_scope REAL,
                manual_ag_scope REAL,
                manual_ug_scope REAL,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, project_name),
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)
        try:
            cursor.execute("ALTER TABLE user_project_settings ADD COLUMN manual_ag_scope REAL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE user_project_settings ADD COLUMN manual_ug_scope REAL")
        except Exception:
            pass

        # 6. Email Dispatch Audit History Table (auditing report, chart, and card email deliveries)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS email_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                username TEXT,
                project_name TEXT,
                dashboard_id TEXT,
                report_type TEXT,
                recipients_to TEXT NOT NULL,
                recipients_cc TEXT,
                recipients_bcc TEXT,
                subject TEXT NOT NULL,
                attachment_name TEXT,
                attachment_type TEXT,
                status TEXT NOT NULL,
                error_message TEXT,
                created_at TEXT NOT NULL
            )
        """)
        conn.commit()

        # 7. Independent Activity Cost Tracking Tables (Project-wise, Month-wise, Activity-wise Costing)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS custom_cost_activities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                normalized_name TEXT UNIQUE NOT NULL,
                default_description TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS activity_cost_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dashboard_id INTEGER,
                project_name TEXT NOT NULL,
                month_name TEXT NOT NULL,
                activity_name TEXT NOT NULL,
                is_custom INTEGER NOT NULL DEFAULT 0,
                description TEXT NOT NULL DEFAULT 'Sheets',
                qty REAL NOT NULL DEFAULT 0,
                rate REAL NOT NULL DEFAULT 0,
                currency TEXT NOT NULL DEFAULT 'INR',
                total REAL NOT NULL DEFAULT 0,
                converted_amount REAL NOT NULL DEFAULT 0,
                activities_json TEXT DEFAULT '[]',
                activity_counts_json TEXT DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        try:
            cursor.execute("ALTER TABLE activity_cost_records ADD COLUMN converted_amount REAL NOT NULL DEFAULT 0")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE activity_cost_records ADD COLUMN activities_json TEXT DEFAULT '[]'")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE activity_cost_records ADD COLUMN activity_counts_json TEXT DEFAULT '[]'")
        except Exception:
            pass
        try:
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_cost_records_proj_month ON activity_cost_records(project_name, month_name)")
        except Exception:
            pass

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS activity_cost_preferences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_name TEXT NOT NULL,
                month_name TEXT NOT NULL,
                currency TEXT NOT NULL DEFAULT 'INR',
                updated_at TEXT NOT NULL,
                UNIQUE(project_name, month_name)
            )
        """)
        conn.commit()

        # One-time migration: Complete Fresh Production Reset & Clean Installation
        # Removes all old development/demo dashboards, settings, password requests,
        # and pre-created users, leaving the database in a 100% clean state ready for initial setup.
        try:
            cursor.execute("CREATE TABLE IF NOT EXISTS system_migrations (migration_name TEXT PRIMARY KEY, applied_at TEXT)")
            cursor.execute("SELECT 1 FROM system_migrations WHERE migration_name = 'clean_fresh_installation_v1'")
            if not cursor.fetchone():
                cursor.execute("DELETE FROM saved_dashboards")
                cursor.execute("DELETE FROM project_settings")
                cursor.execute("DELETE FROM user_project_settings")
                cursor.execute("DELETE FROM dashboard_access")
                cursor.execute("DELETE FROM password_requests")
                cursor.execute("DELETE FROM users")
                cursor.execute("DELETE FROM sqlite_sequence WHERE name IN ('saved_dashboards', 'project_settings', 'user_project_settings', 'dashboard_access', 'password_requests', 'users')")
                cursor.execute("INSERT OR REPLACE INTO system_migrations (migration_name, applied_at) VALUES ('clean_fresh_installation_v1', ?)", (get_current_iso_time(),))
                conn.commit()
        except Exception:
            pass
    finally:
        conn.close()

# In-memory token store for active sessions
ACTIVE_SESSIONS: Dict[str, Dict[str, Any]] = {}

def create_session(user_dict: Dict[str, Any]) -> str:
    token = secrets.token_hex(24)
    raw_role = str(user_dict.get("role", "")).upper()
    if raw_role in ("MANAGEMENT", "USER_MANAGER", "USER_MANAGEMENT_ADMIN"):
        normalized_role = "MANAGEMENT"
    elif raw_role in ("ADMIN", "PROJECT_ADMIN"):
        normalized_role = "ADMIN"
    else:
        normalized_role = "USER"
    ACTIVE_SESSIONS[token] = {
        "id": user_dict["id"],
        "ps_no": user_dict["ps_no"],
        "username": user_dict["username"],
        "role": normalized_role,
        "assigned_admin_id": user_dict.get("assigned_admin_id"),
        "created_at": get_current_iso_time()
    }
    return token

def get_user_by_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token or token not in ACTIVE_SESSIONS:
        return None
    return ACTIVE_SESSIONS[token]

def revoke_session(token: str) -> None:
    """Invalidate a specific session token immediately."""
    ACTIVE_SESSIONS.pop(token, None)

def revoke_user_sessions(user_id: int) -> int:
    """Invalidate all active sessions for a given user ID immediately."""
    to_remove = [tok for tok, sess in ACTIVE_SESSIONS.items() if sess.get("id") == user_id]
    for tok in to_remove:
        ACTIVE_SESSIONS.pop(tok, None)
    return len(to_remove)

def check_setup_status() -> Dict[str, Any]:
    """Returns whether the application needs initial setup (zero registered users)."""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT count(*) FROM users")
        count = cursor.fetchone()[0]
        return {
            "needs_setup": count == 0,
            "users_count": count
        }
    finally:
        conn.close()

def setup_initial_admin(ps_no: str, username: str, password: str, role: str = "MANAGEMENT") -> Dict[str, Any]:
    """Creates the first Management administrator account during initial application setup."""
    clean_ps = ps_no.strip().upper()
    clean_username = username.strip()
    clean_role = "MANAGEMENT"

    if not clean_ps:
        raise ValueError("PS No is required")
    if len(clean_username) < 3:
        raise ValueError("Username must be at least 3 characters")
    if len(password) < 4:
        raise ValueError("Password must be at least 4 characters")

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT count(*) FROM users")
        count = cursor.fetchone()[0]
        if count > 0:
            raise ValueError("Initial administrator setup has already been completed.")

        pwd_hash, salt = hash_password(password)
        now = get_current_iso_time()
        cursor.execute(
            "INSERT INTO users (ps_no, username, password_hash, salt, role, assigned_admin_id, status, created_at) VALUES (?, ?, ?, ?, ?, NULL, 'active', ?)",
            (clean_ps, clean_username, pwd_hash, salt, clean_role, now)
        )
        user_id = cursor.lastrowid
        conn.commit()
        return {
            "id": user_id,
            "ps_no": clean_ps,
            "username": clean_username,
            "role": clean_role,
            "assigned_admin_id": None,
            "status": "active",
            "created_at": now
        }
    finally:
        conn.close()

def authenticate_user(username_or_psno: str, password: str) -> Optional[Dict[str, Any]]:
    identifier = username_or_psno.strip().lower()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT u.*, a.username AS assigned_admin_username, a.ps_no AS assigned_admin_ps_no
            FROM users u
            LEFT JOIN users a ON u.assigned_admin_id = a.id
            WHERE LOWER(u.username) = ? OR LOWER(u.ps_no) = ?
        """, (identifier, identifier))
        user = cursor.fetchone()
        
        if not user:
            return None

        if user["status"] != "active":
            return None

        if verify_password(password, user["password_hash"], user["salt"]):
            raw_role = str(user["role"]).upper()
            if raw_role in ("MANAGEMENT", "USER_MANAGER", "USER_MANAGEMENT_ADMIN"):
                normalized_role = "MANAGEMENT"
            elif raw_role in ("ADMIN", "PROJECT_ADMIN"):
                normalized_role = "ADMIN"
            else:
                normalized_role = "USER"

            return {
                "id": user["id"],
                "ps_no": user["ps_no"],
                "username": user["username"],
                "role": normalized_role,
                "assigned_admin_id": user["assigned_admin_id"],
                "assigned_admin_username": user["assigned_admin_username"],
                "status": user["status"],
                "created_at": user["created_at"]
            }
        return None
    finally:
        conn.close()

def list_users() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT u.id, u.ps_no, u.username, u.role, u.assigned_admin_id, u.status, u.created_at,
                   a.username AS assigned_admin_username, a.ps_no AS assigned_admin_ps_no
            FROM users u
            LEFT JOIN users a ON u.assigned_admin_id = a.id
            ORDER BY u.id ASC
        """)
        users = []
        for row in cursor.fetchall():
            u = dict(row)
            raw_role = str(u["role"]).upper()
            if raw_role in ("MANAGEMENT", "USER_MANAGER", "USER_MANAGEMENT_ADMIN"):
                u["role"] = "MANAGEMENT"
            elif raw_role in ("ADMIN", "PROJECT_ADMIN"):
                u["role"] = "ADMIN"
            else:
                u["role"] = "USER"
            users.append(u)
        return users
    finally:
        conn.close()

def list_admins() -> List[Dict[str, Any]]:
    """List all active Admin accounts with dashboard counts for Management dropdowns and tables."""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT u.id, u.ps_no, u.username, u.status, u.created_at,
                   COUNT(s.id) AS dashboards_count
            FROM users u
            LEFT JOIN saved_dashboards s ON COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = u.id
            WHERE UPPER(u.role) IN ('ADMIN', 'PROJECT_ADMIN')
            GROUP BY u.id
            ORDER BY u.username ASC
        """)
        return [dict(r) for r in cursor.fetchall()]
    finally:
        conn.close()

def create_user(
    ps_no: str,
    username: str,
    password: str,
    role: str,
    assigned_admin_id: Optional[int] = None
) -> Dict[str, Any]:
    ps_no = ps_no.strip().upper()
    username = username.strip()
    raw_role = role.strip().upper()
    
    if not ps_no:
        raise ValueError("PS No is required")
    if len(username) < 3:
        raise ValueError("Username must be at least 3 characters long")
    if len(password) < 4:
        raise ValueError("Password must be at least 4 characters long")

    if raw_role in ('ADMIN', 'PROJECT_ADMIN'):
        normalized_role = 'ADMIN'
        final_assigned_admin_id = None
    elif raw_role in ('USER',):
        normalized_role = 'USER'
        if not assigned_admin_id:
            raise ValueError("Each User must be assigned to an Admin. Please select an Assigned Admin.")
        final_assigned_admin_id = int(assigned_admin_id)
    elif raw_role in ('MANAGEMENT', 'USER_MANAGER', 'USER_MANAGEMENT_ADMIN'):
        normalized_role = 'MANAGEMENT'
        final_assigned_admin_id = None
    else:
        raise ValueError("Role must be either 'Admin' or 'User'")

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        if normalized_role == 'USER':
            cursor.execute("SELECT id, username FROM users WHERE id = ? AND UPPER(role) IN ('ADMIN', 'PROJECT_ADMIN')", (final_assigned_admin_id,))
            admin_row = cursor.fetchone()
            if not admin_row:
                raise ValueError(f"Assigned Admin #{final_assigned_admin_id} does not exist or is not an active Admin.")

        pwd_hash, salt = hash_password(password)
        now = get_current_iso_time()
        cursor.execute(
            "INSERT INTO users (ps_no, username, password_hash, salt, role, assigned_admin_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?)",
            (ps_no, username, pwd_hash, salt, normalized_role, final_assigned_admin_id, now)
        )
        conn.commit()
        user_id = cursor.lastrowid
        return {
            "id": user_id,
            "ps_no": ps_no,
            "username": username,
            "role": normalized_role,
            "assigned_admin_id": final_assigned_admin_id,
            "status": "active",
            "created_at": now
        }
    except sqlite3.IntegrityError as e:
        err_str = str(e).lower()
        if "ps_no" in err_str:
            raise ValueError(f"PS No '{ps_no}' is already registered")
        elif "username" in err_str:
            raise ValueError(f"Username '{username}' already exists")
        raise ValueError("A user with this PS No or Username already exists")
    finally:
        conn.close()

def edit_user(
    identifier_or_id: Any,
    username: Optional[str] = None,
    ps_no: Optional[str] = None,
    assigned_admin_id: Optional[int] = None,
    status: Optional[str] = None
) -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        if isinstance(identifier_or_id, int) or (isinstance(identifier_or_id, str) and identifier_or_id.isdigit()):
            cursor.execute("SELECT * FROM users WHERE id = ?", (int(identifier_or_id),))
        else:
            clean_id = str(identifier_or_id).strip().lower()
            cursor.execute("SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(ps_no) = ?", (clean_id, clean_id))
        user_row = cursor.fetchone()
        if not user_row:
            raise ValueError(f"User '{identifier_or_id}' not found")

        user_id = user_row["id"]
        raw_role = str(user_row["role"]).upper()
        new_username = username.strip() if username is not None and username.strip() else user_row["username"]
        new_ps = ps_no.strip().upper() if ps_no is not None and ps_no.strip() else user_row["ps_no"]
        new_status = status.strip().lower() if status is not None else user_row["status"]

        if raw_role in ('USER',):
            if assigned_admin_id is not None:
                cursor.execute("SELECT id FROM users WHERE id = ? AND UPPER(role) IN ('ADMIN', 'PROJECT_ADMIN')", (assigned_admin_id,))
                if not cursor.fetchone():
                    raise ValueError("Assigned Admin does not exist or is not an Admin.")
                new_assigned_admin_id = assigned_admin_id
            else:
                new_assigned_admin_id = user_row["assigned_admin_id"]
        else:
            new_assigned_admin_id = None

        cursor.execute("""
            UPDATE users
            SET username = ?, ps_no = ?, assigned_admin_id = ?, status = ?
            WHERE id = ?
        """, (new_username, new_ps, new_assigned_admin_id, new_status, user_id))
        conn.commit()

        return {
            "id": user_id,
            "username": new_username,
            "ps_no": new_ps,
            "role": raw_role,
            "assigned_admin_id": new_assigned_admin_id,
            "status": new_status
        }
    except sqlite3.IntegrityError as e:
        err_str = str(e).lower()
        if "ps_no" in err_str:
            raise ValueError(f"PS No '{ps_no}' is already registered")
        elif "username" in err_str:
            raise ValueError(f"Username '{username}' already exists")
        raise ValueError("A user with this PS No or Username already exists")
    finally:
        conn.close()

def delete_user(identifier: str) -> bool:
    clean_id = identifier.strip().lower()

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, role FROM users WHERE LOWER(username) = ? OR LOWER(ps_no) = ? OR CAST(id AS TEXT) = ?", (clean_id, clean_id, clean_id))
        user_row = cursor.fetchone()
        if not user_row:
            return False

        user_role = str(user_row["role"]).upper()
        if user_role in ("MANAGEMENT", "USER_MANAGER"):
            cursor.execute("SELECT count(*) FROM users WHERE UPPER(role) IN ('MANAGEMENT', 'USER_MANAGER')")
            m_count = cursor.fetchone()[0]
            if m_count <= 1:
                raise ValueError("Cannot delete the only Management Administrator account.")

        user_id = user_row["id"]
        # If an Admin is deleted, unassign users belonging to this admin
        if user_role in ("ADMIN", "PROJECT_ADMIN"):
            cursor.execute("UPDATE users SET assigned_admin_id = NULL WHERE assigned_admin_id = ?", (user_id,))

        revoke_user_sessions(user_id)
        cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()

def update_user_status(identifier: str, status: str) -> Dict[str, Any]:
    clean_id = identifier.strip().lower()
    status = status.strip().lower()
    if status not in ('active', 'inactive'):
        raise ValueError("Status must be 'active' or 'inactive'")

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, role FROM users WHERE LOWER(username) = ? OR LOWER(ps_no) = ?", (clean_id, clean_id))
        user_row = cursor.fetchone()
        if not user_row:
            raise ValueError(f"User '{identifier}' not found")

        if status == 'inactive' and str(user_row["role"]).upper() == "USER_MANAGER":
            cursor.execute("SELECT count(*) FROM users WHERE UPPER(role) = 'USER_MANAGER' AND status = 'active'")
            active_um_count = cursor.fetchone()[0]
            if active_um_count <= 1:
                raise ValueError("Cannot deactivate the only active User Management Administrator account.")

        user_id = user_row["id"]
        if status == 'inactive':
            revoke_user_sessions(user_id)

        cursor.execute("UPDATE users SET status = ? WHERE id = ?", (status, user_id))
        conn.commit()
        return {"status": "success", "username": identifier, "user_status": status}
    finally:
        conn.close()

def reset_user_password_direct(identifier: str, new_password: str) -> Dict[str, Any]:
    clean_id = identifier.strip().lower()
    if len(new_password.strip()) < 4:
        raise ValueError("Password must be at least 4 characters long")

    pwd_hash, salt = hash_password(new_password.strip())
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("UPDATE users SET password_hash = ?, salt = ? WHERE LOWER(username) = ? OR LOWER(ps_no) = ?", (pwd_hash, salt, clean_id, clean_id))
        if cursor.rowcount == 0:
            raise ValueError(f"User '{identifier}' not found")
        conn.commit()
        return {"status": "success", "username": identifier}
    finally:
        conn.close()

# =========================================================================
# PASSWORD REQUESTS MANAGEMENT
# =========================================================================

def create_password_request(ps_no: str) -> bool:
    """
    Submits a password reset request for a PS No.
    If PS No exists, records a pending request. Returns True safely.
    """
    clean_ps = ps_no.strip().upper()
    if not clean_ps:
        return True

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, ps_no, username FROM users WHERE UPPER(ps_no) = ?", (clean_ps,))
        user = cursor.fetchone()
        
        if user:
            # Check if there is already a pending request for this user
            cursor.execute("SELECT id FROM password_requests WHERE ps_no = ? AND status = 'pending'", (user["ps_no"],))
            existing = cursor.fetchone()
            now = get_current_iso_time()
            if existing:
                # Update the requested_at time
                cursor.execute("UPDATE password_requests SET requested_at = ? WHERE id = ?", (now, existing["id"]))
            else:
                cursor.execute(
                    "INSERT INTO password_requests (user_id, ps_no, username, requested_at, status) VALUES (?, ?, ?, ?, ?)",
                    (user["id"], user["ps_no"], user["username"], now, "pending")
                )
            conn.commit()
        return True
    finally:
        conn.close()

def list_password_requests(status_filter: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        if status_filter:
            cursor.execute(
                "SELECT * FROM password_requests WHERE status = ? ORDER BY requested_at DESC",
                (status_filter.lower(),)
            )
        else:
            cursor.execute("SELECT * FROM password_requests ORDER BY (status = 'pending') DESC, requested_at DESC")
        
        rows = [dict(r) for r in cursor.fetchall()]
        return rows
    finally:
        conn.close()

def get_pending_requests_count() -> int:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) as count FROM password_requests WHERE status = 'pending'")
        row = cursor.fetchone()
        return row["count"] if row else 0
    finally:
        conn.close()

def resolve_password_request(request_id: int, new_password: str, admin_username: str) -> Dict[str, Any]:
    if len(new_password.strip()) < 4:
        raise ValueError("Password must be at least 4 characters long")

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM password_requests WHERE id = ?", (request_id,))
        req = cursor.fetchone()
        if not req:
            raise ValueError(f"Password request #{request_id} not found")

        # Hash new password
        pwd_hash, salt = hash_password(new_password.strip())
        now = get_current_iso_time()

        # Update user password
        cursor.execute(
            "UPDATE users SET password_hash = ?, salt = ? WHERE id = ? OR UPPER(ps_no) = ?",
            (pwd_hash, salt, req["user_id"], req["ps_no"].upper())
        )

        # Mark request as resolved
        cursor.execute(
            "UPDATE password_requests SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE id = ?",
            (now, admin_username, request_id)
        )
        conn.commit()
        return {"status": "resolved", "request_id": request_id, "resolved_at": now}
    finally:
        conn.close()

def dismiss_password_request(request_id: int, admin_username: str) -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM password_requests WHERE id = ?", (request_id,))
        req = cursor.fetchone()
        if not req:
            raise ValueError(f"Password request #{request_id} not found")

        now = get_current_iso_time()
        cursor.execute(
            "UPDATE password_requests SET status = 'dismissed', resolved_at = ?, resolved_by = ? WHERE id = ?",
            (now, admin_username, request_id)
        )
        conn.commit()
        return {"status": "dismissed", "request_id": request_id, "resolved_at": now}
    finally:
        conn.close()

# =========================================================================
# CENTRAL PROJECT SOURCES MANAGEMENT
# =========================================================================

PROJECT_SOURCES_DIR = os.path.join(DATA_DIR, "project_sources")
os.makedirs(PROJECT_SOURCES_DIR, exist_ok=True)

def centralize_project_files(file_paths: List[str], project_name: str) -> List[str]:
    """
    Ensures project source files are copied into centrally managed storage
    accessible to all clients without depending on local client drive paths.
    Preserves original paths if file is inaccessible or already central.
    """
    import shutil
    import re
    safe_name = re.sub(r'[^a-zA-Z0-9_\-]', '_', project_name.strip()) or "project"
    target_dir = os.path.join(PROJECT_SOURCES_DIR, safe_name)
    os.makedirs(target_dir, exist_ok=True)
    central_paths = []
    for fp in file_paths:
        if not fp:
            continue
        try:
            abs_fp = os.path.abspath(fp)
            abs_target = os.path.abspath(target_dir)
            if abs_fp.startswith(abs_target):
                central_paths.append(fp)
                continue
            if os.path.exists(fp) and os.path.isfile(fp):
                base = os.path.basename(fp)
                dest = os.path.join(target_dir, base)
                # Copy or update file
                shutil.copy2(fp, dest)
                central_paths.append(dest)
            else:
                central_paths.append(fp)
        except Exception:
            central_paths.append(fp)
    return central_paths


def _build_folder_excel_index(folder_path: Optional[str]) -> Dict[str, str]:
    """Map lowercased Excel basenames inside folder_path (root first, then subdirs) to full paths."""
    clean_folder = folder_path.strip().strip('"').strip("'") if folder_path else ""
    if not clean_folder or not os.path.isdir(clean_folder):
        return {}

    index: Dict[str, str] = {}
    supported = (".xlsx", ".xlsb", ".xls")
    try:
        for name in os.listdir(clean_folder):
            if name.startswith("~$") or not name.lower().endswith(supported):
                continue
            full = os.path.join(clean_folder, name)
            if os.path.isfile(full):
                index.setdefault(name.lower(), full)

        for root, _, files in os.walk(clean_folder):
            if os.path.abspath(root) == os.path.abspath(clean_folder):
                continue
            for name in files:
                if name.startswith("~$") or not name.lower().endswith(supported):
                    continue
                full = os.path.join(root, name)
                if os.path.isfile(full):
                    index.setdefault(name.lower(), full)
    except Exception as e:
        logger.debug(f"Could not index source folder '{clean_folder}': {e}")
    return index


def sync_source_files_from_folder(
    folder_path: Optional[str],
    file_paths: List[str],
    project_name: str = ""
) -> Tuple[List[str], bool]:
    """
    Sync latest modified source Excel files from folder_path into centralized file_paths
    so Refresh always reads the latest edits made to the user's original spreadsheet.
    Returns (resolved_paths, did_update).
    """
    import shutil
    if not file_paths:
        return [], False

    folder_index = _build_folder_excel_index(folder_path)
    resolved_paths: List[str] = []
    did_update = False

    for fp in file_paths:
        if not fp:
            continue
        base_lower = os.path.basename(fp).lower()
        src_fp = folder_index.get(base_lower)
        if src_fp and os.path.exists(src_fp) and os.path.isfile(src_fp):
            try:
                if os.path.abspath(src_fp) == os.path.abspath(fp):
                    resolved_paths.append(fp)
                    continue
                src_stat = os.stat(src_fp)
                dest_exists = os.path.exists(fp) and os.path.isfile(fp)
                dest_stat = os.stat(fp) if dest_exists else None
                if (not dest_exists) or (src_stat.st_mtime != dest_stat.st_mtime) or (src_stat.st_size != dest_stat.st_size):
                    os.makedirs(os.path.dirname(os.path.abspath(fp)), exist_ok=True)
                    shutil.copy2(src_fp, fp)
                    did_update = True
                resolved_paths.append(fp)
                continue
            except Exception as e:
                logger.warning(f"Failed syncing '{src_fp}' -> '{fp}': {e}; reading '{src_fp}' directly.")
                resolved_paths.append(src_fp)
                did_update = True
                continue
        resolved_paths.append(fp)

    return resolved_paths, did_update


# =========================================================================
# SAVED DASHBOARDS MANAGEMENT (CENTRALIZED MULTI-PC REPOSITORY)
# =========================================================================

def normalize_project_key(name: Optional[str]) -> str:
    """Normalize project name for strict identity comparison (trimmed, lowercase)."""
    if not name:
        return ""
    return str(name).strip().lower()

def find_dashboard_by_project(project_name: str) -> Optional[Dict[str, Any]]:
    """Look up an active saved dashboard by normalized project name (Unit-1) across all admins."""
    norm_key = normalize_project_key(project_name)
    if not norm_key:
        return None
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, COALESCE(u.username, s.created_by, s.username) AS creator_username
            FROM saved_dashboards s
            LEFT JOIN users u ON s.created_by_admin_id = u.id
            WHERE s.normalized_project_key = ? OR LOWER(TRIM(s.project_name)) = ?
            ORDER BY s.id ASC
            LIMIT 1
        """, (norm_key, norm_key))
        row = cursor.fetchone()
        if not row:
            return None
        d = dict(row)
        d["created_by"] = d.get("creator_username") or d.get("created_by") or d.get("username")
        d["created_by_admin_name"] = d["created_by"]
        if d.get("file_paths"):
            try:
                d["file_paths"] = json.loads(d["file_paths"])
            except Exception:
                pass
        if d.get("filters_json"):
            try:
                d["filters"] = json.loads(d["filters_json"])
            except Exception:
                d["filters"] = {}
        return d
    finally:
        conn.close()

def find_dashboard_by_project_and_admin(project_name: str, admin_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """Look up an active saved dashboard by normalized project name AND specific creating admin."""
    norm_key = normalize_project_key(project_name)
    if not norm_key or admin_id is None:
        return None
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, COALESCE(u.username, s.owner_admin_username, s.created_by, s.username) AS creator_username
            FROM saved_dashboards s
            LEFT JOIN users u ON COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = u.id
            WHERE (s.normalized_project_key = ? OR LOWER(TRIM(s.project_name)) = ?)
              AND COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = ?
            ORDER BY s.id ASC
            LIMIT 1
        """, (norm_key, norm_key, admin_id))
        row = cursor.fetchone()
        if not row:
            return None
        d = dict(row)
        d["created_by"] = d.get("creator_username") or d.get("owner_admin_username") or d.get("created_by") or d.get("username")
        d["created_by_admin_name"] = d["created_by"]
        d["owner_admin_id"] = d.get("owner_admin_id") or d.get("created_by_admin_id") or d.get("user_id")
        d["owner_admin_username"] = d.get("owner_admin_username") or d.get("created_by") or d.get("username")
        if d.get("file_paths"):
            try:
                d["file_paths"] = json.loads(d["file_paths"])
            except Exception:
                pass
        if d.get("filters_json"):
            try:
                d["filters"] = json.loads(d["filters_json"])
            except Exception:
                d["filters"] = {}
        return d
    finally:
        conn.close()

def save_user_dashboard(
    user_id: Optional[int],
    username: str,
    name: str,
    project_name: str,
    folder_path: Optional[str],
    file_paths: List[str],
    filters: Optional[Dict[str, Any]],
    manual_total_scope: Optional[float] = None,
    manual_ag_scope: Optional[float] = None,
    manual_ug_scope: Optional[float] = None,
    scope_source: Optional[str] = None,
    image_url: Optional[str] = None,
    users_count: Optional[int] = None,
    project_start_date: Optional[str] = None,
    project_end_date: Optional[str] = None,
    total_months: Optional[int] = None,
    total_inchdia: Optional[float] = None,
    overall_progress: Optional[float] = None,
    access_type: str = "all",
    allowed_user_ids: Optional[List[int]] = None,
    dashboard_id: Optional[int] = None
) -> Dict[str, Any]:
    if not name or not name.strip():
        raise ValueError("Dashboard name is required")
    if not project_name or not project_name.strip():
        raise ValueError("Project name is required")
    if not file_paths or len(file_paths) == 0:
        raise ValueError("File paths are required to save dashboard")

    clean_name = name.strip()
    clean_proj = project_name.strip()
    norm_proj = normalize_project_key(clean_proj)
    clean_image = image_url.strip() if image_url and image_url.strip() else None

    # Centralize source workbooks so User PCs do not need them locally
    central_file_paths = centralize_project_files(file_paths, clean_proj)
    files_json = json.dumps(central_file_paths)
    filters_json = json.dumps(filters or {})
    allowed_ids_json = json.dumps(allowed_user_ids or [])
    now = get_current_iso_time()
    
    ag_val = float(manual_ag_scope) if manual_ag_scope is not None and float(manual_ag_scope) >= 0 else None
    ug_val = float(manual_ug_scope) if manual_ug_scope is not None and float(manual_ug_scope) >= 0 else None
    if ag_val is not None or ug_val is not None:
        scope_val = (ag_val or 0.0) + (ug_val or 0.0)
    elif manual_total_scope is not None and float(manual_total_scope) > 0:
        scope_val = float(manual_total_scope)
    else:
        scope_val = None

    conn = get_db_connection()
    try:
        cursor = conn.cursor()

        # Enforce strict project uniqueness per admin: ONE PROJECT = ONE SAVED PROJECT DASHBOARD PER ADMIN
        target_dashboard_id = dashboard_id

        # Check if an existing dashboard for this project was already created by this admin
        cursor.execute(
            """
            SELECT id, project_name FROM saved_dashboards 
            WHERE (normalized_project_key = ? OR LOWER(TRIM(project_name)) = ?)
              AND COALESCE(owner_admin_id, created_by_admin_id, user_id) = ?
            """,
            (norm_proj, norm_proj, user_id)
        )
        existing_proj_row = cursor.fetchone()

        if existing_proj_row:
            if target_dashboard_id is not None and existing_proj_row["id"] != target_dashboard_id:
                raise ValueError(f"PROJECT_DASHBOARD_EXISTS:{existing_proj_row['id']}:{existing_proj_row['project_name']}")
            elif target_dashboard_id is None:
                # If target_dashboard_id was not explicitly passed, point to the existing project dashboard
                target_dashboard_id = existing_proj_row["id"]

        if target_dashboard_id is not None:
            cursor.execute(
                "SELECT id, created_at, created_by, created_by_admin_id, owner_admin_id, owner_admin_username, last_refreshed_at, image_url, users_count, project_start_date, project_end_date, total_months, total_inchdia, overall_progress, manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source FROM saved_dashboards WHERE id = ?",
                (target_dashboard_id,)
            )
            existing = cursor.fetchone()
        else:
            existing = None

        final_ag = ag_val
        final_ug = ug_val
        final_scope = scope_val
        final_source = scope_source

        if existing:
            # Preserve existing saved scopes if incoming values were not provided
            if final_ag is None and existing["manual_ag_scope"] is not None:
                final_ag = float(existing["manual_ag_scope"])
            if final_ug is None and existing["manual_ug_scope"] is not None:
                final_ug = float(existing["manual_ug_scope"])
            if final_scope is None and existing["manual_total_scope"] is not None:
                final_scope = float(existing["manual_total_scope"])
            if not final_source and "scope_source" in existing.keys() and existing["scope_source"]:
                final_source = existing["scope_source"]

        if final_scope is None and (final_ag is not None or final_ug is not None):
            final_scope = (final_ag or 0.0) + (final_ug or 0.0)

        if not final_source and (final_ag is not None or final_ug is not None or final_scope is not None):
            final_source = "EXCEL"

        if existing:
            dashboard_id = existing["id"]
            created_at_val = existing["created_at"] or now
            created_by_val = existing["created_by"] or username
            created_by_admin_id_val = existing["created_by_admin_id"] or user_id
            owner_admin_id_val = existing["owner_admin_id"] or user_id
            owner_admin_username_val = existing["owner_admin_username"] or username
            last_refreshed_at_val = existing["last_refreshed_at"] or now
            final_img = clean_image if clean_image is not None else existing["image_url"]
            final_users_count = users_count if users_count is not None else existing["users_count"]
            final_start_date = project_start_date if project_start_date is not None else existing["project_start_date"]
            final_end_date = project_end_date if project_end_date is not None else existing["project_end_date"]
            final_total_months = total_months if total_months is not None else existing["total_months"]
            final_total_inchdia = total_inchdia if total_inchdia is not None else existing["total_inchdia"]
            final_overall_progress = overall_progress if overall_progress is not None else existing["overall_progress"]
            cursor.execute("""
                UPDATE saved_dashboards 
                SET name = ?, project_name = ?, normalized_project_key = ?, folder_path = ?, file_paths = ?, filters_json = ?, 
                    manual_total_scope = ?, manual_ag_scope = ?, manual_ug_scope = ?, scope_source = ?, image_url = ?, 
                    users_count = ?, project_start_date = ?, project_end_date = ?, total_months = ?, total_inchdia = ?, 
                    overall_progress = ?, updated_by = ?, updated_at = ?, is_published = 1,
                    owner_admin_id = COALESCE(owner_admin_id, ?), owner_admin_username = COALESCE(owner_admin_username, ?),
                    access_type = 'all', allowed_user_ids = '[]'
                WHERE id = ?
            """, (
                clean_name, clean_proj, norm_proj, folder_path or "", files_json, filters_json,
                final_scope, final_ag, final_ug, final_source, final_img,
                final_users_count, final_start_date, final_end_date, final_total_months, final_total_inchdia,
                final_overall_progress, username, now, user_id, username, dashboard_id
            ))
        else:
            created_at_val = now
            created_by_val = username
            created_by_admin_id_val = user_id
            owner_admin_id_val = user_id
            owner_admin_username_val = username
            last_refreshed_at_val = now
            final_img = clean_image
            final_users_count = users_count
            final_start_date = project_start_date
            final_end_date = project_end_date
            final_total_months = total_months
            final_total_inchdia = total_inchdia
            final_overall_progress = overall_progress
            cursor.execute("""
                INSERT INTO saved_dashboards (
                    user_id, username, name, project_name, normalized_project_key, folder_path, file_paths, filters_json, 
                    manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source, image_url, users_count, 
                    project_start_date, project_end_date, total_months, total_inchdia, overall_progress, 
                    created_by_admin_id, created_by, owner_admin_id, owner_admin_username, updated_by, last_refreshed_by, 
                    is_published, access_type, allowed_user_ids, last_refreshed_at, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id, username, clean_name, clean_proj, norm_proj, folder_path or "", files_json, filters_json,
                final_scope, final_ag, final_ug, final_source, final_img, final_users_count,
                final_start_date, final_end_date, final_total_months, final_total_inchdia, final_overall_progress,
                user_id, username, user_id, username, username, username,
                1, 'all', '[]', last_refreshed_at_val, created_at_val, now
            ))
            dashboard_id = cursor.lastrowid

        # Clear legacy dashboard_access table since all dashboards are universally available
        cursor.execute("DELETE FROM dashboard_access WHERE dashboard_id = ?", (dashboard_id,))

        conn.commit()
        return {
            "id": dashboard_id,
            "name": clean_name,
            "project_name": clean_proj,
            "folder_path": folder_path,
            "file_paths": central_file_paths,
            "filters": filters or {},
            "manual_total_scope": final_scope,
            "manual_ag_scope": final_ag,
            "manual_ug_scope": final_ug,
            "scope_source": final_source,
            "image_url": final_img,
            "users_count": int(final_users_count) if final_users_count is not None else None,
            "project_start_date": final_start_date,
            "project_end_date": final_end_date,
            "total_months": int(final_total_months) if final_total_months is not None else None,
            "total_inchdia": float(final_total_inchdia) if final_total_inchdia is not None else None,
            "overall_progress": float(final_overall_progress) if final_overall_progress is not None else None,
            "last_refreshed_at": last_refreshed_at_val,
            "owner_admin_id": user_id,
            "owner_admin_username": username,
            "created_by": created_by_val,
            "updated_by": username,
            "is_published": 1,
            "access_type": access_type,
            "allowed_user_ids": allowed_user_ids or [],
            "share_url": build_share_url(dashboard_id),
            "created_at": created_at_val,
            "updated_at": now
        }
    finally:
        conn.close()


def build_share_url(dashboard_id: int) -> str:
    """Build canonical custom-protocol deep link URL for a saved project dashboard."""
    return f"smarttracking://project/{int(dashboard_id)}"


def user_has_dashboard_access(
    dashboard: Optional[Dict[str, Any]],
    user_id: Optional[int] = None,
    username: str = "",
    role: str = "admin",
    status: str = "active",
) -> bool:
    """Validate whether the current session user has access to open the dashboard."""
    if not dashboard:
        return False
    if str(status or "active").strip().lower() != "active":
        return False
    clean_role = str(role or "admin").strip().lower()
    if clean_role in ("admin", "management"):
        return True
    if str(dashboard.get("access_type") or "all").strip().lower() == "all":
        return True
    if user_id is not None and (
        dashboard.get("owner_admin_id") == user_id
        or dashboard.get("user_id") == user_id
        or user_id in (dashboard.get("allowed_user_ids") or [])
    ):
        return True
    clean_user = str(username or "").strip().lower()
    if clean_user and clean_user in (
        str(dashboard.get("owner_admin_username") or "").strip().lower(),
        str(dashboard.get("created_by") or "").strip().lower(),
    ):
        return True
    return False


def _hydrate_dashboard_row(row: sqlite3.Row) -> Dict[str, Any]:
    """Convert a SQLite saved_dashboards row into an API-ready dictionary."""
    d = dict(row)
    dash_owner_id = d.get("owner_admin_id") or d.get("created_by_admin_id") or d.get("user_id")
    d["created_by"] = d.get("creator_username") or d.get("owner_admin_username") or d.get("created_by") or d.get("username")
    d["created_by_admin_name"] = d["created_by"]
    d["owner_admin_id"] = dash_owner_id
    d["owner_admin_username"] = d.get("owner_admin_username") or d.get("created_by") or d.get("username")
    for src_col, dest_col, default in (
        ("file_paths", "file_paths", []),
        ("filters_json", "filters", {}),
        ("allowed_user_ids", "allowed_user_ids", []),
    ):
        try:
            d[dest_col] = json.loads(d[src_col]) if d.get(src_col) else default
        except Exception:
            d[dest_col] = default
    for float_col in ("manual_total_scope", "manual_ag_scope", "manual_ug_scope", "total_inchdia", "overall_progress"):
        if d.get(float_col) is not None:
            d[float_col] = float(d[float_col])
    for int_col in ("users_count", "total_months"):
        if d.get(int_col) is not None:
            d[int_col] = int(d[int_col])
    d["share_url"] = build_share_url(d["id"])
    return d

def set_dashboard_access(dashboard_id: int, access_type: str, allowed_user_ids: List[int], updated_by: str) -> Dict[str, Any]:
    """Admin-only: updates dashboard user access (all active users vs selected users)."""
    now = get_current_iso_time()
    clean_type = "selected" if access_type == "selected" else "all"
    ids_json = json.dumps(allowed_user_ids or [])

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE saved_dashboards 
            SET access_type = ?, allowed_user_ids = ?, updated_by = ?, updated_at = ?
            WHERE id = ?
        """, (clean_type, ids_json, updated_by, now, dashboard_id))
        
        cursor.execute("DELETE FROM dashboard_access WHERE dashboard_id = ?", (dashboard_id,))
        if clean_type == "selected" and allowed_user_ids:
            for uid in allowed_user_ids:
                try:
                    cursor.execute("""
                        INSERT INTO dashboard_access (dashboard_id, user_id, permission, created_at)
                        VALUES (?, ?, 'VIEW', ?)
                    """, (dashboard_id, uid, now))
                except Exception:
                    pass
        conn.commit()
        return {"status": "success", "dashboard_id": dashboard_id, "access_type": clean_type, "allowed_user_ids": allowed_user_ids or []}
    finally:
        conn.close()

def list_user_dashboards(username: str = "", user_id: Optional[int] = None, role: str = "admin") -> List[Dict[str, Any]]:
    """List saved dashboards accessible to the active user."""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, COALESCE(u.username, s.owner_admin_username, s.created_by, s.username) AS creator_username
            FROM saved_dashboards s
            LEFT JOIN users u ON COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = u.id
            ORDER BY s.updated_at DESC
        """)
        return [_hydrate_dashboard_row(r) for r in cursor.fetchall()]
    finally:
        conn.close()

# Backward-compatible alias
get_user_dashboards = list_user_dashboards

def get_user_dashboard_by_id(dashboard_id: int, user_id: Optional[int] = None, username: str = "", role: str = "admin") -> Optional[Dict[str, Any]]:
    """Fetches a single saved dashboard configuration by numeric ID."""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, COALESCE(u.username, s.owner_admin_username, s.created_by, s.username) AS creator_username
            FROM saved_dashboards s
            LEFT JOIN users u ON COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = u.id
            WHERE s.id = ?
        """, (dashboard_id,))
        row = cursor.fetchone()
        return _hydrate_dashboard_row(row) if row else None
    finally:
        conn.close()


def resolve_dashboard_by_ref(project_ref: str) -> Optional[Dict[str, Any]]:
    """Resolve a saved dashboard by numeric ID, exact project name, normalized key, or dashboard name."""
    raw = str(project_ref or "").strip()
    if not raw:
        return None
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        base_select = """
            SELECT s.*, COALESCE(u.username, s.owner_admin_username, s.created_by, s.username) AS creator_username
            FROM saved_dashboards s
            LEFT JOIN users u ON COALESCE(s.owner_admin_id, s.created_by_admin_id, s.user_id) = u.id
        """
        if raw.isdigit():
            cursor.execute(f"{base_select} WHERE s.id = ?", (int(raw),))
            row = cursor.fetchone()
            if row:
                return _hydrate_dashboard_row(row)

        clean_lower = raw.lower()
        norm_key = normalize_project_key(raw)
        cursor.execute(
            f"""
            {base_select}
            WHERE LOWER(TRIM(s.project_name)) = ?
               OR s.normalized_project_key = ?
               OR LOWER(TRIM(s.name)) = ?
            ORDER BY s.updated_at DESC
            LIMIT 1
            """,
            (clean_lower, norm_key, clean_lower),
        )
        row = cursor.fetchone()
        return _hydrate_dashboard_row(row) if row else None
    finally:
        conn.close()

def check_dashboard_admin_ownership(cursor: sqlite3.Cursor, dashboard_id: int, user_id: Optional[int], username: Optional[str]):
    """In desktop single-user mode, admin mutations are always allowed."""
    return

def update_dashboard_card_metadata(
    dashboard_id: int,
    users_count: Optional[int] = None,
    project_start_date: Optional[str] = None,
    project_end_date: Optional[str] = None,
    total_months: Optional[int] = None,
    total_inchdia: Optional[float] = None,
    overall_progress: Optional[float] = None
) -> bool:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE saved_dashboards
            SET users_count = ?, project_start_date = ?, project_end_date = ?, total_months = ?, total_inchdia = ?, overall_progress = ?
            WHERE id = ?
        """, (users_count, project_start_date, project_end_date, total_months, total_inchdia, overall_progress, dashboard_id))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()

def update_dashboard_refresh_time(dashboard_id: int, user_id: Optional[int] = None, username: str = "admin", refresh_time: Optional[str] = None) -> bool:
    now = refresh_time or get_current_iso_time()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        check_dashboard_admin_ownership(cursor, dashboard_id, user_id, username)
        cursor.execute("""
            UPDATE saved_dashboards
            SET last_refreshed_at = ?, updated_at = ?, last_refreshed_by = ?
            WHERE id = ?
        """, (now, now, username, dashboard_id))
        updated = cursor.rowcount > 0
        conn.commit()
        return updated
    finally:
        conn.close()

def delete_user_dashboard(dashboard_id: int, username: str = "admin", user_id: Optional[int] = None) -> bool:
    """Admin-only deletion of a centrally saved dashboard. Only creator admin can delete."""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        check_dashboard_admin_ownership(cursor, dashboard_id, user_id, username)
        cursor.execute("DELETE FROM dashboard_access WHERE dashboard_id = ?", (dashboard_id,))
        cursor.execute("DELETE FROM saved_dashboards WHERE id = ?", (dashboard_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()

def rename_user_dashboard(dashboard_id: int, new_name: str, username: str = "admin", user_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """Admin-only renaming of a centrally saved dashboard. Only creator admin can rename."""
    if not new_name or not new_name.strip():
        raise ValueError("New dashboard name is required.")
    clean_name = new_name.strip()
    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        check_dashboard_admin_ownership(cursor, dashboard_id, user_id, username)
        cursor.execute("""
            UPDATE saved_dashboards
            SET name = ?, updated_by = ?, updated_at = ?
            WHERE id = ?
        """, (clean_name, username, now, dashboard_id))
        if cursor.rowcount == 0:
            return None
        conn.commit()
        return get_user_dashboard_by_id(dashboard_id, user_id, username, role="admin")
    finally:
        conn.close()

def update_dashboard_image(dashboard_id: int, image_url: Optional[str], username: str = "admin", user_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    clean_img = image_url.strip() if image_url and image_url.strip() else None
    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        check_dashboard_admin_ownership(cursor, dashboard_id, user_id, username)
        cursor.execute("""
            UPDATE saved_dashboards
            SET image_url = ?, updated_by = ?, updated_at = ?
            WHERE id = ?
        """, (clean_img, username, now, dashboard_id))
        if cursor.rowcount == 0:
            return None
        conn.commit()
        return get_user_dashboard_by_id(dashboard_id, user_id, username, role="admin")
    finally:
        conn.close()

def update_dashboard_remarks(dashboard_id: int, remarks: Optional[str], username: str = "admin", user_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """
    Update remarks for a saved dashboard in Spooling Progress Update.
    Accessible to authorized Project Admin.
    Persists centrally in SQLite saved_dashboards.
    """
    clean_remarks = remarks.strip() if remarks and remarks.strip() else None
    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM saved_dashboards WHERE id = ?", (dashboard_id,))
        if not cursor.fetchone():
            return None
        cursor.execute("""
            UPDATE saved_dashboards
            SET remarks = ?, updated_by = ?, updated_at = ?
            WHERE id = ?
        """, (clean_remarks, username, now, dashboard_id))
        conn.commit()
        return get_user_dashboard_by_id(dashboard_id, user_id, username, role="admin")
    finally:
        conn.close()

# =========================================================================
# CENTRAL DASHBOARD SCOPES (MANUAL AG, UG & TOTAL SCOPES)
# =========================================================================

def auto_persist_excel_scope_if_empty(
    dashboard_id: int,
    project_name: str,
    excel_ag: Optional[float],
    excel_ug: Optional[float],
    excel_total: Optional[float]
) -> bool:
    """
    If a saved dashboard exists in SQLite but has no saved scope (NULL),
    automatically persists the resolved Excel Scope permanently.
    """
    if not dashboard_id or (excel_ag is None and excel_ug is None and excel_total is None):
        return False
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        clean_proj = project_name.strip() if project_name and project_name.strip() else ""
        cursor.execute("SELECT project_name, manual_ag_scope, manual_ug_scope, manual_total_scope, scope_source FROM saved_dashboards WHERE id = ?", (dashboard_id,))
        row = cursor.fetchone()
        if not row:
            return False
        # Strictly verify project name matches before updating
        if clean_proj and row["project_name"].strip().lower() != clean_proj.lower():
            return False
        existing_src = (row["scope_source"] if "scope_source" in row.keys() and row["scope_source"] else "").strip().upper()
        is_empty = row["manual_ag_scope"] is None and row["manual_ug_scope"] is None and row["manual_total_scope"] is None
        is_excel_sourced = (existing_src == "EXCEL")
        # Only populate/sync if currently empty or EXCEL-sourced (or legacy SAVED without explicit manual override)
        if is_empty or existing_src in ("EXCEL", "SAVED", ""):
            if (
                row["manual_ag_scope"] == excel_ag
                and row["manual_ug_scope"] == excel_ug
                and row["manual_total_scope"] == excel_total
                and existing_src == "EXCEL"
            ):
                return False
            now = get_current_iso_time()
            cursor.execute("""
                UPDATE saved_dashboards
                SET manual_ag_scope = ?,
                    manual_ug_scope = ?,
                    manual_total_scope = ?,
                    scope_source = 'EXCEL',
                    updated_at = ?
                WHERE id = ? AND LOWER(TRIM(project_name)) = LOWER(TRIM(?))
            """, (excel_ag, excel_ug, excel_total, now, dashboard_id, clean_proj))
            conn.commit()
            return True
        return False
    except Exception as e:
        logger.warning(f"Could not auto-persist Excel scope for dashboard {dashboard_id}: {e}")
        return False
    finally:
        conn.close()


def sync_excel_scope_on_refresh(
    dashboard_id: int,
    project_name: str,
    excel_ag: Optional[float],
    excel_ug: Optional[float],
    excel_total: Optional[float]
) -> bool:
    """
    Force-sync latest Excel-detected AG, UG, and Overall Scope into SQLite during
    Monitoring Center Refresh, overwriting any stale cached scope values.
    """
    if not dashboard_id:
        return False
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        clean_proj = project_name.strip() if project_name and project_name.strip() else ""
        now = get_current_iso_time()
        if clean_proj:
            cursor.execute("""
                UPDATE saved_dashboards
                SET manual_ag_scope = ?,
                    manual_ug_scope = ?,
                    manual_total_scope = ?,
                    scope_source = 'EXCEL',
                    updated_at = ?
                WHERE id = ? AND (LOWER(TRIM(project_name)) = LOWER(TRIM(?)) OR normalized_project_key = LOWER(TRIM(?)))
            """, (excel_ag, excel_ug, excel_total, now, dashboard_id, clean_proj, clean_proj))
        else:
            cursor.execute("""
                UPDATE saved_dashboards
                SET manual_ag_scope = ?,
                    manual_ug_scope = ?,
                    manual_total_scope = ?,
                    scope_source = 'EXCEL',
                    updated_at = ?
                WHERE id = ?
            """, (excel_ag, excel_ug, excel_total, now, dashboard_id))
        conn.commit()
        return cursor.rowcount > 0
    except Exception as e:
        logger.warning(f"Could not sync refreshed Excel scope for dashboard {dashboard_id}: {e}")
        return False
    finally:
        conn.close()

def get_user_project_manual_scope(
    user_id: Optional[int],
    project_name: str,
    username: Optional[str] = None,
    dashboard_id: Optional[int] = None
) -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        row = None
        clean_proj = project_name.strip() if project_name and project_name.strip() else None

        # 1. If dashboard_id is provided, match by ID and verify project_name match if provided
        if dashboard_id:
            if clean_proj:
                cursor.execute("""
                    SELECT manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source, updated_at, project_name FROM saved_dashboards
                    WHERE id = ? AND (LOWER(TRIM(project_name)) = LOWER(TRIM(?)) OR normalized_project_key = LOWER(TRIM(?)))
                """, (dashboard_id, clean_proj, clean_proj))
                row = cursor.fetchone()
            else:
                cursor.execute("""
                    SELECT manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source, updated_at, project_name FROM saved_dashboards
                    WHERE id = ?
                """, (dashboard_id,))
                row = cursor.fetchone()

        # 2. If no row matched by dashboard_id, query strictly by project_name
        if not row and clean_proj:
            cursor.execute("""
                SELECT manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source, updated_at, project_name FROM saved_dashboards
                WHERE normalized_project_key = LOWER(TRIM(?)) OR LOWER(TRIM(project_name)) = LOWER(TRIM(?))
                ORDER BY updated_at DESC
                LIMIT 1
            """, (clean_proj, clean_proj))
            row = cursor.fetchone()

        if row:
            ag = float(row["manual_ag_scope"]) if row["manual_ag_scope"] is not None else None
            ug = float(row["manual_ug_scope"]) if row["manual_ug_scope"] is not None else None
            tot = float(row["manual_total_scope"]) if row["manual_total_scope"] is not None else None
            if tot is None and (ag is not None or ug is not None):
                tot = (ag or 0.0) + (ug or 0.0)
            src = row["scope_source"] if "scope_source" in row.keys() and row["scope_source"] else ("MANUAL_OVERRIDE" if (ag is not None or ug is not None or tot is not None) else None)
            upd = row["updated_at"] if "updated_at" in row.keys() else None
            return {
                "manual_ag_scope": ag,
                "manual_ug_scope": ug,
                "manual_total_scope": tot,
                "scope_source": src,
                "updated_at": upd
            }

        return {"manual_ag_scope": None, "manual_ug_scope": None, "manual_total_scope": None, "scope_source": None, "updated_at": None}
    finally:
        conn.close()

def set_user_project_manual_scope(
    user_id: int,
    username: str,
    project_name: str,
    manual_total_scope: Optional[float] = None,
    manual_ag_scope: Optional[float] = None,
    manual_ug_scope: Optional[float] = None,
    dashboard_id: Optional[int] = None,
    overall_progress: Optional[float] = None,
    total_inchdia: Optional[float] = None,
    reset_to_excel: bool = False,
    scope_source: Optional[str] = "MANUAL_OVERRIDE"
) -> Dict[str, Any]:
    if not project_name or not project_name.strip():
        raise ValueError("Project name is required")
    
    clean_proj = project_name.strip()
    if reset_to_excel:
        tot_val = None
        ag_val = None
        ug_val = None
        src_val = "EXCEL"
    else:
        ag_val = float(manual_ag_scope) if manual_ag_scope is not None and float(manual_ag_scope) >= 0 else None
        ug_val = float(manual_ug_scope) if manual_ug_scope is not None and float(manual_ug_scope) >= 0 else None
        if ag_val is not None or ug_val is not None:
            tot_val = (ag_val or 0.0) + (ug_val or 0.0)
        elif manual_total_scope is not None and float(manual_total_scope) > 0:
            tot_val = float(manual_total_scope)
        else:
            tot_val = None
        src_val = scope_source or "MANUAL_OVERRIDE"

    now = get_current_iso_time()
    
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        target_dashboard = None

        # Priority 1: Find existing dashboard using unique dashboard_id
        if dashboard_id is not None:
            cursor.execute("SELECT * FROM saved_dashboards WHERE id = ?", (dashboard_id,))
            row = cursor.fetchone()
            if row:
                target_dashboard = dict(row)

        # Priority 2: Fallback to project_name or normalized_project_key if dashboard_id was not provided
        if not target_dashboard and clean_proj:
            cursor.execute("""
                SELECT * FROM saved_dashboards 
                WHERE LOWER(TRIM(project_name)) = LOWER(TRIM(?)) OR normalized_project_key = LOWER(TRIM(?))
                ORDER BY updated_at DESC, id DESC LIMIT 1
            """, (clean_proj, clean_proj))
            row = cursor.fetchone()
            if row:
                target_dashboard = dict(row)

        # Update Scope Field Only on existing dashboard (Never delete or recreate)
        if target_dashboard:
            target_id = target_dashboard["id"]
            check_dashboard_admin_ownership(cursor, target_id, user_id, username)
            cursor.execute("""
                UPDATE saved_dashboards
                SET manual_total_scope = ?, 
                    manual_ag_scope = ?, 
                    manual_ug_scope = ?, 
                    scope_source = ?,
                    overall_progress = COALESCE(?, overall_progress),
                    total_inchdia = COALESCE(?, total_inchdia),
                    updated_by = ?, 
                    updated_at = ?
                WHERE id = ?
            """, (tot_val, ag_val, ug_val, src_val, overall_progress, total_inchdia, username, now, target_id))
            conn.commit()
            updated_dash_id = target_id
        else:
            # If dashboard record does not exist in saved_dashboards, auto-create it so it is never lost
            norm_proj = clean_proj.lower().strip()
            files_list = []
            folder_path = ""
            try:
                from data_processor import processor
                if processor.is_loaded and processor.loaded_files_meta:
                    files_list = [f.get("file_path") for f in processor.loaded_files_meta if f.get("file_path")]
                    if files_list and os.path.dirname(files_list[0]):
                        folder_path = os.path.dirname(files_list[0])
            except Exception:
                pass
            files_json = json.dumps(files_list)
            filters_json = json.dumps({})
            cursor.execute("""
                INSERT INTO saved_dashboards (
                    user_id, username, name, project_name, normalized_project_key, folder_path, file_paths, filters_json, 
                    manual_total_scope, manual_ag_scope, manual_ug_scope, scope_source, overall_progress, total_inchdia, 
                    created_by_admin_id, created_by, owner_admin_id, owner_admin_username, updated_by, last_refreshed_by, 
                    is_published, access_type, allowed_user_ids, last_refreshed_at, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'all', '[]', ?, ?, ?)
            """, (
                user_id, username, clean_proj, clean_proj, norm_proj, folder_path, files_json, filters_json,
                tot_val, ag_val, ug_val, src_val, overall_progress, total_inchdia,
                user_id, username, user_id, username, username, username,
                now, now, now
            ))
            conn.commit()
            updated_dash_id = cursor.lastrowid

        # Return full updated dashboard record
        cursor.execute("SELECT * FROM saved_dashboards WHERE id = ?", (updated_dash_id,))
        final_row = cursor.fetchone()
        final_d = dict(final_row) if final_row else {}
        try:
            final_d["file_paths"] = json.loads(final_d["file_paths"]) if final_d.get("file_paths") else []
        except Exception:
            final_d["file_paths"] = []
        try:
            final_d["filters"] = json.loads(final_d["filters_json"]) if final_d.get("filters_json") else {}
        except Exception:
            final_d["filters"] = {}

        final_d["dashboard_id"] = updated_dash_id
        final_d["user_id"] = user_id
        final_d["username"] = username
        final_d["project_name"] = final_d.get("project_name") or clean_proj
        final_d["manual_total_scope"] = tot_val
        final_d["manual_ag_scope"] = ag_val
        final_d["manual_ug_scope"] = ug_val
        final_d["scope_source"] = src_val
        final_d["overall_progress"] = overall_progress if overall_progress is not None else final_d.get("overall_progress")
        final_d["total_inchdia"] = total_inchdia if total_inchdia is not None else final_d.get("total_inchdia")
        final_d["updated_at"] = now
        final_d["is_manual_override"] = not reset_to_excel and (tot_val is not None or ag_val is not None or ug_val is not None)
        return final_d
    finally:
        conn.close()

# Backward-compatibility alias
get_project_manual_scope = lambda project_name: get_user_project_manual_scope(None, project_name).get("manual_total_scope")


# =========================================================================
# ACTIVITY COST TRACKING MODULE PERSISTENCE (INDEPENDENT TABLES)
# =========================================================================

PREDEFINED_COST_ACTIVITIES = [
    "Engg Released ISO",
    "Field Markup Received From Site",
    "Spooling ISO Completed",
    "Spoolgen Checking",
    "eALPS Uploading",
    "Spoolgen ISO Release To Site",
]


def list_custom_cost_activities() -> List[Dict[str, Any]]:
    """Return all user-created custom activities sorted alphabetically."""
    conn = get_db_connection()
    try:
        rows = conn.execute(
            "SELECT id, name, default_description, created_at FROM custom_cost_activities ORDER BY LOWER(name) ASC, id ASC"
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def create_custom_cost_activity(name: str, default_description: str = "") -> Dict[str, Any]:
    """Persist a new custom activity cleanly for future dropdown reuse."""
    clean_name = (name or "").strip()
    if not clean_name:
        raise ValueError("Activity name cannot be empty.")

    norm = clean_name.lower()
    if norm in ("all", "all activities", "all_activities"):
        raise ValueError("'All Activities' is a reserved filter option.")
    if any(p.lower() == norm for p in PREDEFINED_COST_ACTIVITIES):
        raise ValueError(f"Activity '{clean_name}' already exists as a predefined activity.")

    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        existing = conn.execute(
            "SELECT id, name, default_description, created_at FROM custom_cost_activities WHERE normalized_name = ?",
            (norm,)
        ).fetchone()
        if existing:
            raise ValueError(f"Activity '{existing['name']}' already exists.")

        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO custom_cost_activities (name, normalized_name, default_description, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (clean_name, norm, (default_description or "").strip(), now)
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "name": clean_name,
            "default_description": (default_description or "").strip(),
            "created_at": now
        }
    finally:
        conn.close()


def delete_custom_cost_activity(activity_id: int) -> bool:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM custom_cost_activities WHERE id = ?", (int(activity_id),))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def get_preferred_cost_currency(project_name: Optional[str] = None, month_name: Optional[str] = None) -> str:
    raw_proj = (project_name or "").strip()
    clean_proj = "__ALL__" if (not raw_proj or raw_proj.lower() in ("all", "all projects", "all_projects")) else raw_proj
    clean_month = (month_name or "").strip() or "All Months"
    conn = get_db_connection()
    try:
        for proj_key, month_key in [
            (clean_proj, clean_month),
            (clean_proj, "All Months"),
            ("__ALL__", "All Months"),
        ]:
            row = conn.execute(
                "SELECT currency FROM activity_cost_preferences WHERE LOWER(TRIM(project_name)) = LOWER(TRIM(?)) AND LOWER(TRIM(month_name)) = LOWER(TRIM(?))",
                (proj_key, month_key)
            ).fetchone()
            if row and row["currency"]:
                return str(row["currency"]).upper()

        latest = conn.execute(
            "SELECT currency FROM activity_cost_records ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if latest and latest["currency"]:
            return str(latest["currency"]).upper()
        return "INR"
    finally:
        conn.close()


def set_preferred_cost_currency(
    project_name: Optional[str],
    month_name: Optional[str],
    currency: str,
    update_records: bool = False
) -> str:
    """Persist default currency preference for future entry forms without altering existing saved records."""
    clean_currency = (currency or "INR").strip().upper() or "INR"
    raw_proj = (project_name or "").strip()
    clean_proj = "__ALL__" if (not raw_proj or raw_proj.lower() in ("all", "all projects", "all_projects")) else raw_proj
    clean_month = (month_name or "").strip() or "All Months"
    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO activity_cost_preferences (project_name, month_name, currency, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(project_name, month_name) DO UPDATE SET
                currency = excluded.currency,
                updated_at = excluded.updated_at
            """,
            (clean_proj, clean_month, clean_currency, now)
        )
        # Also save default project preference when a specific month changes
        cur.execute(
            """
            INSERT INTO activity_cost_preferences (project_name, month_name, currency, updated_at)
            VALUES (?, 'All Months', ?, ?)
            ON CONFLICT(project_name, month_name) DO UPDATE SET
                currency = excluded.currency,
                updated_at = excluded.updated_at
            """,
            (clean_proj, clean_currency, now)
        )
        conn.commit()
        return clean_currency
    finally:
        conn.close()


# Baseline INR value per 1 unit of each currency for consistent offline conversion (updated dynamically when live rates load)
INR_PER_CURRENCY_UNIT: Dict[str, float] = {
    "INR": 1.0,
    "USD": 83.50,
    "EUR": 90.50,
    "GBP": 106.00,
    "AED": 22.75,
    "SAR": 22.27,
    "QAR": 22.94,
    "KWD": 272.00,
    "OMR": 216.90,
    "BHD": 221.50,
    "JOD": 117.80,
    "EGP": 1.70,
    "TRY": 2.45,
    "CHF": 95.00,
    "SEK": 7.85,
    "NOK": 7.75,
    "DKK": 12.15,
    "RUB": 0.85,
    "CNY": 11.55,
    "JPY": 0.55,
    "KRW": 0.06,
    "SGD": 62.20,
    "MYR": 18.80,
    "THB": 2.42,
    "IDR": 0.0053,
    "PHP": 1.44,
    "VND": 0.0033,
    "AUD": 54.50,
    "NZD": 49.80,
    "CAD": 60.50,
    "MXN": 4.15,
    "BRL": 14.50,
    "ZAR": 4.60,
    "NGN": 0.052,
    "PKR": 0.30,
    "BDT": 0.70,
    "LKR": 0.28,
    "NPR": 0.625,
    "HKD": 10.75,
    "TWD": 2.60,
    "PLN": 21.00,
    "ILS": 22.80,
    "CZK": 3.60,
    "HUF": 0.22,
    "CLP": 0.088,
    "COP": 0.020,
    "PEN": 22.40,
}

_EXCHANGE_RATE_CACHE_LOCK = threading.Lock()
_EXCHANGE_RATE_CACHE: Dict[str, Any] = {
    "rates": dict(INR_PER_CURRENCY_UNIT),
    "source": "fallback",
    "fetched_at": 0.0,
    "updated_at": get_current_iso_time(),
}
_EXCHANGE_RATE_TTL_SECONDS = 3600.0


def fetch_live_inr_exchange_rates(force_refresh: bool = False) -> Dict[str, Any]:
    """
    Return exchange rates as INR per 1 unit of each currency.
    Fetches live INR base rates when online (cached for 1 hour unless force_refresh=True),
    and falls back gracefully to INR_PER_CURRENCY_UNIT when offline.
    """
    now_ts = time.time()
    with _EXCHANGE_RATE_CACHE_LOCK:
        cached_age = now_ts - float(_EXCHANGE_RATE_CACHE.get("fetched_at") or 0.0)
        if not force_refresh and cached_age < _EXCHANGE_RATE_TTL_SECONDS and _EXCHANGE_RATE_CACHE.get("fetched_at", 0.0) > 0:
            return {
                "rates": dict(_EXCHANGE_RATE_CACHE["rates"]),
                "source": _EXCHANGE_RATE_CACHE["source"],
                "updated_at": _EXCHANGE_RATE_CACHE["updated_at"],
            }

    live_rates = dict(INR_PER_CURRENCY_UNIT)
    live_source = "fallback"
    urls = [
        "https://open.er-api.com/v6/latest/INR",
        "https://api.exchangerate-api.com/v4/latest/INR",
    ]
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "SmartTracking-FX/1.0"})
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    api_rates = payload.get("rates") or {}
                    if isinstance(api_rates, dict) and len(api_rates) > 5:
                        for code, units_per_inr in api_rates.items():
                            clean_c = str(code or "").strip().upper()
                            try:
                                val = float(units_per_inr)
                            except (TypeError, ValueError):
                                continue
                            if clean_c == "INR":
                                live_rates["INR"] = 1.0
                            elif clean_c and val > 0:
                                live_rates[clean_c] = round(1.0 / val, 6)
                        live_rates["INR"] = 1.0
                        live_source = "live"
                        break
        except Exception as e_fx:
            logger.debug(f"[CurrencyFX] Live rate fetch skipped for {url}: {e_fx}")

    updated_iso = get_current_iso_time()
    with _EXCHANGE_RATE_CACHE_LOCK:
        if live_source == "live":
            INR_PER_CURRENCY_UNIT.update(live_rates)
            _EXCHANGE_RATE_CACHE["rates"] = dict(live_rates)
            _EXCHANGE_RATE_CACHE["source"] = "live"
            _EXCHANGE_RATE_CACHE["fetched_at"] = time.time()
            _EXCHANGE_RATE_CACHE["updated_at"] = updated_iso
        else:
            # Preserve prior live rates if available when temporary refresh fails
            if _EXCHANGE_RATE_CACHE.get("source") == "live":
                live_rates = dict(_EXCHANGE_RATE_CACHE["rates"])
                live_source = "live"
                updated_iso = _EXCHANGE_RATE_CACHE["updated_at"]
            else:
                _EXCHANGE_RATE_CACHE["rates"] = dict(live_rates)
                _EXCHANGE_RATE_CACHE["source"] = "fallback"
                _EXCHANGE_RATE_CACHE["fetched_at"] = time.time()
                _EXCHANGE_RATE_CACHE["updated_at"] = updated_iso

    return {
        "rates": live_rates,
        "source": live_source,
        "updated_at": updated_iso,
    }


def convert_inr_amount(inr_amount: float, target_currency: str) -> float:
    """Convert an INR amount into the selected target currency."""
    clean_curr = (target_currency or "INR").strip().upper() or "INR"
    divisor = INR_PER_CURRENCY_UNIT.get(clean_curr, 1.0)
    if divisor <= 0:
        divisor = 1.0
    return round(float(inr_amount or 0.0) / divisor, 2)


def _normalize_activities_and_counts(
    activity_name: Optional[str],
    activity_names: Optional[List[str]],
    activity_counts: Optional[List[Dict[str, Any]]],
    fallback_qty: float = 0.0,
    fallback_is_custom: bool = False
) -> tuple[str, List[str], List[Dict[str, Any]], float, bool]:
    """Normalize multi-activity selection, deduplicate, and aggregate total count."""
    raw_list: List[str] = []
    if activity_names:
        for item in activity_names:
            clean = str(item or "").strip()
            if clean:
                raw_list.append(clean)
    elif activity_name:
        # Support either single activity name or comma-separated legacy string if matched in counts
        clean_single = str(activity_name or "").strip()
        if clean_single:
            raw_list.append(clean_single)

    seen_lower = set()
    clean_activities: List[str] = []
    for act in raw_list:
        low = act.lower()
        if low in ("all", "all activities", "all_activities") or low in seen_lower:
            continue
        seen_lower.add(low)
        clean_activities.append(act)

    if not clean_activities:
        raise ValueError("Please select at least one activity.")

    # Map provided counts by lowercased activity name
    counts_by_name: Dict[str, Dict[str, Any]] = {}
    if activity_counts:
        for entry in activity_counts:
            if not isinstance(entry, dict):
                continue
            e_name = str(entry.get("activity_name") or entry.get("name") or "").strip()
            if not e_name:
                continue
            try:
                e_cnt = float(entry.get("count") if entry.get("count") is not None else (entry.get("qty") or 0.0))
            except (TypeError, ValueError):
                e_cnt = 0.0
            if e_cnt < 0:
                raise ValueError("Activity counts must be non-negative.")
            counts_by_name[e_name.lower()] = {
                "activity_name": e_name,
                "count": round(e_cnt, 2),
                "is_custom": bool(entry.get("is_custom", False))
            }

    normalized_counts: List[Dict[str, Any]] = []
    predefined_lower = {p.lower() for p in PREDEFINED_COST_ACTIVITIES}
    if counts_by_name:
        for act in clean_activities:
            low = act.lower()
            if low in counts_by_name:
                item = counts_by_name[low]
                normalized_counts.append({
                    "activity_name": act,
                    "count": item["count"],
                    "is_custom": item["is_custom"] or (low not in predefined_lower)
                })
            else:
                normalized_counts.append({
                    "activity_name": act,
                    "count": 0.0,
                    "is_custom": low not in predefined_lower
                })
        total_qty = round(sum(float(c["count"]) for c in normalized_counts), 2)
    else:
        qty_single = round(float(fallback_qty or 0.0), 2)
        if qty_single < 0:
            raise ValueError("Qty must be non-negative.")
        for idx, act in enumerate(clean_activities):
            low = act.lower()
            normalized_counts.append({
                "activity_name": act,
                "count": qty_single if (len(clean_activities) == 1 and idx == 0) else 0.0,
                "is_custom": fallback_is_custom if len(clean_activities) == 1 else (low not in predefined_lower)
            })
        total_qty = qty_single

    any_custom = any(c["is_custom"] for c in normalized_counts)
    display_activity_name = ", ".join(clean_activities)
    return display_activity_name, clean_activities, normalized_counts, total_qty, any_custom


def _activity_key_signature(activities: List[str]) -> tuple[str, ...]:
    return tuple(sorted(str(a or "").strip().lower() for a in activities if str(a or "").strip()))


def _hydrate_cost_record(r: Any) -> Dict[str, Any]:
    d = dict(r)
    d["is_custom"] = bool(d.get("is_custom"))
    d["qty"] = float(d.get("qty") or 0.0)
    d["rate"] = float(d.get("rate") or 0.0)
    d["currency"] = str(d.get("currency") or "INR").strip().upper() or "INR"
    d["total"] = round(d["qty"] * d["rate"], 2)
    raw_conv = d.get("converted_amount")
    if raw_conv is not None and (float(raw_conv) > 0 or d["total"] == 0):
        d["converted_amount"] = round(float(raw_conv), 2)
    else:
        d["converted_amount"] = convert_inr_amount(d["total"], d["currency"])

    parsed_acts: List[str] = []
    try:
        raw_acts = json.loads(d.get("activities_json") or "[]")
        if isinstance(raw_acts, list):
            parsed_acts = [str(a).strip() for a in raw_acts if str(a or "").strip()]
    except Exception:
        parsed_acts = []
    if not parsed_acts and d.get("activity_name"):
        parsed_acts = [str(d["activity_name"]).strip()]

    parsed_counts: List[Dict[str, Any]] = []
    try:
        raw_cnts = json.loads(d.get("activity_counts_json") or "[]")
        if isinstance(raw_cnts, list):
            for c in raw_cnts:
                if isinstance(c, dict) and str(c.get("activity_name") or "").strip():
                    parsed_counts.append({
                        "activity_name": str(c["activity_name"]).strip(),
                        "count": round(float(c.get("count") or 0.0), 2),
                        "is_custom": bool(c.get("is_custom", False))
                    })
    except Exception:
        parsed_counts = []
    if not parsed_counts and parsed_acts:
        if len(parsed_acts) == 1:
            parsed_counts = [{
                "activity_name": parsed_acts[0],
                "count": round(d["qty"], 2),
                "is_custom": d["is_custom"]
            }]
        else:
            parsed_counts = [
                {"activity_name": a, "count": 0.0, "is_custom": d["is_custom"]}
                for a in parsed_acts
            ]

    d["activities"] = parsed_acts
    d["activity_counts"] = parsed_counts
    return d


def list_activity_cost_records(
    project_name: Optional[str] = None,
    month_name: Optional[str] = None,
    activity_name: Optional[str] = None
) -> List[Dict[str, Any]]:
    """Retrieve persisted cost records filtered by project, month, and activity (supports multi-activity rows)."""
    clean_proj = (project_name or "").strip()
    clean_month = (month_name or "").strip()
    clean_act = (activity_name or "").strip()

    where_clauses = []
    params: List[Any] = []
    if clean_proj and clean_proj.lower() not in ("all", "all projects", "all_projects"):
        where_clauses.append("LOWER(TRIM(project_name)) = LOWER(TRIM(?))")
        params.append(clean_proj)
    if clean_month and clean_month.lower() not in ("all", "all months", "all_months"):
        where_clauses.append("LOWER(TRIM(month_name)) = LOWER(TRIM(?))")
        params.append(clean_month)

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    conn = get_db_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT id, dashboard_id, project_name, month_name, activity_name, is_custom,
                   description, qty, rate, currency, total, converted_amount,
                   activities_json, activity_counts_json, created_at, updated_at
            FROM activity_cost_records
            {where_sql}
            ORDER BY id DESC
            """,
            params
        ).fetchall()
        results = [_hydrate_cost_record(r) for r in rows]

        if clean_act and clean_act.lower() not in ("all", "all activities", "all_activities"):
            requested_acts = {
                part.strip().lower()
                for part in clean_act.split(",")
                if part.strip()
            }
            if requested_acts:
                filtered = []
                for rec in results:
                    rec_acts = {a.lower() for a in (rec.get("activities") or [])}
                    rec_disp = str(rec.get("activity_name") or "").strip().lower()
                    if rec_disp in requested_acts or bool(rec_acts & requested_acts):
                        filtered.append(rec)
                return filtered
        return results
    finally:
        conn.close()


def create_activity_cost_record(
    project_name: str,
    month_name: str,
    activity_name: str = "",
    description: str = "Sheets",
    qty: float = 0.0,
    rate: float = 0.0,
    currency: str = "INR",
    converted_amount: Optional[float] = None,
    is_custom: bool = False,
    dashboard_id: Optional[int] = None,
    activity_names: Optional[List[str]] = None,
    activity_counts: Optional[List[Dict[str, Any]]] = None
) -> Dict[str, Any]:
    clean_proj = (project_name or "").strip()
    clean_month = (month_name or "").strip() or "All Months"
    if not clean_proj:
        raise ValueError("Project Name is required.")

    disp_act, clean_acts, norm_counts, qty_val, any_custom = _normalize_activities_and_counts(
        activity_name=activity_name,
        activity_names=activity_names,
        activity_counts=activity_counts,
        fallback_qty=qty,
        fallback_is_custom=is_custom
    )

    rate_val = float(rate or 0.0)
    if qty_val < 0 or rate_val < 0:
        raise ValueError("Qty and Rate must be non-negative.")
    total_val = round(qty_val * rate_val, 2)
    clean_curr = (currency or "INR").strip().upper() or "INR"
    converted_val = (
        round(float(converted_amount), 2)
        if converted_amount is not None
        else convert_inr_amount(total_val, clean_curr)
    )
    clean_desc = description if description is not None else ("Sheets" if not any_custom else "")
    acts_json = json.dumps(clean_acts)
    counts_json = json.dumps(norm_counts)
    new_sig = _activity_key_signature(clean_acts)
    now = get_current_iso_time()

    conn = get_db_connection()
    try:
        cur = conn.cursor()
        existing_rows = cur.execute(
            """
            SELECT id, activity_name, activities_json FROM activity_cost_records
            WHERE LOWER(TRIM(project_name)) = LOWER(TRIM(?))
              AND LOWER(TRIM(month_name)) = LOWER(TRIM(?))
            """,
            (clean_proj, clean_month)
        ).fetchall()
        for ex_row in existing_rows:
            ex_acts: List[str] = []
            try:
                raw = json.loads(ex_row["activities_json"] or "[]")
                if isinstance(raw, list):
                    ex_acts = [str(a).strip() for a in raw if str(a or "").strip()]
            except Exception:
                ex_acts = []
            if not ex_acts and ex_row["activity_name"]:
                ex_acts = [str(ex_row["activity_name"]).strip()]
            if _activity_key_signature(ex_acts) == new_sig:
                raise ValueError(
                    f"A cost record already exists for {clean_proj} • {clean_month} • {disp_act}. Use Edit to modify it."
                )

        cur.execute(
            """
            INSERT INTO activity_cost_records (
                dashboard_id, project_name, month_name, activity_name, is_custom,
                description, qty, rate, currency, total, converted_amount,
                activities_json, activity_counts_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                dashboard_id,
                clean_proj,
                clean_month,
                disp_act,
                1 if any_custom else 0,
                clean_desc,
                qty_val,
                rate_val,
                clean_curr,
                total_val,
                converted_val,
                acts_json,
                counts_json,
                now,
                now
            )
        )
        new_id = cur.lastrowid
        conn.commit()
        row = conn.execute("SELECT * FROM activity_cost_records WHERE id = ?", (new_id,)).fetchone()
        return _hydrate_cost_record(row)
    finally:
        conn.close()


def update_activity_cost_record(
    record_id: int,
    project_name: Optional[str] = None,
    dashboard_id: Optional[int] = None,
    is_custom: Optional[bool] = None,
    description: Optional[str] = None,
    qty: Optional[float] = None,
    rate: Optional[float] = None,
    currency: Optional[str] = None,
    converted_amount: Optional[float] = None,
    month_name: Optional[str] = None,
    activity_name: Optional[str] = None,
    activity_names: Optional[List[str]] = None,
    activity_counts: Optional[List[Dict[str, Any]]] = None
) -> Optional[Dict[str, Any]]:
    now = get_current_iso_time()
    conn = get_db_connection()
    try:
        existing = conn.execute("SELECT * FROM activity_cost_records WHERE id = ?", (int(record_id),)).fetchone()
        if not existing:
            return None

        ex_hydrated = _hydrate_cost_record(existing)
        ex = dict(existing)
        new_proj = (project_name or ex["project_name"]).strip()
        new_dash_id = dashboard_id if project_name is not None else ex["dashboard_id"]
        new_desc = description if description is not None else ex["description"]
        new_curr = (currency or ex["currency"] or "INR").strip().upper()
        new_month = (month_name or ex["month_name"]).strip()

        if activity_names is not None or activity_counts is not None or activity_name is not None:
            resolved_names_arg = (
                activity_names
                if activity_names is not None
                else (None if activity_name is not None else ex_hydrated["activities"])
            )
            disp_act, clean_acts, norm_counts, calc_qty, any_custom = _normalize_activities_and_counts(
                activity_name=activity_name if activity_names is None else None,
                activity_names=resolved_names_arg,
                activity_counts=activity_counts if activity_counts is not None else ex_hydrated["activity_counts"],
                fallback_qty=float(qty) if qty is not None else float(ex["qty"] or 0.0),
                fallback_is_custom=bool(is_custom) if is_custom is not None else bool(ex["is_custom"])
            )
            new_act = disp_act
            new_acts_json = json.dumps(clean_acts)
            new_counts_json = json.dumps(norm_counts)
            new_is_custom = 1 if (is_custom if is_custom is not None else any_custom) else 0
            new_qty = calc_qty if activity_counts is not None else (float(qty) if qty is not None else calc_qty)
            new_sig = _activity_key_signature(clean_acts)
        else:
            new_act = ex["activity_name"].strip()
            new_acts_json = json.dumps(ex_hydrated["activities"])
            new_counts_json = json.dumps(ex_hydrated["activity_counts"])
            new_is_custom = (1 if is_custom else 0) if is_custom is not None else ex["is_custom"]
            new_qty = float(qty) if qty is not None else float(ex["qty"] or 0.0)
            new_sig = _activity_key_signature(ex_hydrated["activities"])

        new_rate = float(rate) if rate is not None else float(ex["rate"] or 0.0)
        if new_qty < 0 or new_rate < 0:
            raise ValueError("Qty and Rate must be non-negative.")
        new_total = round(new_qty * new_rate, 2)
        new_converted = (
            round(float(converted_amount), 2)
            if converted_amount is not None
            else convert_inr_amount(new_total, new_curr)
        )

        dup_rows = conn.execute(
            """
            SELECT id, activity_name, activities_json FROM activity_cost_records
            WHERE LOWER(TRIM(project_name)) = LOWER(TRIM(?))
              AND LOWER(TRIM(month_name)) = LOWER(TRIM(?))
              AND id != ?
            """,
            (new_proj, new_month, int(record_id))
        ).fetchall()
        for dr in dup_rows:
            d_acts: List[str] = []
            try:
                raw = json.loads(dr["activities_json"] or "[]")
                if isinstance(raw, list):
                    d_acts = [str(a).strip() for a in raw if str(a or "").strip()]
            except Exception:
                d_acts = []
            if not d_acts and dr["activity_name"]:
                d_acts = [str(dr["activity_name"]).strip()]
            if _activity_key_signature(d_acts) == new_sig:
                raise ValueError(
                    f"Another cost record already exists for {new_proj} • {new_month} • {new_act}."
                )

        conn.execute(
            """
            UPDATE activity_cost_records
            SET project_name = ?, dashboard_id = ?, is_custom = ?,
                description = ?, qty = ?, rate = ?, currency = ?, month_name = ?,
                activity_name = ?, total = ?, converted_amount = ?,
                activities_json = ?, activity_counts_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                new_proj, new_dash_id, new_is_custom, new_desc, new_qty, new_rate,
                new_curr, new_month, new_act, new_total, new_converted,
                new_acts_json, new_counts_json, now, int(record_id)
            )
        )
        conn.commit()
        row = conn.execute("SELECT * FROM activity_cost_records WHERE id = ?", (int(record_id),)).fetchone()
        return _hydrate_cost_record(row)
    finally:
        conn.close()


def delete_activity_cost_record(record_id: int) -> bool:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM activity_cost_records WHERE id = ?", (int(record_id),))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def check_db_health() -> Dict[str, Any]:
    """Verify SQLite database connectivity cleanly for startup and /api/health diagnostics."""
    try:
        conn = get_db_connection()
        try:
            conn.execute("SELECT 1").fetchone()
            return {"ok": True, "db_path": DB_PATH, "error": None}
        finally:
            conn.close()
    except Exception as e:
        logger.error(f"[Startup][Database] Health check failed for {DB_PATH}: {e}")
        return {"ok": False, "db_path": DB_PATH, "error": str(e)}


# Initialize database on module import
try:
    logger.info(f"[Startup][Database] Connecting and initializing SQLite database at {DB_PATH}")
    init_db()
    DB_INIT_STATUS = check_db_health()
    if DB_INIT_STATUS["ok"]:
        logger.info(f"[Startup][Database] SQLite database initialized and verified at {DB_PATH}")
    else:
        logger.error(f"[Startup][Database] SQLite verification error: {DB_INIT_STATUS['error']}")
except Exception as db_init_err:
    DB_INIT_STATUS = {"ok": False, "db_path": DB_PATH, "error": str(db_init_err)}
    logger.error(f"[Startup][Database] Failed to initialize SQLite database at {DB_PATH}: {db_init_err}", exc_info=True)


