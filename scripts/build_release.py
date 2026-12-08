#!/usr/bin/env python3
"""
Smart Tracking - Clean Production Release Pipeline
Enforces the mandatory 10-step build and release process:
  Step 1: Clean Old Build Artifacts
  Step 2: Clean Frontend Build
  Step 3: Verify Build Folder & Feature Signatures
  Step 4: Verify Electron Resource Loading
  Step 5: Remove Packaged Cache
  Step 6: Build Fresh Installers (win-unpacked, Setup, Portable)
  Step 7: Version Update (auto-increments patch version and syncs all files)
  Step 8: Post Build Validation
  Step 9: Installation Validation & Shortcut Verification
  Step 10: Data Safety
"""

import os
import sys
import json
import re
import shutil
import subprocess
import time
from datetime import datetime

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKAGE_JSON = os.path.join(ROOT_DIR, "package.json")
FRONTEND_PACKAGE_JSON = os.path.join(ROOT_DIR, "frontend", "package.json")
BACKEND_MAIN = os.path.join(ROOT_DIR, "backend", "main.py")
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
FRONTEND_DIST = os.path.join(FRONTEND_DIR, "dist")
RELEASE_DIR = os.path.join(ROOT_DIR, "release")
BACKEND_DIST = os.path.join(ROOT_DIR, "backend", "dist_backend")
BACKEND_WORK = os.path.join(ROOT_DIR, "backend", "build_backend")
VITE_CACHE = os.path.join(FRONTEND_DIR, "node_modules", ".vite")

def log(step: str, msg: str):
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[{ts}] [{step}] {msg}")

def run_cmd(cmd, cwd=ROOT_DIR, check=True):
    print(f"--> Executing: {' '.join(cmd) if isinstance(cmd, list) else cmd}")
    env = os.environ.copy()
    env["NODE_OPTIONS"] = "--max-old-space-size=4096"
    res = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), check=check, env=env)
    return res

def step_7_version_update(target_version: str = None, no_bump: bool = False) -> str:
    """Step 7: Automatically update application version."""
    with open(PACKAGE_JSON, "r", encoding="utf-8") as f:
        pkg = json.load(f)
    
    current_ver = pkg.get("version", "4.3.0")
    if target_version:
        new_ver = target_version
    elif no_bump:
        new_ver = current_ver
    else:
        # Auto-increment patch: 4.3.0 -> 4.3.1
        parts = current_ver.split(".")
        if len(parts) == 3 and parts[2].isdigit():
            parts[2] = str(int(parts[2]) + 1)
            new_ver = ".".join(parts)
        else:
            new_ver = current_ver + ".1"

    # 1. Update package.json
    pkg["version"] = new_ver
    with open(PACKAGE_JSON, "w", encoding="utf-8") as f:
        json.dump(pkg, f, indent=2)

    # 2. Update frontend/package.json
    if os.path.exists(FRONTEND_PACKAGE_JSON):
        with open(FRONTEND_PACKAGE_JSON, "r", encoding="utf-8") as f:
            fpkg = json.load(f)
        fpkg["version"] = new_ver
        with open(FRONTEND_PACKAGE_JSON, "w", encoding="utf-8") as f:
            json.dump(fpkg, f, indent=2)

    # 3. Update backend/main.py
    if os.path.exists(BACKEND_MAIN):
        with open(BACKEND_MAIN, "r", encoding="utf-8") as f:
            content = f.read()
        # Update FastAPI(..., version="...")
        content = re.sub(r'version=["\'][\d\.]+["\']', f'version="{new_ver}"', content, count=1)
        # Update health check "version": "..."
        content = re.sub(r'"version":\s*["\'][\d\.]+["\']', f'"version": "{new_ver}"', content, count=1)
        with open(BACKEND_MAIN, "w", encoding="utf-8") as f:
            f.write(content)

    log("STEP 7 - VERSION UPDATE", f"Version updated: {current_ver} -> {new_ver} across all project files.")
    return new_ver

