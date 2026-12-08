# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_data_files
from PyInstaller.utils.hooks import collect_submodules

datas = [('D:\\InchTrack\\backend\\users.db', '.'), ('D:\\InchTrack\\backend\\build_manifest.json', '.')]
hiddenimports = ['uvicorn', 'uvicorn.logging', 'uvicorn.loops', 'uvicorn.loops.auto', 'uvicorn.protocols', 'uvicorn.protocols.http', 'uvicorn.protocols.http.auto', 'uvicorn.protocols.http.h11_impl', 'uvicorn.protocols.http.httptools_impl', 'uvicorn.lifespans', 'uvicorn.lifespans.on', 'uvicorn.lifespans.off', 'duckdb', 'openpyxl', 'pyxlsb', 'python_calamine', 'xlrd', 'pandas', 'sqlite3', 'pydantic', 'fastapi', 'starlette', 'anyio', 'sniffio', 'multipart', 'python_multipart']
datas += collect_data_files('tzdata')
hiddenimports += collect_submodules('pandas')
hiddenimports += collect_submodules('openpyxl')
hiddenimports += collect_submodules('uvicorn')
hiddenimports += collect_submodules('fastapi')
hiddenimports += collect_submodules('pydantic')


a = Analysis(
    ['D:\\InchTrack\\backend\\run_server.py'],
    pathex=['D:\\InchTrack\\backend'],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['pyarrow', 'PIL', 'Pillow', 'lxml', 'cryptography', 'win32com', 'pythoncom', 'pywintypes', 'win32', 'win32api', 'win32gui', 'pythonwin', 'pywin32_system32', 'psutil', 'sqlalchemy', 'aiohttp', 'yarl', 'multidict', 'frozenlist', 'propcache', 'greenlet', 'pandas.tests', 'numpy.testing', 'numpy.f2py', 'openpyxl.tests', 'pytest', '_pytest', 'unittest', 'doctest', 'pydoc', 'pydoc_data', 'setuptools', 'pkg_resources', 'pip', 'wheel', 'pygments', 'jinja2', 'werkzeug', 'flask', 'markupsafe', 'watchfiles', 'websockets', 'chardet', 'fsspec', 'xlsxwriter', 'altair', 'plotly', 'polars', 'pydeck', 'streamlit', 'sympy', 'networkx', 'botocore', 'boto3', 's3fs', 'gcsfs', 'numba', 'llvmlite', 'PyMuPDF', 'fitz', 'pdfplumber', 'reportlab', 'pypdf', 'pypdfium2', 'torch', 'torchvision', 'torchaudio', 'scipy', 'matplotlib', 'piddler', 'paddlepaddle', 'paddlex', 'paddleocr', 'tensorflow', 'cv2', 'easyocr', 'shapely', 'pytesseract', 'PySide6', 'shiboken6', 'tkinter', 'customtkinter', 'tk'],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='diatrack-backend',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='diatrack-backend',
)
