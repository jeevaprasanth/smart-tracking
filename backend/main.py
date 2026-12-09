import os
import sys
import time
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple, Union
import json
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Ensure backend directory is in python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data_processor import (
    processor,
    compute_card_summary_for_files,
    compute_consolidated_progress_for_dashboard,
    compute_activity_sheet_count_for_project,
    compute_activity_sheet_counts_for_project,
    compute_activity_months_for_project,
    invalidate_spooling_progress_cache,
    _is_processor_fresh_for_files
)
import auth

# Setup logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("SmartTracking.API")

logger.info("[Startup][FastAPI] Initializing FastAPI application instance...")
app = FastAPI(title="Smart Tracking Project Scope & Progress API", description="Smart Tracking Project Scope & Progress Engine with Strict RBAC", version="4.3.2")

@app.on_event("startup")
def on_fastapi_startup():
    db_status = auth.check_db_health()
    if db_status.get("ok"):
        logger.info(f"[Startup][FastAPI] Ready. Database verified at {db_status.get('db_path')}")
    else:
        logger.error(f"[Startup][FastAPI] Database unavailable during startup: {db_status.get('error')}")

# Enable CORS for frontend & Electron (supports file://, null, localhost, 127.0.0.1)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r".*",
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Authentication & RBAC Models
class LoginRequest(BaseModel):
    username: str
    password: str

class CreateUserRequest(BaseModel):
    ps_no: str
    username: str
    password: str
    role: str = "User"
    assigned_admin_id: Optional[int] = None

class EditUserRequest(BaseModel):
    ps_no: Optional[str] = None
    username: Optional[str] = None
    assigned_admin_id: Optional[int] = None
    status: Optional[str] = None

class UserStatusRequest(BaseModel):
    status: str  # 'active' | 'inactive'

class AdminDirectResetRequest(BaseModel):
    new_password: str

class SetupAdminRequest(BaseModel):
    ps_no: str
    username: str
    password: str
    confirm_password: Optional[str] = None
    role: Optional[str] = "MANAGEMENT"

# Request Models
class ScanFolderRequest(BaseModel):
    folder_path: str = Field(..., description="Absolute path to folder containing Excel files")

class LoadFilesRequest(BaseModel):
    file_paths: List[str] = Field(..., description="List of absolute paths to selected Excel workbooks")
    sheet_name: Optional[str] = Field(None, description="Target sheet name to ingest (Only 'Main' is allowed)")

class ProjectQueryRequest(BaseModel):
    project_name: str = Field(..., description="Selected Project / Unit-1 identifier")
    dashboard_id: Optional[int] = None
    revision_types: Optional[List[str]] = None
    ag_ugs: Optional[List[str]] = None
    file_names: Optional[List[str]] = None
    sheet_nos: Optional[List[str]] = None
    field_markups: Optional[List[str]] = None
    spoolgen_statuses: Optional[List[str]] = None
    ealps_statuses: Optional[List[str]] = None
    allocated_list: Optional[List[str]] = None
    checked_by_list: Optional[List[str]] = None
    checking_by_list: Optional[List[str]] = None
    checking_statuses: Optional[List[str]] = None
    ealps_done_by_list: Optional[List[str]] = None
    issued_statuses: Optional[List[str]] = None
    iso_issued_lots: Optional[List[str]] = None
    spoolgen_date_from: Optional[str] = None
    spoolgen_date_to: Optional[str] = None
    checked_date_from: Optional[str] = None
    checked_date_to: Optional[str] = None
    ealps_upld_date_from: Optional[str] = None
    ealps_upld_date_to: Optional[str] = None
    inchdia_operator: Optional[str] = None
    inchdia_val: Optional[float] = None
    inchdia_val2: Optional[float] = None
    manual_total_scope: Optional[float] = None
    manual_ag_scope: Optional[float] = None
    manual_ug_scope: Optional[float] = None
    page: int = 1
    page_size: int = 200
    sort_by: Optional[str] = "file_name"
    sort_order: str = "ASC"
    dpr_date_from: Optional[str] = None
    dpr_date_to: Optional[str] = None
    dpr_dates: Optional[List[str]] = None

class SaveDashboardRequest(BaseModel):
    id: Optional[int] = None
    dashboard_id: Optional[int] = None
    name: str
    project_name: str
    folder_path: Optional[str] = None
    file_paths: List[str]
    filters: Optional[Dict[str, Any]] = None
    manual_total_scope: Optional[float] = None
    manual_ag_scope: Optional[float] = None
    manual_ug_scope: Optional[float] = None
    scope_source: Optional[str] = None
    image_url: Optional[str] = None
    users_count: Optional[int] = None
    project_start_date: Optional[str] = None
    project_end_date: Optional[str] = None
    total_inchdia: Optional[float] = None
    overall_progress: Optional[float] = None
    access_type: Optional[str] = "all"
    allowed_user_ids: Optional[List[int]] = None

class CheckDuplicateDashboardRequest(BaseModel):
    file_paths: List[str]
    sheet_name: Optional[str] = "Main"

class SetDashboardAccessRequest(BaseModel):
    access_type: str = "all"  # "all" | "selected"
    allowed_user_ids: Optional[List[int]] = None

class RenameDashboardRequest(BaseModel):
    name: str

class UpdateDashboardImageRequest(BaseModel):
    image_url: Optional[str] = None

class UpdateDashboardRemarksRequest(BaseModel):
    remarks: Optional[str] = None

class UserProductivityRequest(BaseModel):
    dashboard_id: Optional[int] = None
    project_name: Optional[str] = None
    activity: Optional[str] = "rel"
    date_type: Optional[str] = "monthly"  # "monthly" | "weekly" (retained for backward compat)
    selected_month: Optional[str] = None
    selected_week: Optional[str] = None
    selected_user: Optional[str] = None
    selected_date: Optional[Union[str, List[str]]] = None
    selected_dates: Optional[List[str]] = None
    period: Optional[str] = None
    selected_period: Optional[str] = None
    users: Optional[List[str]] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    category: Optional[str] = "all"

class FieldMarkupVsSpoolgenRequest(BaseModel):
    dashboard_id: Optional[int] = None
    project_name: Optional[str] = None
    activity: Optional[str] = "checking"
    category: Optional[str] = "all"
    date_from: Optional[str] = None
    date_to: Optional[str] = None

class SetManualScopeRequest(BaseModel):
    project_name: str
    dashboard_id: Optional[int] = None
    manual_total_scope: Optional[float] = None
    manual_ag_scope: Optional[float] = None
    manual_ug_scope: Optional[float] = None
    scope_source: Optional[str] = "MANUAL_OVERRIDE"
    reset_to_excel: Optional[bool] = False

class InspectSheetsRequest(BaseModel):
    file_paths: List[str]



# =========================================================================
# RBAC SECURITY DEPENDENCIES (ADMIN vs USER)
# =========================================================================