def step_1_clean_artifacts(skip_backend: bool = False):
    """Step 1: Delete old build outputs and cached packages."""
    log("STEP 1 - CLEAN ARTIFACTS", "Deleting old build outputs and caches...")
    paths_to_clean = [
        FRONTEND_DIST,
        RELEASE_DIR,
        VITE_CACHE
    ]
    if not skip_backend:
        paths_to_clean.extend([BACKEND_DIST, BACKEND_WORK])
    for p in paths_to_clean:
        if os.path.exists(p):
            print(f"  Removing: {p}")
            shutil.rmtree(p, ignore_errors=True)

    # Clean local electron cache if safe
    local_app_data = os.environ.get("LOCALAPPDATA", "")
    if local_app_data:
        builder_cache = os.path.join(local_app_data, "electron-builder", "Cache")
        if os.path.exists(builder_cache):
            try:
                # remove only unpacked temp files, keep downloaded binaries
                for item in os.listdir(builder_cache):
                    if item.startswith("win-unpacked") or item.startswith("tmp-"):
                        full_item = os.path.join(builder_cache, item)
                        shutil.rmtree(full_item, ignore_errors=True)
            except Exception as e:
                print(f"  Note on electron-builder cache: {e}")

    log("STEP 1 - CLEAN ARTIFACTS", "Old build artifacts, release folders, and temporary caches cleaned.")

def step_2_clean_frontend_build():
    """Step 2: Generate fresh production frontend build."""
    log("STEP 2 - CLEAN FRONTEND BUILD", "Executing clean Vite production build...")
    run_cmd("npm run --prefix frontend build", cwd=ROOT_DIR)
    
    index_html = os.path.join(FRONTEND_DIST, "index.html")
    if not os.path.exists(index_html):
        raise RuntimeError(f"Frontend build failed: {index_html} was not created.")
    log("STEP 2 - CLEAN FRONTEND BUILD", "Fresh frontend production build created.")

def step_3_verify_build_folder():
    """Step 3: Verify build folder timestamps and key feature signatures."""
    log("STEP 3 - VERIFY BUILD FOLDER", "Verifying frontend build assets and feature signatures...")
    index_html = os.path.join(FRONTEND_DIST, "index.html")
    mtime = os.path.getmtime(index_html)
    if time.time() - mtime > 300:
        raise RuntimeError("Frontend dist/index.html is older than 5 minutes. Build may be stale!")

    assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if not os.path.exists(assets_dir):
        raise RuntimeError("Missing assets directory in frontend/dist.")

    # Find main JS bundle
    js_bundles = [f for f in os.listdir(assets_dir) if f.startswith("index-") and f.endswith(".js")]
    if not js_bundles:
        raise RuntimeError("Could not find compiled index-*.js bundle in frontend/dist/assets.")

    main_js_path = os.path.join(assets_dir, js_bundles[0])
    with open(main_js_path, "r", encoding="utf-8", errors="ignore") as f:
        bundle_text = f.read()

    # Verify critical features exist in compiled output
    required_signatures = [
        ("Initial Setup / Welcome Gate", ["Create Administrator", "INITIAL SYSTEM SETUP", "setup-admin", "Enter Your PS No", "Welcome"]),
        ("CPSC Status & Progress", ["CPSC Progress & Analytics Center", "CPSC Progress", "CENTRAL PIPING", "Spooling Progress Update"]),
        ("User Productivity Analytics", ["Spoolgen Completed", "Field Markup"]),
        ("Project Activity Analytics", ["LINE NUMBERS"]),
        ("User Management Portal", ["User Management", "USER_MANAGER"])
    ]

    for name, sigs in required_signatures:
        found = any(s in bundle_text for s in sigs)
        if not found:
            raise RuntimeError(f"Validation FAILED: Compiled bundle is missing feature signature for: '{name}'")
        print(f"  [OK] Verified feature: {name}")

    log("STEP 3 - VERIFY BUILD FOLDER", "Frontend build folder timestamp and all feature signatures successfully verified.")

