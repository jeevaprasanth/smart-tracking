import os
import sys
import subprocess
import shutil
import glob
import hashlib
import json
from datetime import datetime, timezone


def compute_backend_build_id(base_dir: str) -> str:
    h = hashlib.sha256()
    py_files = sorted(
        p for p in glob.glob(os.path.join(base_dir, "*.py"))
        if os.path.basename(p) != "build_backend.py"
    )
    for path in py_files:
        h.update(os.path.basename(path).encode("utf-8"))
        with open(path, "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:16]


def build_backend():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    dist_dir = os.path.join(base_dir, "dist_backend")
    work_dir = os.path.join(base_dir, "build_backend")
    entrypoint = os.path.join(base_dir, "run_server.py")
    manifest_path = os.path.join(base_dir, "build_manifest.json")

    build_id = compute_backend_build_id(base_dir)
    manifest_payload = {
        "build_id": build_id,
        "built_at": datetime.now(timezone.utc).isoformat()
    }
    with open(manifest_path, "w", encoding="utf-8") as mf:
        json.dump(manifest_payload, mf, indent=2)

    print(f"Building Smart Tracking Backend with PyInstaller...")
    print(f"Build ID: {build_id}")
    print(f"Entrypoint: {entrypoint}")
    print(f"Dist directory: {dist_dir}")

    # Clean old build artifacts to ensure latest source is packaged
    if os.path.exists(dist_dir):
        print(f"Cleaning old dist_dir: {dist_dir}")
        shutil.rmtree(dist_dir, ignore_errors=True)
    if os.path.exists(work_dir):
        print(f"Cleaning old work_dir: {work_dir}")
        shutil.rmtree(work_dir, ignore_errors=True)

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--name", "diatrack-backend",
        "--onedir",
        "--distpath", dist_dir,
        "--workpath", work_dir,
        "--paths", base_dir,
        "--hidden-import", "uvicorn",
        "--hidden-import", "uvicorn.logging",
        "--hidden-import", "uvicorn.loops",
        "--hidden-import", "uvicorn.loops.auto",
        "--hidden-import", "uvicorn.protocols",
        "--hidden-import", "uvicorn.protocols.http",
        "--hidden-import", "uvicorn.protocols.http.auto",
        "--hidden-import", "uvicorn.protocols.http.h11_impl",
        "--hidden-import", "uvicorn.protocols.http.httptools_impl",
        "--hidden-import", "uvicorn.lifespans",
        "--hidden-import", "uvicorn.lifespans.on",
        "--hidden-import", "uvicorn.lifespans.off",
        "--hidden-import", "duckdb",
        "--hidden-import", "openpyxl",
        "--hidden-import", "pyxlsb",
        "--hidden-import", "python_calamine",
        "--hidden-import", "xlrd",
        "--hidden-import", "pandas",
        "--hidden-import", "sqlite3",
        "--hidden-import", "pydantic",
        "--hidden-import", "fastapi",
        "--hidden-import", "starlette",
        "--hidden-import", "anyio",
        "--hidden-import", "sniffio",
        "--hidden-import", "multipart",
        "--hidden-import", "python_multipart",
        "--collect-submodules", "pandas",
        "--collect-submodules", "openpyxl",
        "--collect-submodules", "uvicorn",
        "--collect-submodules", "fastapi",
        "--collect-submodules", "pydantic",
        "--collect-data", "tzdata",
        "--add-data", f"{os.path.join(base_dir, 'users.db')};.",
        "--add-data", f"{manifest_path};.",
        "--exclude-module", "pyarrow",
        "--exclude-module", "PIL",
        "--exclude-module", "Pillow",
        "--exclude-module", "lxml",
        "--exclude-module", "cryptography",
        "--exclude-module", "win32com",
        "--exclude-module", "pythoncom",
        "--exclude-module", "pywintypes",
        "--exclude-module", "win32",
        "--exclude-module", "win32api",
        "--exclude-module", "win32gui",
        "--exclude-module", "pythonwin",
        "--exclude-module", "pywin32_system32",
        "--exclude-module", "psutil",
        "--exclude-module", "sqlalchemy",
        "--exclude-module", "aiohttp",
        "--exclude-module", "yarl",
        "--exclude-module", "multidict",
        "--exclude-module", "frozenlist",
        "--exclude-module", "propcache",
        "--exclude-module", "greenlet",
        "--exclude-module", "pandas.tests",
        "--exclude-module", "numpy.testing",
        "--exclude-module", "numpy.f2py",
        "--exclude-module", "openpyxl.tests",
        "--exclude-module", "pytest",
        "--exclude-module", "_pytest",
        "--exclude-module", "unittest",
        "--exclude-module", "doctest",
        "--exclude-module", "pydoc",
        "--exclude-module", "pydoc_data",
        "--exclude-module", "setuptools",
        "--exclude-module", "pkg_resources",
        "--exclude-module", "pip",
        "--exclude-module", "wheel",
        "--exclude-module", "pygments",
        "--exclude-module", "jinja2",
        "--exclude-module", "werkzeug",
        "--exclude-module", "flask",
        "--exclude-module", "markupsafe",
        "--exclude-module", "watchfiles",
        "--exclude-module", "websockets",
        "--exclude-module", "chardet",
        "--exclude-module", "fsspec",
        "--exclude-module", "xlsxwriter",
        "--exclude-module", "altair",
        "--exclude-module", "plotly",
        "--exclude-module", "polars",
        "--exclude-module", "pydeck",
        "--exclude-module", "streamlit",
        "--exclude-module", "sympy",
        "--exclude-module", "networkx",
        "--exclude-module", "botocore",
        "--exclude-module", "boto3",
        "--exclude-module", "s3fs",
        "--exclude-module", "gcsfs",
        "--exclude-module", "numba",
        "--exclude-module", "llvmlite",
        "--exclude-module", "PyMuPDF",
        "--exclude-module", "fitz",
        "--exclude-module", "pdfplumber",
        "--exclude-module", "reportlab",
        "--exclude-module", "pypdf",
        "--exclude-module", "pypdfium2",
        "--exclude-module", "torch",
        "--exclude-module", "torchvision",
        "--exclude-module", "torchaudio",
        "--exclude-module", "scipy",
        "--exclude-module", "matplotlib",
        "--exclude-module", "piddler",
        "--exclude-module", "paddlepaddle",
        "--exclude-module", "paddlex",
        "--exclude-module", "paddleocr",
        "--exclude-module", "tensorflow",
        "--exclude-module", "cv2",
        "--exclude-module", "easyocr",
        "--exclude-module", "shapely",
        "--exclude-module", "pytesseract",
        "--exclude-module", "PySide6",
        "--exclude-module", "shiboken6",
        "--exclude-module", "tkinter",
        "--exclude-module", "customtkinter",
        "--exclude-module", "tk",
        entrypoint
    ]

    print("Executing command:", " ".join(cmd))
    res = subprocess.run(cmd, check=True)
    # Also place build_manifest.json directly beside diatrack-backend.exe for Electron main verification
    dist_bundle_dir = os.path.join(dist_dir, "diatrack-backend")
    if os.path.isdir(dist_bundle_dir):
        shutil.copy2(manifest_path, os.path.join(dist_bundle_dir, "build_manifest.json"))
        # Prune dev/test/debug artifacts inside _internal without touching runtime files or dist-info metadata
        internal_dir = os.path.join(dist_bundle_dir, "_internal")
        if os.path.isdir(internal_dir):
            pruned_bytes = 0
            for root_p, dirs, files in os.walk(internal_dir, topdown=True):
                for d_name in list(dirs):
                    if d_name in ("__pycache__", "tests", "test", "testing"):
                        d_full = os.path.join(root_p, d_name)
                        for sr, _, sfs in os.walk(d_full):
                            for sf in sfs:
                                try:
                                    pruned_bytes += os.path.getsize(os.path.join(sr, sf))
                                except OSError:
                                    pass
                        shutil.rmtree(d_full, ignore_errors=True)
                        dirs.remove(d_name)
                for f_name in files:
                    if f_name.endswith((".pdb", ".lib", ".pyi", ".pyc", ".pyo")):
                        f_full = os.path.join(root_p, f_name)
                        try:
                            pruned_bytes += os.path.getsize(f_full)
                            os.remove(f_full)
                        except OSError:
                            pass
            if pruned_bytes > 0:
                print(f"Pruned {pruned_bytes / (1024 * 1024):.2f} MB of test/debug files from _internal.")
    print("PyInstaller build complete! Exit code:", res.returncode)

if __name__ == "__main__":
    build_backend()