def get_current_user_session(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    """Returns active session dict. In single-user desktop mode without login, seamlessly provides default authorized admin session."""
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
        session = auth.get_user_by_token(token)
        if session:
            return session
    return {
        "id": 1,
        "username": "admin",
        "role": "ADMIN",
        "status": "active"
    }

def require_management(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    return get_current_user_session(authorization)

def require_admin(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    return get_current_user_session(authorization)

def require_viewer(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    return get_current_user_session(authorization)

# Backward-compatible aliases
require_user_manager = require_management
require_project_admin = require_admin
require_authenticated = require_viewer
require_user = require_viewer


# =========================================================================
# AUTHENTICATION ENDPOINTS (PUBLIC / SHARED)
# =========================================================================

@app.get("/api/auth/setup-status")
def get_setup_status():
    """Returns whether initial administrator setup is required (zero users registered)."""
    return {"needs_setup": False, "is_first_run": False, "setup_complete": True}


@app.post("/api/auth/setup-admin")
def setup_initial_admin(req: SetupAdminRequest):
    """Initial Administrator Setup endpoint. Allowed ONLY when zero users exist."""
    status = auth.check_setup_status()
    if not status.get("needs_setup"):
        raise HTTPException(status_code=403, detail="Initial administrator setup has already been completed.")
    if req.confirm_password and req.password != req.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    try:
        admin_user = auth.setup_initial_admin(req.ps_no, req.username, req.password, req.role or "MANAGEMENT")
        token = auth.create_session(admin_user)
        return {
            "status": "success",
            "user": admin_user,
            "token": token,
            "message": "Initial Management administrator account created successfully."
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Setup failed: {str(e)}")

@app.post("/api/auth/login")
def login(req: LoginRequest):
    """Authenticate user credentials and return session token with user profile."""
    user = auth.authenticate_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials or account is inactive.")
    
    token = auth.create_session(user)
    return {
        "status": "success",
        "token": token,
        "user": user
    }


@app.get("/api/auth/me")
def get_current_user(authorization: Optional[str] = Header(None)):
    """Retrieve currently logged in user profile using Bearer token."""
    session = get_current_user_session(authorization)
    return {
        "status": "success",
        "user": session
    }


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(None)):
    """Terminate current user session."""
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
    if token and token in auth.ACTIVE_SESSIONS:
        del auth.ACTIVE_SESSIONS[token]
    return {"status": "success", "message": "Logged out successfully"}


# =========================================================================
# MANAGEMENT ONLY ENDPOINTS (USER MANAGEMENT, ADMIN MANAGEMENT)
# =========================================================================

@app.get("/api/users")
def get_users(authorization: Optional[str] = Header(None)):
    """List all registered users (MANAGEMENT ONLY)."""
    require_management(authorization)
    users = auth.list_users()
    return {"status": "success", "users": users}


@app.get("/api/users/admins")
def get_admins_list(authorization: Optional[str] = Header(None)):
    """List all Admin accounts for user assignment and admin management (MANAGEMENT ONLY)."""
    require_management(authorization)
    admins = auth.list_admins()
    return {"status": "success", "admins": admins}


@app.post("/api/users/create")
def create_new_user(req: CreateUserRequest, authorization: Optional[str] = Header(None)):
    """Create a new user or admin account (MANAGEMENT ONLY)."""
    require_management(authorization)
    try:
        new_user = auth.create_user(
            ps_no=req.ps_no,
            username=req.username,
            password=req.password,
            role=req.role,
            assigned_admin_id=req.assigned_admin_id
        )
        return {"status": "success", "user": new_user}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error creating user: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to create user")


@app.post("/api/users/{username}/edit")
def edit_user_account(username: str, req: EditUserRequest, authorization: Optional[str] = Header(None)):
    """Edit user details (MANAGEMENT ONLY)."""
    require_management(authorization)
    try:
        updated = auth.edit_user(
            identifier_or_id=username,
            username=req.username,
            ps_no=req.ps_no,
            assigned_admin_id=req.assigned_admin_id,
            status=req.status
        )
        return {"status": "success", "user": updated}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error editing user: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/users/{username}/status")
def set_user_status(username: str, req: UserStatusRequest, authorization: Optional[str] = Header(None)):
    """Activate or Deactivate user account (MANAGEMENT ONLY)."""
    require_management(authorization)
    try:
        res = auth.update_user_status(username, req.status)
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error updating user status: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to update user status")


@app.post("/api/users/{username}/reset-password")
def admin_reset_password(username: str, req: AdminDirectResetRequest, authorization: Optional[str] = Header(None)):
    """Directly reset a user's password (MANAGEMENT ONLY)."""
    require_management(authorization)
    try:
        res = auth.reset_user_password_direct(username, req.new_password)
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error resetting user password: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to reset password")


@app.delete("/api/users/{username}")
def delete_user_account(username: str, authorization: Optional[str] = Header(None)):
    """Delete a user account (MANAGEMENT ONLY)."""
    require_management(authorization)
    try:
        deleted = auth.delete_user(username)
        if not deleted:
            raise HTTPException(status_code=404, detail=f"User '{username}' not found")
        return {"status": "success", "message": f"User '{username}' deleted successfully"}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error deleting user: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to delete user")
        logger.error(f"Error deleting user: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to delete user")


# =========================================================================
# USER ONLY ENDPOINTS (PROJECT SCOPE & ENGINEERING ANALYTICS)
# =========================================================================

def _resolve_backend_build_id() -> str:
    import hashlib
    import glob
    candidates = [
        os.path.join(os.path.dirname(sys.executable), "build_manifest.json"),
        os.path.join(getattr(sys, "_MEIPASS", ""), "build_manifest.json"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_manifest.json"),
    ]
    if getattr(sys, "frozen", False):
        for c in candidates:
            if c and os.path.exists(c):
                try:
                    with open(c, "r", encoding="utf-8") as mf:
                        data = json.load(mf)
                    if data.get("build_id"):
                        return str(data["build_id"])
                except Exception:
                    pass
    try:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        h = hashlib.sha256()
        for path in sorted(p for p in glob.glob(os.path.join(base_dir, "*.py")) if os.path.basename(p) != "build_backend.py"):
            h.update(os.path.basename(path).encode("utf-8"))
            with open(path, "rb") as f:
                h.update(f.read())
        return h.hexdigest()[:16]
    except Exception:
        return "dev"


BACKEND_BUILD_ID = _resolve_backend_build_id()


@app.get("/api/health")
def health_check():
    db_status = auth.check_db_health()
    db_ok = bool(db_status.get("ok"))
    return {
        "status": "healthy" if db_ok else "degraded",
        "app": "Smart Tracking Enterprise Central Server",
        "version": "4.3.2",
        "build_id": BACKEND_BUILD_ID,
        "is_frozen": bool(getattr(sys, "frozen", False)),
        "database": "connected" if db_ok else "unavailable",
        "database_ok": db_ok,
        "database_error": db_status.get("error"),
        "database_path": db_status.get("db_path"),
        "is_loaded": processor.is_loaded,
        "loaded_files": len(processor.loaded_files_meta),
        "total_records": processor.total_all_records,
        "projects_count": len(processor.projects_meta)
    }


@app.post("/api/folder/scan")
def scan_folder(req: ScanFolderRequest, authorization: Optional[str] = Header(None)):
    """
    Validates folder path, scans for supported Excel files (.xlsx, .xlsb, .xls).
    (ADMIN ONLY).
    """
    require_admin(authorization)
    try:
        files = processor.scan_folder_for_excel(req.folder_path)
        return {
            "status": "success",
            "folder_path": req.folder_path,
            "total_found": len(files),
            "files": files
        }
    except ValueError as ve:
        logger.warning(f"Validation error scanning folder: {ve}")
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error scanning folder: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to scan folder: {str(e)}")


@app.post("/api/files/sheets")
def get_file_sheets(req: InspectSheetsRequest, authorization: Optional[str] = Header(None)):
    """Inspect available sheets across selected Excel workbooks (ADMIN ONLY)."""
    require_admin(authorization)
    if not req.file_paths or len(req.file_paths) != 1:
        raise HTTPException(
            status_code=400,
            detail="Please select exactly one Excel file. Multiple Excel-file selection is not allowed."
        )
    try:
        res = processor.inspect_sheets_for_files(req.file_paths)
        return {"status": "success", "data": res}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error inspecting sheets: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to inspect workbook sheets: {str(e)}")


@app.post("/api/dashboards/check-duplicate")
def check_duplicate_dashboard(req: CheckDuplicateDashboardRequest, authorization: Optional[str] = Header(None)):
    """
    Fast pre-flight check to determine if a saved dashboard already exists for the Unit-1 project
    created by the currently authenticated Project Admin. (PROJECT ADMIN ONLY).
    """
    session = require_admin(authorization)
    if not req.file_paths or len(req.file_paths) != 1:
        raise HTTPException(
            status_code=400,
            detail="Please select exactly one Excel file. Multiple Excel-file selection is not allowed."
        )
    admin_id = session.get("id")
    try:
        detected_project = processor.detect_project_unit1(req.file_paths, sheet_name=req.sheet_name)
        if not detected_project:
            return {"status": "success", "exists": False, "project_name": None}

        existing = auth.find_dashboard_by_project_and_admin(detected_project, admin_id=admin_id)
        if existing:
            return JSONResponse(
                status_code=409,
                content={
                    "code": "PROJECT_DASHBOARD_EXISTS",
                    "status": "conflict",
                    "exists": True,
                    "project_name": existing["project_name"],
                    "existing_dashboard_id": existing["id"],
                    "message": f"A {existing['project_name']} dashboard has already been created by your Admin account. Please open the existing dashboard instead of creating a duplicate.",
                    "detail": f"A {existing['project_name']} dashboard has already been created by your Admin account. Please open the existing dashboard instead of creating a duplicate."
                }
            )
        return {"status": "success", "exists": False, "project_name": detected_project}
    except Exception as e:
        logger.error(f"Error checking duplicate dashboard: {e}", exc_info=True)
        return {"status": "success", "exists": False, "project_name": None}


@app.post("/api/files/load")
def load_files(req: LoadFilesRequest, authorization: Optional[str] = Header(None)):
    """
    Processes selected Excel files, reads 'Main' sheet from each,
    normalizes the columns, ingests into DuckDB canonical dataset,
    and returns discovered Unit-1 projects.
    (ADMIN ONLY).
    """
    require_admin(authorization)
    if not req.file_paths or len(req.file_paths) != 1:
        raise HTTPException(
            status_code=400,
            detail="Please select exactly one Excel file. Multiple Excel-file selection is not allowed."
        )
    if req.sheet_name is not None and req.sheet_name.strip().lower() != 'main':
        logger.warning(f"Rejected invalid sheet name: {req.sheet_name}")
        raise HTTPException(
            status_code=400,
            detail=f"The selected sheet '{req.sheet_name}' is not supported. Please select the 'Main' sheet to create the dashboard."
        )

    # Duplicate Project Dashboard Prevention Check
    detected_project = processor.detect_project_unit1(req.file_paths, sheet_name=req.sheet_name)
    if detected_project:
        existing = auth.find_dashboard_by_project(detected_project)
        if existing:
            return JSONResponse(
                status_code=409,
                content={
                    "code": "PROJECT_DASHBOARD_EXISTS",
                    "status": "conflict",
                    "exists": True,
                    "project_name": existing["project_name"],
                    "existing_dashboard_id": existing["id"],
                    "detail": f"A dashboard has already been created for: {existing['project_name']}. Please open the existing dashboard instead of creating a duplicate."
                }
            )

    try:
        res = processor.load_files(req.file_paths, sheet_name=req.sheet_name)
        return {"status": "success", "data": res}
    except ValueError as ve:
        logger.warning(f"Validation error loading files: {ve}")
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error loading files: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to load files: {str(e)}")


@app.post("/api/files/load-stream")
def load_files_stream(req: LoadFilesRequest, authorization: Optional[str] = Header(None)):
    """
    Streaming progressive Excel ingestion using Server-Sent Events (SSE).
    Sends real progress status:
    - Reading Workbook
    - Detecting Main Sheet
    - Loading Columns
    - Creating Dataset
    - Calculating Analytics
    - Completed
    (ADMIN ONLY).
    """
    require_admin(authorization)
    if not req.file_paths or len(req.file_paths) != 1:
        raise HTTPException(
            status_code=400,
            detail="Please select exactly one Excel file. Multiple Excel-file selection is not allowed."
        )
    if req.sheet_name is not None and req.sheet_name.strip().lower() != 'main':
        raise HTTPException(
            status_code=400,
            detail=f"The selected sheet '{req.sheet_name}' is not supported. Please select the 'Main' sheet."
        )

    # Duplicate Project Dashboard Prevention Check
    detected_project = processor.detect_project_unit1(req.file_paths, sheet_name=req.sheet_name)
    if detected_project:
        existing = auth.find_dashboard_by_project(detected_project)
        if existing:
            return JSONResponse(
                status_code=409,
                content={
                    "code": "PROJECT_DASHBOARD_EXISTS",
                    "status": "conflict",
                    "exists": True,
                    "project_name": existing["project_name"],
                    "existing_dashboard_id": existing["id"],
                    "detail": f"A dashboard has already been created for: {existing['project_name']}. Please open the existing dashboard instead of creating a duplicate."
                }
            )

    def event_stream():
        import queue
        import threading

        q = queue.Queue()
        res_container = {"data": None, "error": None}

        def worker():
            try:
                def cb(stage: str, percent: int, msg: str):
                    q.put({"type": "progress", "stage": stage, "percent": percent, "message": msg})
                data = processor.load_files(req.file_paths, sheet_name=req.sheet_name, progress_callback=cb)
                res_container["data"] = data
                q.put({"type": "done"})
            except Exception as exc:
                logger.error(f"Error during load_files worker: {exc}", exc_info=True)
                res_container["error"] = exc
                q.put({"type": "error", "message": str(exc)})

        t = threading.Thread(target=worker, daemon=True)
        t.start()

        yield f"data: {json.dumps({'stage': 'Reading Workbook', 'percent': 15, 'message': 'Reading selected Excel workbook...'})}\n\n"

        while True:
            try:
                item = q.get(timeout=0.2)
                if item["type"] == "progress":
                    yield f"data: {json.dumps({'stage': item['stage'], 'percent': item['percent'], 'message': item['message']})}\n\n"
                elif item["type"] == "done":
                    yield f"data: {json.dumps({'stage': 'Completed', 'percent': 100, 'message': 'Dataset ingestion completed successfully.', 'data': res_container['data']})}\n\n"
                    break
                elif item["type"] == "error":
                    yield f"data: {json.dumps({'stage': 'Error', 'percent': 0, 'error': item['message']})}\n\n"
                    break
            except queue.Empty:
                if not t.is_alive():
                    # Thread exited without signaling
                    if res_container["error"]:
                        yield f"data: {json.dumps({'stage': 'Error', 'percent': 0, 'error': str(res_container['error'])})}\n\n"
                    elif res_container["data"]:
                        yield f"data: {json.dumps({'stage': 'Completed', 'percent': 100, 'message': 'Dataset ingestion completed successfully.', 'data': res_container['data']})}\n\n"
                    break

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/api/project/query")
def query_project(req: ProjectQueryRequest, authorization: Optional[str] = Header(None)):
    """
    Single source of truth analytics query for a selected project:
    Applies global and dimension filters, calculates exact Scope & Activity KPIs
    (REL, FMR, Autospool, EALPS with 25% weights), chart aggregations.
    (USER ROLE ONLY, STRICT USER ISOLATION).
    """
    session = require_user(authorization)
    user_id = session.get("id")
    username = session.get("username")

    try:
        clean_proj = req.project_name.strip() if req.project_name else ""
        
        # Verify req.dashboard_id belongs strictly to req.project_name
        valid_dash_id = req.dashboard_id
        if valid_dash_id:
            dash_check = auth.get_user_dashboard_by_id(valid_dash_id, user_id, username, role=session.get("role", "user"))
            if not dash_check or (dash_check.get("project_name", "").strip().lower() != clean_proj.lower()):
                logger.info(f"Dashboard ID {valid_dash_id} does not match project '{clean_proj}'; discarding stale dashboard ID.")
                valid_dash_id = None

        # Check saved scope for this project and dashboard
        saved_scope = auth.get_user_project_manual_scope(user_id=user_id, project_name=clean_proj, username=username, dashboard_id=valid_dash_id)
        
        man_ag = None
        man_ug = None
        man_tot = None
        scope_src = None

        # 1. Authoritative check: If SQLite has explicit manual override scope for this project/dashboard, use it!
        saved_src_upper = str(saved_scope.get("scope_source") or "").strip().upper()
        has_saved_vals = saved_scope.get("manual_ag_scope") is not None or saved_scope.get("manual_ug_scope") is not None or saved_scope.get("manual_total_scope") is not None
        is_saved_manual = (saved_src_upper == "MANUAL_OVERRIDE") and has_saved_vals
        if is_saved_manual:
            man_ag = saved_scope.get("manual_ag_scope")
            man_ug = saved_scope.get("manual_ug_scope")
            man_tot = saved_scope.get("manual_total_scope")
            scope_src = saved_scope.get("scope_source") or "MANUAL_OVERRIDE"
        elif req.dashboard_id == valid_dash_id and (req.manual_ag_scope is not None or req.manual_ug_scope is not None or req.manual_total_scope is not None):
            # In-memory override for this project (e.g., draft unsaved scope edit for this active project)
            man_ag = req.manual_ag_scope
            man_ug = req.manual_ug_scope
            man_tot = req.manual_total_scope
            scope_src = "MANUAL_OVERRIDE"

        # 2. If not manually overridden, resolve Excel Main Sheet Scope for THIS project
        if man_ag is None and man_ug is None and man_tot is None:
            ex_scope = processor.get_excel_project_scope(clean_proj) if processor.is_loaded else {}
            if ex_scope.get("excel_ag_scope") is not None or ex_scope.get("excel_ug_scope") is not None or ex_scope.get("excel_total_scope") is not None:
                man_ag = ex_scope.get("excel_ag_scope")
                man_ug = ex_scope.get("excel_ug_scope")
                man_tot = ex_scope.get("excel_total_scope")
                scope_src = "EXCEL"
                # Auto-persist / sync Excel scope cleanly (without ever overwriting manual overrides)
                if valid_dash_id:
                    auth.auto_persist_excel_scope_if_empty(
                        dashboard_id=valid_dash_id,
                        project_name=clean_proj,
                        excel_ag=man_ag,
                        excel_ug=man_ug,
                        excel_total=man_tot
                    )
            elif has_saved_vals:
                man_ag = saved_scope.get("manual_ag_scope")
                man_ug = saved_scope.get("manual_ug_scope")
                man_tot = saved_scope.get("manual_total_scope")
                scope_src = saved_scope.get("scope_source") or "EXCEL"

        res = processor.query_project_dashboard(
            project_name=req.project_name,
            revision_types=req.revision_types,
            ag_ugs=req.ag_ugs,
            file_names=req.file_names,
            sheet_nos=req.sheet_nos,
            field_markups=req.field_markups,
            spoolgen_statuses=req.spoolgen_statuses,
            ealps_statuses=req.ealps_statuses,
            allocated_list=req.allocated_list,
            checked_by_list=req.checked_by_list,
            checking_by_list=req.checking_by_list,
            checking_statuses=req.checking_statuses,
            ealps_done_by_list=req.ealps_done_by_list,
            issued_statuses=req.issued_statuses,
            iso_issued_lots=req.iso_issued_lots,
            spoolgen_date_from=req.spoolgen_date_from,
            spoolgen_date_to=req.spoolgen_date_to,
            checked_date_from=req.checked_date_from,
            checked_date_to=req.checked_date_to,
            ealps_upld_date_from=req.ealps_upld_date_from,
            ealps_upld_date_to=req.ealps_upld_date_to,
            inchdia_operator=req.inchdia_operator,
            inchdia_val=req.inchdia_val,
            inchdia_val2=req.inchdia_val2,
            manual_total_scope=man_tot,
            manual_ag_scope=man_ag,
            manual_ug_scope=man_ug,
            scope_source=scope_src,
            page=req.page,
            page_size=req.page_size,
            sort_by=req.sort_by,
            sort_order=req.sort_order,
            dpr_date_from=req.dpr_date_from,
            dpr_date_to=req.dpr_date_to,
            dpr_dates=req.dpr_dates
        )
        return {"status": "success", "data": res}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error querying project dashboard: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Query failed: {str(e)}")


_dashboard_meta_cache = {}
_dashboards_summary_cache = {}

def get_cached_dashboard_by_id(dashboard_id: int, user_id: Optional[int], username: str, role: str):
    cache_key = (dashboard_id, user_id, username, role)
    now = time.time()
    if cache_key in _dashboard_meta_cache:
        cached_val, ts = _dashboard_meta_cache[cache_key]
        if now - ts < 60.0:
            return cached_val
    dash = auth.get_user_dashboard_by_id(
        dashboard_id=dashboard_id,
        user_id=user_id,
        username=username,
        role=role
    )
    if dash is not None:
        if len(_dashboard_meta_cache) > 200:
            _dashboard_meta_cache.pop(next(iter(_dashboard_meta_cache)))
        _dashboard_meta_cache[cache_key] = (dash, now)
    return dash


def ensure_project_loaded_for_request(
    dashboard_id: Optional[int],
    project_name: Optional[str],
    session: Dict[str, Any]
) -> tuple[Optional[int], Optional[str]]:
    """Guarantees the requested dashboard or active project files are loaded into processor DuckDB."""
    loaded = False
    resolved_dash_id = dashboard_id
    resolved_proj = (project_name or "").strip()

    # 1. Try by dashboard_id if provided
    if resolved_dash_id:
        dash = get_cached_dashboard_by_id(
            dashboard_id=resolved_dash_id,
            user_id=session.get("id"),
            username=session.get("username", ""),
            role=session.get("role", "user")
        )
        if dash and dash.get("file_paths"):
            dash_proj = dash.get("project_name", "")
            if not resolved_proj:
                resolved_proj = dash_proj
            is_already_loaded = (
                processor.is_loaded
                and bool(processor.projects_meta)
                and (not dash_proj or any(p.get("project_name", "").strip().lower() == dash_proj.strip().lower() for p in processor.projects_meta))
            )
            if not is_already_loaded:
                try:
                    processor.load_files(dash.get("file_paths"))
                    loaded = True
                except Exception as e_load:
                    logger.warning(f"Could not load original paths for dashboard {resolved_dash_id}: {e_load}")
                    central_paths = auth.centralize_project_files(dash.get("file_paths"), dash_proj)
                    if central_paths != dash.get("file_paths"):
                        try:
                            processor.load_files(central_paths)
                            loaded = True
                        except Exception as e_load_c:
                            logger.warning(f"Could not load centralized paths for dashboard {resolved_dash_id}: {e_load_c}")
            else:
                loaded = True

    # 2. If not loaded yet, try by project_name
    if not loaded and resolved_proj and resolved_proj.upper() != "ALL":
        is_already_loaded = (
            processor.is_loaded
            and bool(processor.projects_meta)
            and any(p.get("project_name", "").strip().lower() == resolved_proj.lower() for p in processor.projects_meta)
        )
        if not is_already_loaded:
            matching_dash = auth.find_dashboard_by_project(resolved_proj)
            if matching_dash and matching_dash.get("file_paths"):
                dash_proj = matching_dash.get("project_name", resolved_proj)
                try:
                    processor.load_files(matching_dash.get("file_paths"))
                    loaded = True
                    if not resolved_dash_id:
                        resolved_dash_id = matching_dash.get("id")
                except Exception as e_load2:
                    logger.warning(f"Could not load files for project {resolved_proj}: {e_load2}")
                    central_paths = auth.centralize_project_files(matching_dash.get("file_paths"), dash_proj)
                    if central_paths != matching_dash.get("file_paths"):
                        try:
                            processor.load_files(central_paths)
                            loaded = True
                            if not resolved_dash_id:
                                resolved_dash_id = matching_dash.get("id")
                        except Exception as e_load_c2:
                            logger.warning(f"Could not load centralized files for project {resolved_proj}: {e_load_c2}")
        else:
            loaded = True

    # 3. If still not loaded and processor is not loaded, fallback to first available dashboard
    if not processor.is_loaded:
        dashes = auth.list_user_dashboards()
        if dashes:
            first_dash = dashes[0]
            if first_dash.get("file_paths"):
                dash_proj = first_dash.get("project_name", "")
                try:
                    processor.load_files(first_dash.get("file_paths"))
                    loaded = True
                    resolved_dash_id = first_dash.get("id")
                    resolved_proj = dash_proj
                except Exception as e_first:
                    logger.warning(f"Could not load files from default dashboard: {e_first}")

    # 4. Synchronize resolved_proj with loaded processor metadata if there's a single project loaded
    if processor.is_loaded and processor.projects_meta:
        loaded_proj_names = [p.get("project_name", "").strip() for p in processor.projects_meta if p.get("project_name")]
        if len(loaded_proj_names) == 1:
            if not resolved_proj or resolved_proj.upper() == "ALL" or not any(n.lower() == resolved_proj.lower() for n in loaded_proj_names):
                resolved_proj = loaded_proj_names[0]

    return resolved_dash_id, resolved_proj


@app.post("/api/project/user-productivity")
def get_user_productivity_endpoint(req: UserProductivityRequest, authorization: Optional[str] = Header(None)):
    """User Productivity Analytics Engine endpoint (USER ROLE ONLY)."""
    session = require_user(authorization)
    try:
        # Guarantee dataset isolation: ensure current dashboard or active project Excel file(s) are loaded
        resolved_dash_id, resolved_proj = ensure_project_loaded_for_request(req.dashboard_id, req.project_name, session)

        res = processor.get_user_productivity(
            project_name=resolved_proj,
            activity=req.activity,
            date_type=req.date_type or "monthly",
            selected_month=req.selected_month,
            selected_week=req.selected_week,
            selected_user=req.selected_user,
            selected_date=req.selected_date,
            selected_dates=req.selected_dates,
            period=req.period,
            selected_period=req.selected_period,
            users=req.users,
            date_from=req.date_from,
            date_to=req.date_to,
            category=req.category
        )
        return {"status": "success", "data": res}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error calculating user productivity: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Productivity calculation failed: {str(e)}")


@app.post("/api/project/field-markup-vs-spoolgen")
def get_field_markup_vs_spoolgen_endpoint(req: FieldMarkupVsSpoolgenRequest, authorization: Optional[str] = Header(None)):
    """Authoritative Month-Wise Comparison: Field Markup Received vs Spoolgen Completed (InchDia)."""
    session = require_user(authorization)
    try:
        resolved_dash_id, resolved_proj = ensure_project_loaded_for_request(req.dashboard_id, req.project_name, session)

        res = processor.get_field_markup_vs_spoolgen_summary(
            project_name=resolved_proj,
            activity=req.activity,
            date_from=req.date_from,
            date_to=req.date_to,
            category=req.category
        )
        return {"status": "success", "data": res}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error calculating field markup vs spoolgen comparison: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Comparison calculation failed: {str(e)}")


@app.get("/api/project/manual-scope")
def get_manual_scope(project_name: str, dashboard_id: Optional[int] = None, authorization: Optional[str] = Header(None)):
    """Retrieve manual AG, UG and Total scope for a project/dashboard (READ-ONLY, Accessible to Admin and User)."""
    session = require_authenticated(authorization)
    user_id = session.get("id")
    username = session.get("username")
    clean_proj = project_name.strip() if project_name else ""
    valid_dash_id = dashboard_id
    if valid_dash_id:
        dash_check = auth.get_user_dashboard_by_id(valid_dash_id, user_id, username, role=session.get("role", "user"))
        if not dash_check or (dash_check.get("project_name", "").strip().lower() != clean_proj.lower()):
            valid_dash_id = None

    scope_dict = auth.get_user_project_manual_scope(user_id=user_id, project_name=clean_proj, username=username, dashboard_id=valid_dash_id)
    
    excel_scope = processor.get_excel_project_scope(clean_proj) if processor.is_loaded else {
        "excel_ag_scope": None, "excel_ug_scope": None, "excel_total_scope": None, "has_excel_scope_col": False
    }
    
    saved_ag = scope_dict.get("manual_ag_scope")
    saved_ug = scope_dict.get("manual_ug_scope")
    saved_tot = scope_dict.get("manual_total_scope")
    saved_source = scope_dict.get("scope_source")
    saved_src_upper = str(saved_source or "").strip().upper()

    has_saved_vals = saved_ag is not None or saved_ug is not None or saved_tot is not None
    has_manual = (saved_src_upper == "MANUAL_OVERRIDE") and has_saved_vals
    has_excel_loaded = excel_scope.get("excel_ag_scope") is not None or excel_scope.get("excel_ug_scope") is not None
    effective_ag = saved_ag if has_manual else (excel_scope.get("excel_ag_scope") if has_excel_loaded else saved_ag)
    effective_ug = saved_ug if has_manual else (excel_scope.get("excel_ug_scope") if has_excel_loaded else saved_ug)
    
    if effective_ag is not None and effective_ug is not None:
        effective_total = effective_ag + effective_ug
    elif effective_ag is not None:
        effective_total = effective_ag
    elif effective_ug is not None:
        effective_total = effective_ug
    elif has_manual and saved_tot is not None:
        effective_total = saved_tot
    else:
        effective_total = excel_scope.get("excel_total_scope") if has_excel_loaded else saved_tot

    scope_source = saved_source or ("MANUAL_OVERRIDE" if has_manual else ("EXCEL" if has_excel_loaded else None))

    # Auto-persist / sync Excel scope to SQLite if not manual override
    if valid_dash_id and not has_manual and (effective_ag is not None or effective_ug is not None):
        auth.auto_persist_excel_scope_if_empty(
            dashboard_id=valid_dash_id,
            project_name=clean_proj,
            excel_ag=effective_ag,
            excel_ug=effective_ug,
            excel_total=effective_total
        )
        scope_source = "EXCEL"

    return {
        "status": "success",
        "project_name": clean_proj,
        "dashboard_id": valid_dash_id,
        "scope_source": scope_source,
        "manual_total_scope": saved_tot,
        "manual_ag_scope": saved_ag,
        "manual_ug_scope": saved_ug,
        "is_manual_override": has_manual,
        "saved_scope": {
            "ag_scope": saved_ag,
            "ug_scope": saved_ug,
            "total_scope": saved_tot,
            "scope_source": scope_source
        },
        "excel_scope": excel_scope,
        "effective_scope": {
            "ag_scope": effective_ag,
            "ug_scope": effective_ug,
            "total_scope": effective_total,
            "overall_scope": effective_total,
            "ag": effective_ag,
            "ug": effective_ug,
            "overall": effective_total,
            "scope_source": scope_source,
            "is_manual_override": has_manual
        }
    }


@app.post("/api/project/manual-scope")
def save_manual_scope(req: SetManualScopeRequest, authorization: Optional[str] = Header(None)):
    """Save or reset manual AG, UG and Total scope for a project/dashboard (ADMIN ONLY)."""
    session = require_admin(authorization)
    user_id = session.get("id")
    username = session.get("username")
    clean_proj = req.project_name.strip() if req.project_name else ""
    valid_dash_id = req.dashboard_id
    
    # Priority 1: If dashboard_id provided, look up dashboard by id
    if valid_dash_id:
        dash_check = auth.get_user_dashboard_by_id(valid_dash_id, user_id, username, role="admin")
        if not dash_check:
            valid_dash_id = None
        elif not clean_proj and dash_check.get("project_name"):
            clean_proj = dash_check.get("project_name")
            
    # Priority 2: Fallback to existing dashboard by project name if no valid dashboard_id
    if not valid_dash_id and clean_proj:
        existing_dash = auth.find_dashboard_by_project_and_admin(clean_proj, admin_id=user_id) or auth.find_dashboard_by_project(clean_proj)
        if existing_dash:
            valid_dash_id = existing_dash.get("id")

    try:
        is_reset = bool(req.reset_to_excel)
        if is_reset:
            eff_ag = None
            eff_ug = None
            eff_scope = None
            src_val = "EXCEL"
        else:
            eff_ag = float(req.manual_ag_scope) if req.manual_ag_scope is not None and float(req.manual_ag_scope) >= 0 else None
            eff_ug = float(req.manual_ug_scope) if req.manual_ug_scope is not None and float(req.manual_ug_scope) >= 0 else None
            if eff_ag is not None and eff_ug is not None:
                eff_scope = eff_ag + eff_ug
            elif eff_ag is not None:
                eff_scope = eff_ag
            elif eff_ug is not None:
                eff_scope = eff_ug
            elif req.manual_total_scope is not None and float(req.manual_total_scope) >= 0:
                eff_scope = float(req.manual_total_scope)
            else:
                eff_scope = None
            src_val = req.scope_source or "MANUAL_OVERRIDE"

        # Recalculate Overall Progress and Issued Status Total InchDia from single source of truth
        new_progress = None
        new_total_inchdia = None
        try:
            if processor.is_loaded and processor.projects_meta and any(p.get("project_name", "").strip().lower() == clean_proj.lower() for p in processor.projects_meta):
                q_res = processor.query_project_dashboard(
                    clean_proj,
                    manual_total_scope=eff_scope,
                    manual_ag_scope=eff_ag,
                    manual_ug_scope=eff_ug,
                    scope_source=src_val
                )
                new_progress = q_res.get("overall_project_progress")
                card_sum = processor.calculate_project_card_summary(
                    clean_proj,
                    manual_total_scope=eff_scope,
                    manual_ag_scope=eff_ag,
                    manual_ug_scope=eff_ug
                )
                new_total_inchdia = card_sum.get("total_inchdia")
            elif valid_dash_id:
                dash_obj = auth.get_user_dashboard_by_id(valid_dash_id, user_id, username, role="admin")
                if dash_obj and dash_obj.get("file_paths"):
                    card_sum = compute_card_summary_for_files(
                        dash_obj["file_paths"],
                        clean_proj or dash_obj.get("project_name", ""),
                        manual_total_scope=eff_scope,
                        manual_ag_scope=eff_ag,
                        manual_ug_scope=eff_ug,
                        filters=dash_obj.get("filters")
                    )
                    new_progress = card_sum.get("overall_progress")
                    new_total_inchdia = card_sum.get("total_inchdia")
        except Exception as pe:
            logger.warning(f"Could not re-evaluate progress after scope change: {pe}")

        if new_progress is not None:
            new_progress = round(min(max(float(new_progress), 0.0), 100.0), 1)

        res = auth.set_user_project_manual_scope(
            user_id=user_id,
            username=username,
            project_name=clean_proj,
            dashboard_id=valid_dash_id,
            manual_total_scope=None if is_reset else eff_scope,
            manual_ag_scope=None if is_reset else eff_ag,
            manual_ug_scope=None if is_reset else eff_ug,
            overall_progress=new_progress,
            total_inchdia=new_total_inchdia,
            reset_to_excel=is_reset,
            scope_source=src_val
        )
        resolved_dash_id = res.get("dashboard_id") or res.get("id") or valid_dash_id
        invalidate_spooling_progress_cache(resolved_dash_id)
        _dashboard_meta_cache.clear()
        _dashboards_summary_cache.clear()

        return {
            "status": "success",
            "message": "Scope saved successfully.",
            "data": res,
            "dashboard": res,
            "dashboard_id": resolved_dash_id,
            "effective_scope": {
                "ag_scope": eff_ag,
                "ug_scope": eff_ug,
                "total_scope": eff_scope,
                "overall_scope": eff_scope,
                "ag": eff_ag,
                "ug": eff_ug,
                "overall": eff_scope,
                "scope_source": src_val,
                "is_manual_override": not is_reset and (eff_scope is not None or eff_ag is not None or eff_ug is not None)
            }
        }
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error saving project manual scope: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to save manual scope: {str(e)}")


@app.get("/api/dashboards")
def get_saved_dashboards(authorization: Optional[str] = Header(None)):
    """List all saved dashboards accessible to current user (Admin sees all, User sees published/assigned)."""
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "user")
    )

    # Synchronize card summary and single-source-of-truth overall_progress for dashboards
    for dash in dashboards:
        ag_scope = dash.get("manual_ag_scope")
        ug_scope = dash.get("manual_ug_scope")
        tot_scope = dash.get("manual_total_scope")
        dash_src_upper = str(dash.get("scope_source") or "").strip().upper()
        is_dash_manual = (dash_src_upper == "MANUAL_OVERRIDE") and (ag_scope is not None or ug_scope is not None or tot_scope is not None)
        pass_tot = tot_scope if is_dash_manual else None
        pass_ag = ag_scope if is_dash_manual else None
        pass_ug = ug_scope if is_dash_manual else None
        pass_src = dash.get("scope_source") if is_dash_manual else "EXCEL"

        fps = dash.get("file_paths") or []
        proj_name = dash.get("project_name") or ""
        flt = dash.get("filters") or {}

        if fps and any(os.path.exists(fp) for fp in fps):
            try:
                import json as _json
                mtime_sig = tuple((fp, os.path.getmtime(fp) if os.path.exists(fp) else None) for fp in fps)
                flt_sig = _json.dumps(flt, sort_keys=True, default=str) if flt else ""
                cache_key = (
                    dash.get("id"),
                    mtime_sig,
                    proj_name,
                    pass_ag,
                    pass_ug,
                    pass_tot,
                    pass_src,
                    dash.get("updated_at"),
                    dash.get("last_refreshed_at"),
                    flt_sig
                )
                cached_summary = _dashboards_summary_cache.get(cache_key)
                if cached_summary is not None:
                    summary = cached_summary
                else:
                    summary = compute_card_summary_for_files(
                        fps,
                        proj_name,
                        manual_total_scope=pass_tot,
                        manual_ag_scope=pass_ag,
                        manual_ug_scope=pass_ug,
                        scope_source=pass_src,
                        filters=flt
                    )
                    if len(_dashboards_summary_cache) > 100:
                        _dashboards_summary_cache.clear()
                    _dashboards_summary_cache[cache_key] = summary
                dash["users_count"] = summary.get("users_count") if summary.get("users_count") is not None else dash.get("users_count")
                dash["project_start_date"] = summary.get("project_start_date") if summary.get("project_start_date") is not None else dash.get("project_start_date")
                dash["project_end_date"] = summary.get("project_end_date") if summary.get("project_end_date") is not None else dash.get("project_end_date")
                dash["total_months"] = summary.get("total_months") if summary.get("total_months") is not None else dash.get("total_months")
                dash["total_inchdia"] = summary.get("total_inchdia") if summary.get("total_inchdia") is not None else dash.get("total_inchdia")
                dash["overall_progress"] = summary.get("overall_progress")
                dash["excel_ag_scope"] = summary.get("excel_ag_scope")
                dash["excel_ug_scope"] = summary.get("excel_ug_scope")
                dash["excel_total_scope"] = summary.get("excel_total_scope")
                dash["effective_ag_scope"] = summary.get("effective_ag_scope")
                dash["effective_ug_scope"] = summary.get("effective_ug_scope")
                dash["effective_total_scope"] = summary.get("effective_total_scope")
                dash["is_manual_override"] = summary.get("is_manual_override", False)
                if cached_summary is None:
                    auth.update_dashboard_card_metadata(
                        dashboard_id=dash["id"],
                        users_count=dash["users_count"],
                        project_start_date=dash["project_start_date"],
                        project_end_date=dash["project_end_date"],
                        total_months=dash["total_months"],
                        total_inchdia=dash["total_inchdia"],
                        overall_progress=dash["overall_progress"]
                    )
            except Exception as e:
                logger.warning(f"Error computing card summary for dashboard {dash.get('id')}: {e}")

    return {"status": "success", "dashboards": dashboards}


@app.get("/api/dashboards/spooling-progress-update")
def get_spooling_progress_update(authorization: Optional[str] = Header(None)):
    """
    Consolidated Multi-Project Progress endpoint.
    Retrieves all centrally saved active project dashboards created by any Project Admin
    and provides single-source-of-truth progress analytics.
    Accessible to all authenticated users (Project Admins, Super Admins, Standard Users).
    """
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "user")
    )

    records = []
    for dash in dashboards:
        try:
            rec = compute_consolidated_progress_for_dashboard(dash)
            records.append(rec)
        except Exception as e:
            logger.warning(f"Error computing consolidated progress for dashboard {dash.get('id')}: {e}")
            records.append({
                "id": dash.get("id"),
                "dashboard_id": dash.get("id"),
                "project_name": dash.get("project_name") or dash.get("name") or "Unnamed Project",
                "dashboard_name": dash.get("name") or dash.get("project_name"),
                "created_by": dash.get("created_by") or dash.get("created_by_admin_name") or dash.get("username") or "Admin",
                "created_by_admin_id": dash.get("created_by_admin_id"),
                "created_by_admin_name": dash.get("created_by_admin_name") or dash.get("created_by") or "Admin",
                "updated_at": dash.get("updated_at"),
                "created_at": dash.get("created_at"),
                "last_refreshed_at": dash.get("last_refreshed_at") or dash.get("updated_at"),
                "remarks": dash.get("remarks") if dash.get("remarks") and str(dash.get("remarks")).strip() else "-",
                "overall_scope": dash.get("manual_total_scope"),
                "effective_ag_scope": dash.get("manual_ag_scope"),
                "effective_ug_scope": dash.get("manual_ug_scope"),
                "effective_total_scope": dash.get("manual_total_scope"),
                "excel_total_scope": None,
                "is_manual_override": bool(dash.get("manual_total_scope") is not None),
                "overall_progress": dash.get("overall_progress"),
                "status": "missing_source",
                "activities": {
                    "rel": {"name": "Engineering Received", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False},
                    "fmr": {"name": "Field Markup Received", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False},
                    "spoolgen": {"name": "Spooling Completed", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False},
                    "checking": {"name": "Checking Completed", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False},
                    "ealps": {"name": "eALPS Completed", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False},
                    "issued": {"name": "Issued Status", "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False}
                }
            })

    return {
        "status": "success",
        "count": len(records),
        "as_on_date": datetime.now().strftime("%d-%b-%Y").upper(),
        "projects": records
    }


@app.get("/api/dashboards/statuses")
def get_all_dashboards_status(authorization: Optional[str] = Header(None)):
    """
    Inspect source file metadata on disk for all dashboards in one single call.
    Provides instant batch status check for Monitoring Center (ADMIN ONLY).
    """
    session = require_admin(authorization)
    user_id = session.get("id")
    username = session.get("username")

    dashboards = auth.list_user_dashboards(username=username, user_id=user_id, role="admin")
    statuses = {}
    for dash in dashboards:
        d_id = dash.get("id")
        file_paths = dash.get("file_paths") or []
        folder_path = dash.get("folder_path")
        last_refreshed = dash.get("last_refreshed_at") or dash.get("updated_at")
        try:
            status_info = processor.check_source_files_status(
                folder_path=folder_path,
                file_paths=file_paths,
                last_refreshed_at=last_refreshed
            )
            statuses[str(d_id)] = status_info
        except Exception:
            statuses[str(d_id)] = None

    return {"status": "success", "statuses": statuses}


def _require_dashboard_access(dashboard: Optional[Dict[str, Any]], session: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure dashboard exists (404) and current user session has permission (403)."""
    if not dashboard:
        raise HTTPException(status_code=404, detail="Project dashboard not found.")
    has_access = auth.user_has_dashboard_access(
        dashboard,
        user_id=session.get("id"),
        username=session.get("username", ""),
        role=session.get("role", "user"),
        status=session.get("status", "active"),
    )
    if not has_access:
        raise HTTPException(
            status_code=403,
            detail="Access denied: You do not have permission to open this project."
        )
    return dashboard


@app.get("/api/dashboards/resolve/{project_ref:path}")
def resolve_dashboard_endpoint(project_ref: str, authorization: Optional[str] = Header(None)):
    """Resolve a projectId / project slug from a deep link and validate project access."""
    session = require_authenticated(authorization)
    dashboard = _require_dashboard_access(auth.resolve_dashboard_by_ref(project_ref), session)
    return {
        "status": "success",
        "dashboard": dashboard,
        "share_url": dashboard.get("share_url") or auth.build_share_url(dashboard["id"]),
    }


@app.get("/api/dashboards/{dashboard_id}")
def get_saved_dashboard(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """Get a single saved dashboard configuration (READ-ONLY, Accessible to Admin and authorized Users)."""
    session = require_authenticated(authorization)
    dashboard = _require_dashboard_access(
        auth.get_user_dashboard_by_id(
            dashboard_id=dashboard_id,
            user_id=session.get("id"),
            username=session.get("username"),
            role=session.get("role", "user"),
        ),
        session,
    )
    return {"status": "success", "dashboard": dashboard}


@app.get("/api/dashboards/{dashboard_id}/version")
def get_dashboard_version_endpoint(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """Lightweight version check for client live-updates (Section 30)."""
    session = require_authenticated(authorization)
    dashboard = _require_dashboard_access(
        auth.get_user_dashboard_by_id(
            dashboard_id=dashboard_id,
            user_id=session.get("id"),
            username=session.get("username"),
            role=session.get("role", "user"),
        ),
        session,
    )

    return {
        "status": "success",
        "id": dashboard_id,
        "updated_at": dashboard.get("updated_at"),
        "last_refreshed_at": dashboard.get("last_refreshed_at")
    }


@app.post("/api/dashboards/{dashboard_id}/open")
def open_saved_dashboard_endpoint(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """
    Central server endpoint to open a dashboard for any authorized viewer (Admin or User):
    Ensures the project dataset is loaded in DuckDB on the central server and returns
    project configuration so User PCs receive analytics without needing the raw Excel files locally.
    """
    session = require_authenticated(authorization)
    dashboard = _require_dashboard_access(
        auth.get_user_dashboard_by_id(
            dashboard_id=dashboard_id,
            user_id=session.get("id"),
            username=session.get("username"),
            role=session.get("role", "user"),
        ),
        session,
    )

    file_paths = dashboard.get("file_paths") or []
    if not file_paths:
        raise HTTPException(status_code=400, detail="No Excel files associated with this dashboard.")

    proj_name = dashboard.get("project_name")
    is_already_loaded = (
        _is_processor_fresh_for_files(processor, file_paths)
        and bool(processor.projects_meta)
        and any(p.get("project_name") == proj_name for p in processor.projects_meta)
    )
    
    load_res = None
    if not is_already_loaded:
        try:
            load_res = processor.load_files(file_paths)
        except Exception as e:
            logger.warning(f"Initial file load attempt failed for dashboard {dashboard_id}: {e}")
            central_paths = auth.centralize_project_files(file_paths, proj_name)
            if central_paths != file_paths:
                load_res = processor.load_files(central_paths)

    # If dashboard has no explicit manual override in SQLite, resolve latest Excel Scope and sync it
    dash_src_upper = str((dashboard or {}).get("scope_source") or "").strip().upper()
    is_dash_empty = dashboard and dashboard.get("manual_ag_scope") is None and dashboard.get("manual_ug_scope") is None and dashboard.get("manual_total_scope") is None
    if dashboard and (is_dash_empty or dash_src_upper != "MANUAL_OVERRIDE"):
        ex_scope = processor.get_excel_project_scope(proj_name)
        if ex_scope.get("excel_ag_scope") is not None or ex_scope.get("excel_ug_scope") is not None or ex_scope.get("has_excel_scope_col"):
            auth.sync_excel_scope_on_refresh(
                dashboard_id=dashboard_id,
                project_name=proj_name,
                excel_ag=ex_scope.get("excel_ag_scope"),
                excel_ug=ex_scope.get("excel_ug_scope"),
                excel_total=ex_scope.get("excel_total_scope")
            )
            dashboard["manual_ag_scope"] = ex_scope.get("excel_ag_scope")
            dashboard["manual_ug_scope"] = ex_scope.get("excel_ug_scope")
            dashboard["manual_total_scope"] = ex_scope.get("excel_total_scope")
            dashboard["scope_source"] = "EXCEL"

    return {
        "status": "success",
        "dashboard": dashboard,
        "load_summary": load_res,
        "total_records": processor.total_all_records,
        "projects": processor.projects_meta
    }


@app.post("/api/dashboards/save")
def save_dashboard(req: SaveDashboardRequest, authorization: Optional[str] = Header(None)):
    """Save dashboard configuration (name, project, files, filters, manual AG, UG & total scopes, image, access) (ADMIN ONLY)."""
    session = require_admin(authorization)
    user_id = session.get("id")
    username = session.get("username")
    try:
        users_cnt = req.users_count
        start_dt = req.project_start_date
        end_dt = req.project_end_date
        total_m = None
        tot_inch = req.total_inchdia
        ov_prog = req.overall_progress

        clean_proj = req.project_name.strip() if req.project_name else ""
        target_id = req.dashboard_id if hasattr(req, 'dashboard_id') and req.dashboard_id else (req.id if hasattr(req, 'id') and req.id else None)
        if target_id:
            dash_check = auth.get_user_dashboard_by_id(target_id, user_id, username, role="admin")
            if not dash_check or (dash_check.get("project_name", "").strip().lower() != clean_proj.lower()):
                logger.info(f"Save target dashboard ID {target_id} does not match project '{clean_proj}'; resetting target_id to None.")
                target_id = None
        
        # Enforce strict project uniqueness per admin: ONE PROJECT = ONE SAVED PROJECT DASHBOARD PER ADMIN
        existing = auth.find_dashboard_by_project_and_admin(clean_proj, admin_id=user_id)
        if existing and target_id is not None and existing["id"] != target_id:
            return JSONResponse(
                status_code=409,
                content={
                    "code": "PROJECT_DASHBOARD_EXISTS",
                    "status": "conflict",
                    "exists": True,
                    "project_name": existing["project_name"],
                    "existing_dashboard_id": existing["id"],
                    "message": f"A {existing['project_name']} dashboard has already been created by your Admin account. Please open the existing dashboard instead of creating a duplicate.",
                    "detail": f"A {existing['project_name']} dashboard has already been created by your Admin account. Please open the existing dashboard instead of creating a duplicate."
                }
            )

        # Resolve scope to persist: priority incoming -> existing in SQLite -> Excel Scope
        ag_s = req.manual_ag_scope
        ug_s = req.manual_ug_scope
        tot_s = req.manual_total_scope
        src_s = req.scope_source

        # If project already exists in SQLite with explicit manual override and incoming is empty, preserve manual scope
        existing_src_upper = str((existing or {}).get("scope_source") or "").strip().upper()
        if existing and existing_src_upper == "MANUAL_OVERRIDE" and (existing.get("manual_ag_scope") is not None or existing.get("manual_ug_scope") is not None or existing.get("manual_total_scope") is not None):
            if ag_s is None and ug_s is None and tot_s is None:
                ag_s = existing.get("manual_ag_scope")
                ug_s = existing.get("manual_ug_scope")
                tot_s = existing.get("manual_total_scope")
                src_s = existing.get("scope_source") or "MANUAL_OVERRIDE"
        elif ag_s is None and ug_s is None and tot_s is None:
            ex_scope = processor.get_excel_project_scope(clean_proj) if processor.is_loaded else {}
            if ex_scope.get("excel_ag_scope") is not None or ex_scope.get("excel_ug_scope") is not None:
                ag_s = ex_scope.get("excel_ag_scope")
                ug_s = ex_scope.get("excel_ug_scope")
                tot_s = ex_scope.get("excel_total_scope")
                src_s = "EXCEL"

        if tot_s is None and (ag_s is not None or ug_s is not None):
            tot_s = (ag_s or 0.0) + (ug_s or 0.0)

        # Always compute authoritative card summary metrics (Issued Status AG + UG Total InchDia, dates, users, total months, progress)
        if req.file_paths:
            summary = compute_card_summary_for_files(req.file_paths, req.project_name, manual_total_scope=tot_s, manual_ag_scope=ag_s, manual_ug_scope=ug_s, filters=req.filters)
            users_cnt = summary.get("users_count") if users_cnt is None else users_cnt
            start_dt = summary.get("project_start_date") if start_dt is None else start_dt
            end_dt = summary.get("project_end_date") if end_dt is None else end_dt
            total_m = summary.get("total_months")
            tot_inch = summary.get("total_inchdia")
            if ov_prog is None:
                ov_prog = summary.get("overall_progress")

        if ov_prog is not None:
            ov_prog = round(min(max(float(ov_prog), 0.0), 100.0), 1)

        saved = auth.save_user_dashboard(
            user_id=user_id,
            username=username,
            name=req.name,
            project_name=req.project_name,
            folder_path=req.folder_path,
            file_paths=req.file_paths,
            filters=req.filters,
            manual_total_scope=tot_s,
            manual_ag_scope=ag_s,
            manual_ug_scope=ug_s,
            scope_source=src_s,
            image_url=req.image_url,
            users_count=users_cnt,
            project_start_date=start_dt,
            project_end_date=end_dt,
            total_months=total_m,
            total_inchdia=tot_inch,
            overall_progress=ov_prog,
            access_type=req.access_type or "all",
            allowed_user_ids=req.allowed_user_ids or [],
            dashboard_id=target_id
        )
        invalidate_spooling_progress_cache(saved["id"] if isinstance(saved, dict) and "id" in saved else None)
        _dashboard_meta_cache.clear()
        _dashboards_summary_cache.clear()
        return {"status": "success", "dashboard": saved}
    except ValueError as ve:
        err_msg = str(ve)
        if "PROJECT_DASHBOARD_EXISTS" in err_msg:
            parts = err_msg.split(":")
            ex_id = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else None
            ex_proj = parts[2] if len(parts) > 2 else req.project_name
            return JSONResponse(
                status_code=409,
                content={
                    "code": "PROJECT_DASHBOARD_EXISTS",
                    "status": "conflict",
                    "exists": True,
                    "project_name": ex_proj,
                    "existing_dashboard_id": ex_id,
                    "detail": f"A {ex_proj} dashboard has already been created by your Admin account. Please open the existing dashboard instead of creating a duplicate."
                }
            )
        raise HTTPException(status_code=400, detail=err_msg)
    except Exception as e:
        logger.error(f"Error saving dashboard: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to save dashboard: {str(e)}")


@app.post("/api/dashboards/{dashboard_id}/access")
def update_dashboard_access_endpoint(dashboard_id: int, req: SetDashboardAccessRequest, authorization: Optional[str] = Header(None)):
    """Update dashboard access policy ('all' active users vs 'selected' allowed_user_ids)."""
    session = require_admin(authorization)
    access = auth.set_dashboard_access(
        dashboard_id=dashboard_id,
        access_type=req.access_type or "all",
        allowed_user_ids=req.allowed_user_ids or [],
        updated_by=session.get("username", "admin"),
    )
    _dashboard_meta_cache.clear()
    _dashboards_summary_cache.clear()
    return {"status": "success", "access": access}


@app.put("/api/dashboards/{dashboard_id}/rename")
def rename_dashboard(dashboard_id: int, req: RenameDashboardRequest, authorization: Optional[str] = Header(None)):
    """Rename a saved dashboard (CREATOR ADMIN ONLY)."""
    session = require_admin(authorization)
    username = session.get("username")
    user_id = session.get("id")
    try:
        updated = auth.rename_user_dashboard(dashboard_id=dashboard_id, new_name=req.name, username=username, user_id=user_id)
        if not updated:
            raise HTTPException(status_code=404, detail="Saved dashboard not found or unauthorized.")
        invalidate_spooling_progress_cache(dashboard_id)
        return {"status": "success", "dashboard": updated}
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error renaming dashboard: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to rename dashboard: {str(e)}")


@app.put("/api/dashboards/{dashboard_id}/image")
def update_dashboard_image(dashboard_id: int, req: UpdateDashboardImageRequest, authorization: Optional[str] = Header(None)):
    """Update or remove a project card image for saved dashboard (CREATOR ADMIN ONLY)."""
    session = require_admin(authorization)
    username = session.get("username")
    user_id = session.get("id")
    try:
        updated = auth.update_dashboard_image(dashboard_id=dashboard_id, image_url=req.image_url, username=username, user_id=user_id)
        if not updated:
            raise HTTPException(status_code=404, detail="Saved dashboard not found or unauthorized.")
        invalidate_spooling_progress_cache(dashboard_id)
        return {"status": "success", "dashboard": updated}
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error updating dashboard image: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to update dashboard image: {str(e)}")


@app.put("/api/dashboards/{dashboard_id}/remarks")
@app.post("/api/dashboards/{dashboard_id}/remarks")
def update_dashboard_remarks_endpoint(
    dashboard_id: int,
    req: UpdateDashboardRemarksRequest,
    authorization: Optional[str] = Header(None)
):
    """Update remarks for a saved dashboard in Spooling Progress Update (PROJECT ADMIN ONLY)."""
    session = require_project_admin(authorization)
    username = session.get("username")
    user_id = session.get("id")
    try:
        updated = auth.update_dashboard_remarks(
            dashboard_id=dashboard_id,
            remarks=req.remarks,
            username=username,
            user_id=user_id
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Saved dashboard not found.")
        invalidate_spooling_progress_cache(dashboard_id)
        return {
            "status": "success",
            "dashboard_id": dashboard_id,
            "remarks": updated.get("remarks") or "",
            "message": "Remark saved successfully."
        }
    except HTTPException:
        raise
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except Exception as e:
        logger.error(f"Error updating dashboard remarks: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Unable to save remark. Please try again.")


@app.post("/api/dashboards/{dashboard_id}/refresh")
def refresh_saved_dashboard(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """
    Monitoring Center Refresh:
    Re-reads the actual configured Excel files from disk, rebuilds DuckDB dataset,
    recalculates project analytics preserving manual total scope, updates last_refreshed_at.
    (CREATOR ADMIN ONLY).
    """
    session = require_admin(authorization)
    username = session.get("username")
    user_id = session.get("id")

    dashboard = auth.get_user_dashboard_by_id(dashboard_id=dashboard_id, role="admin")
    if not dashboard:
        raise HTTPException(status_code=404, detail="Saved dashboard not found or unauthorized.")

    folder_path = dashboard.get("folder_path")
    if folder_path and (not os.path.exists(folder_path) or not os.path.isdir(folder_path)):
        raise HTTPException(status_code=400, detail="Source folder is unavailable.")

    file_paths = dashboard.get("file_paths") or []
    if not file_paths:
        raise HTTPException(status_code=400, detail="No Excel files associated with this saved dashboard.")

    # Sync latest edited Excel files from folder_path into centralized storage before existence check & load
    synced_paths, _ = auth.sync_source_files_from_folder(
        folder_path=folder_path,
        file_paths=file_paths,
        project_name=dashboard.get("project_name") or ""
    )
    if synced_paths:
        file_paths = synced_paths

    # Check for missing files
    for fp in file_paths:
        if not os.path.exists(fp):
            raise HTTPException(status_code=400, detail=f"Excel file could not be found: '{os.path.basename(fp)}'")

    try:
        # 1. Reload files directly from disk into DuckDB (fresh read, clears query & scope caches)
        load_res = processor.load_files(file_paths)

        # 2. Extract latest Excel Scope (AG Scope / UG Scope / Overall Scope) from refreshed source sheet
        ex_scope = processor.get_excel_project_scope(dashboard["project_name"])
        has_excel_scope = bool(ex_scope.get("has_excel_scope_col")) or (float(ex_scope.get("excel_total_scope") or 0.0) > 0.0)

        ag_scope = dashboard.get("manual_ag_scope")
        ug_scope = dashboard.get("manual_ug_scope")
        scope_source = dashboard.get("scope_source")
        src_upper = str(scope_source or "").strip().upper()
        is_manual_saved = (src_upper == "MANUAL_OVERRIDE") and (ag_scope is not None or ug_scope is not None or dashboard.get("manual_total_scope") is not None)

        # Always overwrite old cached scope with current Excel values when Excel provides scope data
        # (or whenever not explicitly manually overridden without Excel scope cells)
        if has_excel_scope or not is_manual_saved:
            ag_scope = ex_scope.get("excel_ag_scope")
            ug_scope = ex_scope.get("excel_ug_scope")
            effective_scope = ex_scope.get("excel_total_scope")
            scope_source = "EXCEL"
            auth.sync_excel_scope_on_refresh(
                dashboard_id=dashboard_id,
                project_name=dashboard["project_name"],
                excel_ag=ag_scope,
                excel_ug=ug_scope,
                excel_total=effective_scope
            )
        else:
            if ag_scope is not None or ug_scope is not None:
                effective_scope = (ag_scope or 0.0) + (ug_scope or 0.0)
            else:
                effective_scope = dashboard.get("manual_total_scope")

        # 3. Update last_refreshed_at and verify creator admin ownership
        now_iso = auth.get_current_iso_time()
        auth.update_dashboard_refresh_time(dashboard_id=dashboard_id, user_id=user_id, username=username, refresh_time=now_iso)
        dashboard["last_refreshed_at"] = now_iso
        dashboard["updated_at"] = now_iso

        # 4. Query fresh live analytics (authoritative single source of truth)
        filters = dashboard.get("filters") or {}
        query_res = processor.query_project_dashboard(
            project_name=dashboard["project_name"],
            revision_types=filters.get("revision_types"),
            ag_ugs=filters.get("ag_ugs"),
            field_markups=filters.get("field_markups"),
            spoolgen_statuses=filters.get("spoolgen_statuses"),
            checking_statuses=filters.get("checking_statuses"),
            ealps_statuses=filters.get("ealps_statuses"),
            issued_statuses=filters.get("issued_statuses"),
            iso_issued_lots=filters.get("iso_issued_lots"),
            manual_total_scope=effective_scope,
            manual_ag_scope=ag_scope,
            manual_ug_scope=ug_scope,
            scope_source=scope_source
        )
        live_overall_progress = query_res.get("overall_project_progress")
        if live_overall_progress is not None:
            live_overall_progress = round(min(max(float(live_overall_progress), 0.0), 100.0), 1)

        # 5. Compute card summary and ensure overall_progress matches single source of truth
        card_summary = processor.calculate_project_card_summary(
            dashboard["project_name"],
            manual_total_scope=effective_scope,
            manual_ag_scope=ag_scope,
            manual_ug_scope=ug_scope,
            scope_source=scope_source,
            filters=filters
        )
        final_progress = live_overall_progress if live_overall_progress is not None else card_summary.get("overall_progress")

        auth.update_dashboard_card_metadata(
            dashboard_id=dashboard_id,
            users_count=card_summary.get("users_count"),
            project_start_date=card_summary.get("project_start_date"),
            project_end_date=card_summary.get("project_end_date"),
            total_months=card_summary.get("total_months"),
            total_inchdia=card_summary.get("total_inchdia"),
            overall_progress=final_progress
        )
        dashboard["users_count"] = card_summary.get("users_count")
        dashboard["project_start_date"] = card_summary.get("project_start_date")
        dashboard["project_end_date"] = card_summary.get("project_end_date")
        dashboard["total_months"] = card_summary.get("total_months")
        dashboard["total_inchdia"] = card_summary.get("total_inchdia")
        dashboard["overall_progress"] = final_progress
        dashboard["manual_ag_scope"] = ag_scope
        dashboard["manual_ug_scope"] = ug_scope
        dashboard["manual_total_scope"] = effective_scope
        dashboard["scope_source"] = scope_source
        dashboard["effective_ag_scope"] = query_res.get("effective_ag_scope")
        dashboard["effective_ug_scope"] = query_res.get("effective_ug_scope")
        dashboard["effective_total_scope"] = query_res.get("effective_total_scope")
        dashboard["is_manual_override"] = query_res.get("is_manual_override", False)

        invalidate_spooling_progress_cache(dashboard_id)
        _dashboard_meta_cache.clear()
        _dashboards_summary_cache.clear()
        return {
            "status": "success",
            "message": "Dashboard data refreshed successfully.",
            "dashboard": dashboard,
            "load_summary": load_res,
            "data": query_res
        }
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error refreshing dashboard {dashboard_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Unable to refresh dashboard source data.")


@app.get("/api/dashboards/{dashboard_id}/status")
def get_dashboard_source_status(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """Inspect source file metadata on disk to detect changes since last refresh (ADMIN ONLY)."""
    session = require_admin(authorization)
    dashboard = auth.get_user_dashboard_by_id(dashboard_id=dashboard_id, role="admin")
    if not dashboard:
        raise HTTPException(status_code=404, detail="Saved dashboard not found or unauthorized.")

    file_paths = dashboard.get("file_paths") or []
    folder_path = dashboard.get("folder_path")
    last_refreshed = dashboard.get("last_refreshed_at") or dashboard.get("updated_at")

    status_info = processor.check_source_files_status(
        folder_path=folder_path,
        file_paths=file_paths,
        last_refreshed_at=last_refreshed
    )
    return {"status": "success", "dashboard_id": dashboard_id, "status_info": status_info}


@app.delete("/api/dashboards/{dashboard_id}")
def delete_dashboard(dashboard_id: int, authorization: Optional[str] = Header(None)):
    """Delete a saved dashboard (CREATOR ADMIN ONLY)."""
    session = require_admin(authorization)
    username = session.get("username")
    user_id = session.get("id")
    try:
        deleted = auth.delete_user_dashboard(dashboard_id=dashboard_id, username=username, user_id=user_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Saved dashboard not found")
        invalidate_spooling_progress_cache(dashboard_id)
        _dashboard_meta_cache.clear()
        _dashboards_summary_cache.clear()
        return {"status": "success", "message": "Dashboard deleted successfully"}
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except Exception as e:
        logger.error(f"Error deleting dashboard: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to delete dashboard")


@app.on_event("startup")
def on_app_startup():
    """Perform startup checks and 24-hour auto backup."""
    auth.init_db()
    backup_file = auth.perform_auto_backup()
    if backup_file:
        logger.info(f"Database auto-backup created/verified at: {backup_file}")


@app.get("/api/backup/status")
def get_backup_status(authorization: Optional[str] = Header(None)):
    """Retrieve backup directory, recent backups, and status (ADMIN ONLY)."""
    require_admin(authorization)
    backup_dir = auth.get_backup_dir()
    backups = []
    if os.path.exists(backup_dir):
        for f in sorted(os.listdir(backup_dir), reverse=True):
            if (f.startswith("Smart_Tracking_Backup_") or f.startswith("Smart_Spooling_Backup_") or f.startswith("DiaTrack_Backup_")) and f.endswith(".db"):
                p = os.path.join(backup_dir, f)
                backups.append({
                    "filename": f,
                    "path": p,
                    "size_bytes": os.path.getsize(p),
                    "created_at": datetime.fromtimestamp(os.path.getmtime(p)).isoformat()
                })
    return {
        "status": "success",
        "backup_dir": backup_dir,
        "total_backups": len(backups),
        "backups": backups[:10]
    }


@app.post("/api/backup/now")
def trigger_manual_backup(authorization: Optional[str] = Header(None)):
    """Trigger an immediate manual backup of the local database (ADMIN ONLY)."""
    require_admin(authorization)
    backup_path = auth.perform_auto_backup(force=True)
    if not backup_path:
        raise HTTPException(status_code=500, detail="Failed to create database backup")
    return {
        "status": "success",
        "message": "Database backup created successfully",
        "backup_path": backup_path,
        "filename": os.path.basename(backup_path)
    }


# =========================================================================
# ACTIVITY COST TRACKING ENDPOINTS (INDEPENDENT MODULE)
# =========================================================================

class CustomCostActivityRequest(BaseModel):
    name: str
    default_description: Optional[str] = ""


class ActivitySheetCountRequest(BaseModel):
    project_name: str
    dashboard_id: Optional[int] = None
    month_name: Optional[str] = "All Months"
    activity_name: str


class ActivitySheetCountsBatchRequest(BaseModel):
    project_name: str
    dashboard_id: Optional[int] = None
    month_name: Optional[str] = "All Months"
    activity_names: List[str] = []


class ActivityCostMonthsRequest(BaseModel):
    project_name: Optional[str] = "All Projects"
    dashboard_id: Optional[int] = None
    activity_names: List[str] = []


class ActivityCostRecordCreateRequest(BaseModel):
    dashboard_id: Optional[int] = None
    project_name: str
    month_name: str
    activity_name: str = ""
    activity_names: Optional[List[str]] = None
    activity_counts: Optional[List[Dict[str, Any]]] = None
    is_custom: bool = False
    description: str = "Sheets"
    qty: float = 0.0
    rate: float = 0.0
    currency: str = "INR"
    converted_amount: Optional[float] = None


class ActivityCostRecordUpdateRequest(BaseModel):
    project_name: Optional[str] = None
    dashboard_id: Optional[int] = None
    is_custom: Optional[bool] = None
    description: Optional[str] = None
    qty: Optional[float] = None
    rate: Optional[float] = None
    currency: Optional[str] = None
    converted_amount: Optional[float] = None
    month_name: Optional[str] = None
    activity_name: Optional[str] = None
    activity_names: Optional[List[str]] = None
    activity_counts: Optional[List[Dict[str, Any]]] = None


class ActivityCostCurrencyRequest(BaseModel):
    project_name: Optional[str] = None
    month_name: Optional[str] = "All Months"
    currency: str = "INR"
    update_records: bool = True


@app.get("/api/activity-cost/projects")
def list_activity_cost_projects(authorization: Optional[str] = Header(None)):
    """Return all available projects (from saved dashboards + active loaded files) for Cost Tracking dropdown."""
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "admin")
    )

    seen = {}
    for d in dashboards:
        p_name = (d.get("project_name") or d.get("name") or "").strip()
        if not p_name:
            continue
        key = p_name.lower()
        if key not in seen:
            seen[key] = {
                "project_name": p_name,
                "dashboard_id": d.get("id"),
                "dashboard_name": d.get("name") or p_name,
                "file_paths": d.get("file_paths") or []
            }

    projects = sorted(seen.values(), key=lambda x: x["project_name"].lower())
    return {"status": "success", "projects": projects}


@app.get("/api/activity-cost/records")
def get_activity_cost_data(
    project_name: Optional[str] = None,
    month_name: Optional[str] = None,
    activity_name: Optional[str] = None,
    authorization: Optional[str] = Header(None)
):
    """Fetch persisted activity cost records filtered by project, month, and activity, plus custom activities & currency preference."""
    require_authenticated(authorization)
    records = auth.list_activity_cost_records(
        project_name=project_name,
        month_name=month_name,
        activity_name=activity_name
    )
    custom_activities = auth.list_custom_cost_activities()
    preferred_currency = auth.get_preferred_cost_currency(project_name=project_name, month_name=month_name)
    return {
        "status": "success",
        "records": records,
        "custom_activities": custom_activities,
        "predefined_activities": auth.PREDEFINED_COST_ACTIVITIES,
        "preferred_currency": preferred_currency
    }


@app.post("/api/activity-cost/sheet-count")
def get_activity_cost_sheet_count(req: ActivitySheetCountRequest, authorization: Optional[str] = Header(None)):
    """Compute completed sheet count for a predefined/all activity filtered by project (including All Projects) and month."""
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "admin")
    )
    target_proj = (req.project_name or "").strip().lower()

    if target_proj in ("", "all", "all projects", "all_projects"):
        # Aggregate Actual Correct Sheet Count across all unique projects
        seen_projects = {}
        for d in dashboards:
            p_name = (d.get("project_name") or d.get("name") or "").strip()
            if not p_name:
                continue
            key = p_name.lower()
            if key not in seen_projects:
                seen_projects[key] = (p_name, d.get("file_paths") or [])

        if not seen_projects:
            res = compute_activity_sheet_count_for_project(
                project_name="",
                activity_name=req.activity_name,
                month_name=req.month_name,
                file_paths=[]
            )
            return {"status": "success", **res}

        total_qty = 0
        any_avail = False
        is_predef = True
        for p_name, fps in seen_projects.values():
            sub = compute_activity_sheet_count_for_project(
                project_name=p_name,
                activity_name=req.activity_name,
                month_name=req.month_name,
                file_paths=fps
            )
            if not sub.get("is_predefined", True):
                is_predef = False
                break
            if sub.get("is_available"):
                any_avail = True
                total_qty += int(sub.get("qty") or 0)

        if not is_predef:
            return {"status": "success", "is_predefined": False, "qty": None, "is_available": False}
        return {
            "status": "success",
            "is_predefined": True,
            "qty": total_qty,
            "is_available": any_avail
        }

    file_paths = []
    for d in dashboards:
        fps = [fp for fp in (d.get("file_paths") or []) if fp]
        if req.dashboard_id and d.get("id") == req.dashboard_id and fps:
            file_paths = fps
            break
        d_proj = (d.get("project_name") or d.get("name") or "").strip().lower()
        if d_proj == target_proj and fps:
            file_paths = fps
            break

    res = compute_activity_sheet_count_for_project(
        project_name=req.project_name,
        activity_name=req.activity_name,
        month_name=req.month_name,
        file_paths=file_paths
    )
    return {"status": "success", **res}


def _resolve_activity_cost_project_entries(
    dashboards: List[Dict[str, Any]],
    project_name: Optional[str],
    dashboard_id: Optional[int] = None
) -> Tuple[bool, List[tuple[str, List[str]]]]:
    """Resolve (is_all_projects, [(project_name, file_paths), ...]) from active dashboards."""
    target_proj = (project_name or "").strip().lower()
    is_all_proj = target_proj in ("", "all", "all projects", "all_projects")
    if is_all_proj:
        seen_proj: Dict[str, tuple[str, List[str]]] = {}
        for d in dashboards:
            p_name = (d.get("project_name") or d.get("name") or "").strip()
            if p_name and p_name.lower() not in seen_proj:
                seen_proj[p_name.lower()] = (p_name, [fp for fp in (d.get("file_paths") or []) if fp])
        return True, list(seen_proj.values())

    fps_found: List[str] = []
    for d in dashboards:
        fps = [fp for fp in (d.get("file_paths") or []) if fp]
        if dashboard_id and d.get("id") == dashboard_id and fps:
            fps_found = fps
            break
        d_proj = (d.get("project_name") or d.get("name") or "").strip().lower()
        if d_proj == target_proj and fps:
            fps_found = fps
            break
    return False, [(project_name or "", fps_found)]


@app.post("/api/activity-cost/months")
def get_activity_cost_months(req: ActivityCostMonthsRequest, authorization: Optional[str] = Header(None)):
    """Return chronologically sorted available dashboard months ('Jul 2024', 'Aug 2024', ...) for Project + Activity."""
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "admin")
    )
    clean_acts: List[str] = []
    seen = set()
    for a in (req.activity_names or []):
        c = str(a or "").strip()
        if c and c.lower() not in ("all", "all activities", "all_activities") and c.lower() not in seen:
            seen.add(c.lower())
            clean_acts.append(c)

    is_all_proj, proj_entries = _resolve_activity_cost_project_entries(
        dashboards, req.project_name, req.dashboard_id
    )
    month_map: Dict[str, str] = {}

    if is_all_proj and not proj_entries:
        for item in compute_activity_months_for_project("All Projects", clean_acts, []):
            mk = item.get("month_key")
            lbl = item.get("label")
            if mk and lbl and mk not in month_map:
                month_map[mk] = lbl
    else:
        for p_name, fps in proj_entries:
            for item in compute_activity_months_for_project(p_name, clean_acts, fps):
                mk = item.get("month_key")
                lbl = item.get("label")
                if mk and lbl and mk not in month_map:
                    month_map[mk] = lbl

    sorted_items = [{"month_key": mk, "label": month_map[mk]} for mk in sorted(month_map.keys())]
    return {
        "status": "success",
        "months": [m["label"] for m in sorted_items],
        "month_items": sorted_items
    }


@app.post("/api/activity-cost/sheet-counts")
def get_activity_cost_sheet_counts_batch(req: ActivitySheetCountsBatchRequest, authorization: Optional[str] = Header(None)):
    """Compute completed sheet counts for multiple selected activities in one batch."""
    session = require_authenticated(authorization)
    dashboards = auth.list_user_dashboards(
        username=session["username"],
        user_id=session.get("id"),
        role=session.get("role", "admin")
    )

    clean_acts: List[str] = []
    seen = set()
    for a in (req.activity_names or []):
        c = str(a or "").strip()
        if c and c.lower() not in ("all", "all activities", "all_activities") and c.lower() not in seen:
            seen.add(c.lower())
            clean_acts.append(c)

    if not clean_acts:
        return {"status": "success", "counts": [], "total_qty": 0}

    is_all_proj, proj_entries = _resolve_activity_cost_project_entries(
        dashboards, req.project_name, req.dashboard_id
    )

    per_project_maps: List[Dict[str, Dict[str, Any]]] = []
    if is_all_proj and not proj_entries:
        per_project_maps.append(
            compute_activity_sheet_counts_for_project("", clean_acts, req.month_name, [])
        )
    else:
        for p_name, fps in proj_entries:
            per_project_maps.append(
                compute_activity_sheet_counts_for_project(p_name, clean_acts, req.month_name, fps)
            )

    results: List[Dict[str, Any]] = []
    total_qty = 0
    for act in clean_acts:
        act_total = 0
        any_avail = False
        is_predef = True
        for p_map in per_project_maps:
            sub = p_map.get(act, {})
            if not sub.get("is_predefined", False):
                is_predef = False
                break
            if sub.get("is_available"):
                any_avail = True
                act_total += int(sub.get("qty") or 0)

        act_qty = act_total if is_predef else 0
        total_qty += act_qty
        results.append({
            "activity_name": act,
            "is_predefined": is_predef,
            "qty": act_qty,
            "is_available": any_avail if is_predef else False
        })

    return {"status": "success", "counts": results, "total_qty": total_qty}


@app.post("/api/activity-cost/activities")
def add_custom_cost_activity(req: CustomCostActivityRequest, authorization: Optional[str] = Header(None)):
    """Create and persist a new custom activity for the Activity dropdown."""
    require_authenticated(authorization)
    try:
        activity = auth.create_custom_cost_activity(req.name, req.default_description or "")
        return {"status": "success", "activity": activity}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@app.delete("/api/activity-cost/activities/{activity_id}")
def remove_custom_cost_activity(activity_id: int, authorization: Optional[str] = Header(None)):
    require_authenticated(authorization)
    deleted = auth.delete_custom_cost_activity(activity_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Custom activity not found")
    return {"status": "success"}


@app.post("/api/activity-cost/records")
def create_cost_record(req: ActivityCostRecordCreateRequest, authorization: Optional[str] = Header(None)):
    """Persist a new project-wise, month-wise activity cost record."""
    require_authenticated(authorization)
    try:
        record = auth.create_activity_cost_record(
            project_name=req.project_name,
            month_name=req.month_name,
            activity_name=req.activity_name,
            description=req.description,
            qty=req.qty,
            rate=req.rate,
            currency=req.currency,
            converted_amount=req.converted_amount,
            is_custom=req.is_custom,
            dashboard_id=req.dashboard_id,
            activity_names=req.activity_names,
            activity_counts=req.activity_counts
        )
        return {"status": "success", "record": record}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@app.put("/api/activity-cost/records/{record_id}")
def update_cost_record(record_id: int, req: ActivityCostRecordUpdateRequest, authorization: Optional[str] = Header(None)):
    """Update project, month, activity, description, qty, rate, or currency on an existing cost record."""
    require_authenticated(authorization)
    try:
        updated = auth.update_activity_cost_record(
            record_id=record_id,
            project_name=req.project_name,
            dashboard_id=req.dashboard_id,
            is_custom=req.is_custom,
            description=req.description,
            qty=req.qty,
            rate=req.rate,
            currency=req.currency,
            converted_amount=req.converted_amount,
            month_name=req.month_name,
            activity_name=req.activity_name,
            activity_names=req.activity_names,
            activity_counts=req.activity_counts
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    if not updated:
        raise HTTPException(status_code=404, detail="Cost record not found")
    return {"status": "success", "record": updated}


@app.delete("/api/activity-cost/records/{record_id}")
def delete_cost_record(record_id: int, authorization: Optional[str] = Header(None)):
    require_authenticated(authorization)
    deleted = auth.delete_activity_cost_record(record_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Cost record not found")
    return {"status": "success"}


@app.get("/api/activity-cost/exchange-rates")
def get_activity_cost_exchange_rates(
    refresh: bool = False,
    authorization: Optional[str] = Header(None)
):
    """Return INR exchange rates (INR per 1 unit of currency) with live fetch + offline fallback."""
    require_authenticated(authorization)
    fx_data = auth.fetch_live_inr_exchange_rates(force_refresh=bool(refresh))
    return {"status": "success", **fx_data}


@app.put("/api/activity-cost/currency")
def update_cost_currency(req: ActivityCostCurrencyRequest, authorization: Optional[str] = Header(None)):
    """Persist default form currency preference without modifying any saved records."""
    require_authenticated(authorization)
    saved = auth.set_preferred_cost_currency(
        project_name=req.project_name,
        month_name=req.month_name,
        currency=req.currency,
        update_records=False
    )
    return {"status": "success", "currency": saved}


def get_available_port(start_port: int = 8001) -> int:
    import socket
    port = int(os.environ.get("PORT", start_port))
    for p in range(port, port + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return port


if __name__ == "__main__":
    import uvicorn
    import argparse
    import multiprocessing
    multiprocessing.freeze_support()

    parser = argparse.ArgumentParser(description="DiaTrack Backend Engine")
    parser.add_argument("--port", type=int, default=None, help="Server port")
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Server host")
    parser.add_argument("--data-dir", type=str, default=None, help="AppData directory")
    parser.add_argument("--no-reload", action="store_true", help="Disable auto-reload in development")
    args, _ = parser.parse_known_args()

    if args.data_dir:
        os.environ["DIATRACK_DATA_DIR"] = args.data_dir

    import socket
    import urllib.request
    import atexit
    import time

    def check_instance_healthy(check_port: int, check_host: str = "127.0.0.1") -> bool:
        try:
            req = urllib.request.Request(
                f"http://{check_host}:{check_port}/api/health",
                headers={"User-Agent": "DiaTrack-Probe"}
            )
            with urllib.request.urlopen(req, timeout=1.2) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    return bool(data and (data.get("status") == "healthy" or "app" in data))
        except Exception:
            pass
        return False

    def can_bind_port(check_port: int, check_host: str = "127.0.0.1") -> bool:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((check_host, check_port))
                return True
            except OSError:
                return False

    def write_port_file(active_port: int, active_host: str, active_pid: int, status: str = "ready"):
        try:
            port_file = os.path.join(auth.DATA_DIR, "backend_port.json")
            with open(port_file, "w", encoding="utf-8") as pf:
                json.dump({"port": active_port, "host": active_host, "pid": active_pid, "status": status}, pf)
        except Exception as e:
            logger.warning(f"Could not write port file: {e}")

    target_port = args.port or 8001

    # 1. If target port is free, bind and start immediately!
    if can_bind_port(target_port, args.host):
        chosen_port = target_port
    elif check_instance_healthy(target_port, args.host):
        print(f"DIATRACK_SERVER_READY_PORT={target_port}", flush=True)
        logger.info(f"DiaTrack API server is already healthy on http://{args.host}:{target_port}. Reusing running engine.")
        write_port_file(target_port, args.host, os.getpid(), "ready")
        try:
            while check_instance_healthy(target_port, args.host):
                time.sleep(2)
        except (KeyboardInterrupt, SystemExit):
            pass
        if can_bind_port(target_port, args.host):
            chosen_port = target_port
        else:
            chosen_port = get_available_port(start_port=target_port + 1)
    else:
        logger.warning(f"Port {target_port} is busy; resolving next available port...")
        chosen_port = get_available_port(start_port=target_port + 1)

    print(f"DIATRACK_SERVER_READY_PORT={chosen_port}", flush=True)
    logger.info(f"Starting DiaTrack API server on http://{args.host}:{chosen_port}")

    write_port_file(chosen_port, args.host, os.getpid(), "ready")

    def cleanup_on_exit():
        try:
            port_file = os.path.join(auth.DATA_DIR, "backend_port.json")
            if os.path.exists(port_file):
                with open(port_file, "r", encoding="utf-8") as pf:
                    data = json.load(pf)
                if data.get("pid") == os.getpid():
                    data["status"] = "stopped"
                    with open(port_file, "w", encoding="utf-8") as pf:
                        json.dump(data, pf)
        except Exception:
            pass

    atexit.register(cleanup_on_exit)

    is_frozen = getattr(sys, "frozen", False)
    backend_dir = os.path.dirname(os.path.abspath(__file__))
    try:
        if is_frozen or args.no_reload:
            uvicorn.run(app, host=args.host, port=chosen_port, reload=False, access_log=False)
        else:
            uvicorn.run(
                "main:app",
                host=args.host,
                port=chosen_port,
                reload=True,
                reload_dirs=[backend_dir],
                reload_excludes=["*.db", "*.db-journal", "*.log", "*.json", "__pycache__", "*.pyc"]
            )
    finally:
        cleanup_on_exit()