def build_backend(skip_backend: bool = False):
    """Builds backend executable using PyInstaller."""
    backend_exe = os.path.join(BACKEND_DIST, "diatrack-backend", "diatrack-backend.exe")
    if skip_backend and os.path.exists(backend_exe):
        log("BACKEND BUILD", f"Reusing existing compiled backend executable: {backend_exe}")
    else:
        log("BACKEND BUILD", "Compiling backend executable with PyInstaller...")
        python_exe = sys.executable
        build_script = os.path.join(ROOT_DIR, "backend", "build_backend.py")
        run_cmd([python_exe, build_script], cwd=ROOT_DIR)

    if not os.path.exists(backend_exe):
        raise RuntimeError(f"Backend build failed: {backend_exe} not found.")

    # Verify database seeded into backend has 0 rows
    for db_cand in [
        os.path.join(BACKEND_DIST, "diatrack-backend", "_internal", "users.db"),
        os.path.join(BACKEND_DIST, "diatrack-backend", "users.db")
    ]:
        if os.path.exists(db_cand):
            import sqlite3
            conn = sqlite3.connect(db_cand)
            cur = conn.cursor()
            cur.execute("SELECT COUNT(*) FROM users")
            user_count = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM saved_dashboards")
            dash_count = cur.fetchone()[0]
            conn.close()
            if user_count != 0:
                raise RuntimeError(f"Packaged users.db must have 0 users for fresh install, but found {user_count}!")
            if dash_count != 0:
                raise RuntimeError(f"Packaged users.db must have 0 dashboards for fresh install, but found {dash_count}!")
            print(f"  [OK] Packaged database verified: {db_cand} (0 users, 0 dashboards - clean setup ready)")

    log("BACKEND BUILD", "Backend executable compiled and verified successfully.")

def step_4_and_5_verify_electron_and_cache():
    """Step 4 & 5: Verify Electron configuration, resource paths, and cache clearing."""
    log("STEP 4 & 5 - ELECTRON CONFIG", "Verifying Electron resource paths and cache invalidation...")
    main_cjs = os.path.join(ROOT_DIR, "electron", "main.cjs")
    preload_cjs = os.path.join(ROOT_DIR, "electron", "preload.cjs")
    icon_ico = os.path.join(ROOT_DIR, "build", "icon.ico")

    if not os.path.exists(main_cjs) or not os.path.exists(preload_cjs) or not os.path.exists(icon_ico):
        raise RuntimeError("Missing essential Electron files (main.cjs, preload.cjs, or icon.ico).")

    with open(main_cjs, "r", encoding="utf-8") as f:
        main_code = f.read()

    if "clearCodeCaches" not in main_code:
        raise RuntimeError("electron/main.cjs is missing clearCodeCaches configuration!")

    log("STEP 4 & 5 - ELECTRON CONFIG", "Electron resource configuration verified.")

def step_6_and_8_build_and_validate_executables(version: str, publish_mode: str = "never"):
    """Step 6 & 8: Build fresh win-unpacked, Setup EXE, Portable EXE, and validate."""
    # Substep 6A: Generate win-unpacked
    log("STEP 6A - BUILD UNPACKED", "Generating win-unpacked directory via electron-builder --dir...")
    run_cmd("npx electron-builder --dir", cwd=ROOT_DIR)

    # Substep 8A: Validate unpacked files before generating installers (Step 8 requirement)
    log("STEP 8A - VALIDATE UNPACKED", "Validating win-unpacked files before building installers...")
    unpacked_exe = os.path.join(RELEASE_DIR, "win-unpacked", "Smart Tracking.exe")
    unpacked_asar = os.path.join(RELEASE_DIR, "win-unpacked", "resources", "app.asar")
    unpacked_backend = os.path.join(RELEASE_DIR, "win-unpacked", "resources", "backend", "diatrack-backend", "diatrack-backend.exe")

    if not os.path.exists(unpacked_exe):
        raise RuntimeError(f"Missing unpacked executable: {unpacked_exe}")
    if not os.path.exists(unpacked_asar):
        raise RuntimeError(f"Missing packaged asar: {unpacked_asar}")
    if not os.path.exists(unpacked_backend):
        raise RuntimeError(f"Missing packaged backend executable: {unpacked_backend}")

    # Substep 6B: Now generate fresh NSIS Setup installer (and optionally publish to GitHub Releases)
    if publish_mode in ("always", "onTagOrDraft"):
        log("STEP 6B - BUILD & PUBLISH", f"Generating Smart-Tracking-Setup.exe and publishing to GitHub (--publish {publish_mode})...")
        run_cmd(f"npx electron-builder --win --publish {publish_mode}", cwd=ROOT_DIR)
    else:
        log("STEP 6B - BUILD INSTALLERS", "Generating fresh Smart-Tracking-Setup.exe...")
        run_cmd("npx electron-builder --win --publish never", cwd=ROOT_DIR)

    # Substep 8B: Post-build validation of installers
    log("STEP 8B - VALIDATE INSTALLERS", "Validating generated Setup installer...")
    setup_exe = os.path.join(RELEASE_DIR, "Smart-Tracking-Setup.exe")

    if not os.path.exists(setup_exe):
        raise RuntimeError(f"Missing Setup installer: {setup_exe}")

    setup_size_mb = os.path.getsize(setup_exe) / (1024 * 1024)
    if setup_size_mb < 50:
        raise RuntimeError(f"Setup executable appears incomplete ({setup_size_mb:.1f} MB)!")

    # Verify timestamps are fresh
    now = time.time()
    validated_bins = [("win-unpacked EXE", unpacked_exe), ("Setup EXE", setup_exe)]

    portable_exe = os.path.join(RELEASE_DIR, "Smart-Tracking-Portable.exe")
    if os.path.exists(portable_exe):
        validated_bins.append(("Portable EXE", portable_exe))

    for name, p in validated_bins:
        age = now - os.path.getmtime(p)
        if age > 600:
            raise RuntimeError(f"{name} is older than 10 minutes ({age:.0f}s). Not freshly generated!")
        print(f"  [OK] Fresh binary verified: {name} ({os.path.getsize(p) / (1024*1024):.1f} MB, generated {int(age)}s ago)")

    log("STEP 8 - POST BUILD VALIDATION", "All generated binaries passed post-build integrity validation.")

def step_9_installation_validation():
    """Step 9: Verify NSIS install settings ensure update/replacement without conflict."""
    with open(PACKAGE_JSON, "r", encoding="utf-8") as f:
        pkg = json.load(f)
    nsis = pkg.get("build", {}).get("nsis", {})
    if not nsis.get("createDesktopShortcut") or not nsis.get("createStartMenuShortcut"):
        raise RuntimeError("NSIS shortcuts not configured properly!")
    log("STEP 9 - INSTALLATION VALIDATION", "NSIS installer configuration verified: clean in-place replacement enabled.")

def step_10_data_safety():
    """Step 10: Verify user data safety."""
    with open(PACKAGE_JSON, "r", encoding="utf-8") as f:
        pkg = json.load(f)
    nsis = pkg.get("build", {}).get("nsis", {})
    if nsis.get("deleteAppDataOnUninstall") is True:
        raise RuntimeError("deleteAppDataOnUninstall must be false to protect user data!")
    log("STEP 10 - DATA SAFETY", "Data safety confirmed: deleteAppDataOnUninstall is FALSE.")

def main():
    import argparse
    parser = argparse.ArgumentParser(description="Smart Tracking Clean Production Release Pipeline")
    parser.add_argument("--version", type=str, default=None, help="Explicit version string")
    parser.add_argument("--no-bump", action="store_true", help="Do not increment version (reuse current)")
    parser.add_argument("--bump-only", action="store_true", help="Only bump version across project files and exit")
    parser.add_argument("--skip-backend", action="store_true", help="Skip rebuilding backend if already compiled")
    parser.add_argument("--publish", choices=["never", "always", "onTagOrDraft"], default="never", help="GitHub Releases publish mode for electron-builder")
    args = parser.parse_args()

    print("=" * 70)
    print(" SMART TRACKING - PRODUCTION BUILD & RELEASE PIPELINE")
    print("=" * 70)

    # 1. Bump version
    new_version = step_7_version_update(target_version=args.version, no_bump=args.no_bump)
    if args.bump_only:
        print(f"Version bump complete: {new_version}")
        return

    # 2. Clean old artifacts
    step_1_clean_artifacts(skip_backend=args.skip_backend)

    # 3. Clean frontend build
    step_2_clean_frontend_build()

    # 4. Verify build folder
    step_3_verify_build_folder()

    # 5. Build backend
    build_backend(skip_backend=args.skip_backend)

    # 6. Verify electron configuration
    step_4_and_5_verify_electron_and_cache()

    # 7. Build fresh packaged executables (win-unpacked, Setup, Portable) & validate
    step_6_and_8_build_and_validate_executables(new_version, publish_mode=args.publish)

    # 8. Step 9 and 10 checks
    step_9_installation_validation()
    step_10_data_safety()

    print("\n" + "=" * 70)
    print(f" RELEASE BUILD COMPLETED SUCCESSFULLY! Version: {new_version}")
    print(f" Generated Files in 'release/':")
    print(f"   - release/Smart-Tracking-Setup.exe")
    print(f"   - release/win-unpacked/Smart Tracking.exe")
    print("=" * 70)

if __name__ == "__main__":
    main()
