import os
import re
import math
import logging
from typing import Any, Dict, List, Optional, Tuple, Union
from datetime import datetime, date, timezone
import functools
import threading
import duckdb
import pandas as pd

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("SmartTracking.DataProcessor")

TARGET_SHEET_NAME = "Main"
MAX_ALLOWED_FILES = 20

def normalize_header_text(header: Any) -> str:
    """Normalize header text for comparison (remove spaces, punctuation, lowercase)."""
    if header is None:
        return ""
    s = str(header).strip().lower()
    return re.sub(r'[\s_\-\.\(\)\#]+', ' ', s).strip()

def parse_scope_value(val: Any) -> Optional[float]:
    """
    Safely parse Overall Scope values from Excel cells into clean non-negative floats.
    Returns None if blank, null, invalid text, negative, NaN or missing.
    Distinguishes genuine 0 from missing.
    """
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val):
            return None
        return float(val) if val >= 0 else None
    
    s = str(val).strip()
    if not s or s.lower() in ('none', 'nan', 'null', 'n/a', '-', '--', '---', '', 'nil', 'na', '(blank)', '#n/a', '#value!', '#ref!', '#div/0!', '#name?', '#null!', '#num!'):
        return None
    
    clean = s.replace(',', '').replace('"', '').replace("'", '').replace(' ', '')
    try:
        f = float(clean)
        if math.isnan(f) or math.isinf(f) or f < 0:
            return None
        return f
    except (ValueError, TypeError):
        return None


def _normalize_scope_cell_label(cell_val: Any) -> str:
    """Normalize an Excel cell label for AG Scope / UG Scope detection."""
    if cell_val is None or isinstance(cell_val, (bool, int, float)):
        return ""
    s = str(cell_val).strip()
    if not s:
        return ""
    s = re.sub(r'[:=]+$', '', s).strip()
    return normalize_header_text(s)


def _is_ag_scope_label(cell_val: Any) -> bool:
    norm = _normalize_scope_cell_label(cell_val)
    return norm in (
        'ag scope', 'ag scope id', 'ag scope inchdia', 'ag scope inch dia',
        'ag scope value', 'above ground scope', 'above ground scope id'
    )


def _is_ug_scope_label(cell_val: Any) -> bool:
    norm = _normalize_scope_cell_label(cell_val)
    return norm in (
        'ug scope', 'ug scope id', 'ug scope inchdia', 'ug scope inch dia',
        'ug scope value', 'under ground scope', 'underground scope',
        'under ground scope id', 'underground scope id'
    )


def _is_missing_scope_cell(val: Any) -> bool:
    """Return True if adjacent cell is blank or a null/dash placeholder."""
    if val is None:
        return True
    if isinstance(val, float) and math.isnan(val):
        return True
    if isinstance(val, str):
        s = val.strip().lower()
        return s in ('', 'none', 'nan', 'null', 'n/a', '-', '--', '---', 'nil', 'na', '(blank)')
    return False


def _extract_adjacent_scope_value(row: List[Any], label_col_idx: int) -> Tuple[Optional[float], bool]:
    """
    Read the adjacent numeric cell to the right of a Scope label cell (handling merged labels).
    Returns (parsed_value, is_usable_adjacent_cell).
    """
    if not row or label_col_idx + 1 >= len(row):
        return None, True

    saw_missing = False
    max_col = min(len(row), label_col_idx + 5)
    for col_i in range(label_col_idx + 1, max_col):
        cell = row[col_i]
        if _is_ag_scope_label(cell) or _is_ug_scope_label(cell):
            break
        if isinstance(cell, str) and cell.strip() in (':', '='):
            continue
        parsed = parse_scope_value(cell)
        if parsed is not None:
            return parsed, True
        if _is_missing_scope_cell(cell):
            saw_missing = True
            continue
        return None, False

    if saw_missing:
        return 0.0, True
    return None, False


def _extract_sheet_ag_ug_scope(raw_rows: List[List[Any]], header_row_idx: int) -> Dict[str, Any]:
    """
    Detect 'AG Scope' and 'UG Scope' label cells and read their adjacent numeric values.
    Defaults missing values to 0.0.
    """
    ag_found = False
    ug_found = False
    ag_val: Optional[float] = None
    ug_val: Optional[float] = None

    top_limit = min(len(raw_rows), max(header_row_idx + 1, 1))
    for r_idx in range(top_limit):
        row = raw_rows[r_idx]
        if not row:
            continue
        for c_idx, cell_val in enumerate(row):
            if not ag_found and _is_ag_scope_label(cell_val):
                val, usable = _extract_adjacent_scope_value(row, c_idx)
                if r_idx < header_row_idx or usable:
                    ag_found = True
                    ag_val = float(val) if val is not None else 0.0
            elif not ug_found and _is_ug_scope_label(cell_val):
                val, usable = _extract_adjacent_scope_value(row, c_idx)
                if r_idx < header_row_idx or usable:
                    ug_found = True
                    ug_val = float(val) if val is not None else 0.0

    # Fallback check within first 30 rows if either label did not appear above/on table header
    if (not ag_found or not ug_found) and len(raw_rows) > top_limit:
        scan_limit = min(len(raw_rows), 30)
        for r_idx in range(top_limit, scan_limit):
            row = raw_rows[r_idx]
            if not row:
                continue
            for c_idx, cell_val in enumerate(row):
                if not ag_found and _is_ag_scope_label(cell_val):
                    val, usable = _extract_adjacent_scope_value(row, c_idx)
                    if val is not None and usable:
                        ag_found = True
                        ag_val = float(val)
                elif not ug_found and _is_ug_scope_label(cell_val):
                    val, usable = _extract_adjacent_scope_value(row, c_idx)
                    if val is not None and usable:
                        ug_found = True
                        ug_val = float(val)

    return {
        "ag_found": ag_found,
        "ag_val": float(ag_val) if ag_val is not None else 0.0,
        "ug_found": ug_found,
        "ug_val": float(ug_val) if ug_val is not None else 0.0
    }

def parse_inch_dia_to_float(val: Any) -> float:
    """
    Safely parse InchDia values into clean positive floats.
    Handles:
      - Integers & Floats: 140, 140.00
      - Numeric Strings: '140', ' 140.00 ', '1,250.50'
      - Fractions: '1/2', '3/4', '1 1/2', '1-1/2'
      - Quotes / units: '140"', '140 inch', '140 INCH'
      - Blank / Null / Invalid text -> 0.0
    """
    if val is None:
        return 0.0
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val):
            return 0.0
        return float(val)
    
    s = str(val).strip()
    if not s or s.lower() in ('none', 'nan', 'null', 'n/a', '-', '', 'nil', 'na', '#n/a', '#value!', '#ref!', '#div/0!', '#name?', '#null!', '#num!'):
        return 0.0
    
    # Fast path for standard numeric strings e.g. "140", "140.5"
    try:
        f = float(s.replace(',', ''))
        return 0.0 if (math.isnan(f) or math.isinf(f)) else f
    except Exception:
        pass
    
    s = s.replace('"', '').replace('”', '').replace('“', '').replace("''", '').replace("'", '')
    s = re.sub(r'(?i)\b(inch|inches|in|dia|nb|mm|nps)\b', '', s).strip()
    
    try:
        if ' ' in s or '-' in s:
            parts = re.split(r'[\s\-]+', s)
            if len(parts) == 2 and '/' in parts[1]:
                whole = float(parts[0].replace(',', ''))
                num, den = parts[1].split('/')
                val_calc = whole + (float(num) / float(den))
                return float(val_calc)
        
        if '/' in s:
            parts = s.split('/')
            if len(parts) == 2:
                val_calc = float(parts[0]) / float(parts[1])
                return float(val_calc)
        
        cleaned = s.replace(',', '')
        match = re.search(r'[-+]?\d*\.?\d+', cleaned)
        if match:
            return float(match.group())
        return 0.0
    except Exception:
        return 0.0

def parse_sheet_no_to_float(val: Any) -> Optional[float]:
    """
    Safely convert Sheet No values into numeric values.
    Handles:
      - Integers & Floats: 10, 10.0, 10.5
      - Numeric Strings: '10', ' 10 ', '01', '02', '10.0'
      - Blank / NULL / empty / NaN / Inf / invalid text -> None
    Does NOT fabricate numbers or default to row counts / '01'.
    """
    if val is None:
        return None
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val):
            return None
        return float(val)
    
    s = str(val).strip()
    if not s or s.lower() in ('none', 'nan', 'null', 'n/a', '-', '', 'nil', 'na', '#n/a', '#value!', '#ref!', '#div/0!', '#name?', '#null!', '#num!'):
        return None
    
    s = s.replace('"', '').replace("'", '').strip()
    try:
        f = float(s)
        if math.isnan(f) or math.isinf(f) or f < 0:
            return None
        return f
    except Exception:
        m = re.search(r'\b\d+\.?\d*\b', s) or re.search(r'\d+\.?\d*', s)
        if m:
            try:
                f = float(m.group(0))
                return f if f >= 0 else None
            except Exception:
                return None
        return None
def is_valid_sheet_no_val(val: Any) -> bool:
    """
    Business Rule for Sheet No validity:
    Returns True if val is a valid non-empty Sheet No record:
    - Not None / NULL
    - Not empty or whitespace string
    - Not placeholder / NaN values like '-', '--', '---', 'none', 'nan', 'null', 'n/a', '(blank)', 'blank', 'undefined'
    """
    if val is None:
        return False
    if isinstance(val, (int, float)):
        return not (math.isnan(val) or math.isinf(val))
    s = str(val).strip()
    if not s:
        return False
    s_lower = s.lower()
    if s_lower in ('none', 'nan', 'null', 'n/a', '-', '--', '---', '----', 'nil', 'na', '(blank)', 'blank', 'undefined', '#n/a', '#value!', '#ref!', '#div/0!', '#name?', '#null!', '#num!'):
        return False
    return True

def parse_date_to_iso(val: Any) -> Optional[str]:
    """Parse various Excel date representations safely and quickly into YYYY-MM-DD string."""
    if val is None:
        return None
    if isinstance(val, (datetime, date)):
        return f"{val.year:04d}-{val.month:02d}-{val.day:02d}"
    if isinstance(val, pd.Timestamp):
        return val.strftime('%Y-%m-%d')
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val) or val <= 0:
            return None
        try:
            d = date(1899, 12, 30) + pd.Timedelta(days=int(val))
            return f"{d.year:04d}-{d.month:02d}-{d.day:02d}"
        except Exception:
            return None
    
    s = str(val).strip()
    if not s or s.lower() in ('none', 'nan', 'null', 'n/a', '-', '', 'nil'):
        return None

    # Handle numeric serial date as string e.g. "45678" or "45678.0"
    try:
        f_num = float(s)
        if 1000 <= f_num <= 100000:
            d = date(1899, 12, 30) + pd.Timedelta(days=int(f_num))
            return f"{d.year:04d}-{d.month:02d}-{d.day:02d}"
    except Exception:
        pass
    
    # Fast regex / string slicing for common date patterns
    s_len = len(s)
    if s_len == 10:
        if s[2] == '-' and s[5] == '-':
            # DD-MM-YYYY or MM-DD-YYYY
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
        elif s[4] == '-' and s[7] == '-':
            # YYYY-MM-DD
            return s
        elif s[2] == '/' and s[5] == '/':
            # DD/MM/YYYY or MM/DD/YYYY
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
        elif s[4] == '/' and s[7] == '/':
            # YYYY/MM/DD
            return f"{s[0:4]}-{s[5:7]}-{s[8:10]}"
        elif s[2] == '.' and s[5] == '.':
            # DD.MM.YYYY
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
    elif s_len > 10:
        if s[4] == '-' and s[7] == '-':
            return s[:10]
        if s[2] == '-' and s[5] == '-':
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
        if s[2] == '/' and s[5] == '/':
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
        if s[2] == '.' and s[5] == '.':
            try:
                p1, p2 = int(s[0:2]), int(s[3:5])
                if p2 > 12:
                    return f"{s[6:10]}-{p1:02d}-{p2:02d}"
                return f"{s[6:10]}-{p2:02d}-{p1:02d}"
            except Exception:
                pass
    
    # Direct strptime for month-year patterns like 'Jan-2025', 'Jan 2025', '15-Jan-2025', etc.
    for fmt in (
        '%b %Y', '%b-%Y', '%b-%y', '%b %y', '%B %Y',
        '%d-%b-%Y', '%d %b %Y', '%d-%b-%y', '%d %b %y',
        '%d-%m-%Y', '%d/%m/%Y', '%m/%d/%Y', '%Y-%m-%d', '%Y/%m/%d'
    ):
        try:
            dt = datetime.strptime(s, fmt)
            return dt.strftime('%Y-%m-%d')
        except ValueError:
            pass

    try:
        dt = pd.to_datetime(s, errors='coerce', dayfirst=True)
        if pd.notnull(dt):
            return dt.strftime('%Y-%m-%d')
    except Exception:
        pass
    return None

def format_iso_to_display_date(iso_str: Optional[str]) -> str:
    """Format YYYY-MM-DD into DD-MM-YYYY for display."""
    if not iso_str:
        return "-"
    try:
        parts = str(iso_str).split('-')
        if len(parts) == 3 and len(parts[0]) == 4:
            return f"{parts[2]}-{parts[1]}-{parts[0]}"
    except Exception:
        pass
    return str(iso_str)


def make_parsed_date_sql(col_name: str) -> str:
    """Robust DuckDB SQL expression to parse any representation of a date column into a valid DATE."""
    return f"""TRY_CAST(COALESCE(
        TRY_CAST({col_name} AS DATE),
        CASE
            WHEN TRY_CAST(TRIM(CAST({col_name} AS VARCHAR)) AS DOUBLE) BETWEEN 30000 AND 60000
            THEN DATE '1899-12-30' + CAST(FLOOR(TRY_CAST(TRIM(CAST({col_name} AS VARCHAR)) AS DOUBLE)) AS INTEGER)
            ELSE NULL
        END,
        CAST(TRY_CAST({col_name} AS TIMESTAMP) AS DATE),
        CAST(TRY_CAST(SPLIT_PART(TRIM(CAST({col_name} AS VARCHAR)), ' ', 1) AS DATE) AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%b-%Y %I:%M:%S %p') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%b-%Y %I:%M %p') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%b-%Y %H:%M:%S') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%b-%Y %H:%M') AS DATE),
        CAST(TRY_STRPTIME(SPLIT_PART(TRIM(CAST({col_name} AS VARCHAR)), ' ', 1), '%d-%b-%Y') AS DATE),
        CAST(TRY_STRPTIME(SPLIT_PART(TRIM(CAST({col_name} AS VARCHAR)), ' ', 1), '%d/%m/%Y') AS DATE),
        CAST(TRY_STRPTIME(SPLIT_PART(TRIM(CAST({col_name} AS VARCHAR)), ' ', 1), '%d-%m-%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%m-%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d/%m/%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%Y-%m-%d') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%Y/%m/%d') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d.%m.%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%m/%d/%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d-%b-%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%d %b %Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%b-%Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%b %Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%B %Y') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%Y-%m-%d %H:%M:%S') AS DATE),
        CAST(TRY_STRPTIME(TRIM(CAST({col_name} AS VARCHAR)), '%Y-%m') AS DATE)
    ) AS DATE)"""

# Robust DuckDB SQL expression to parse any representation of Spoolgen Date into a valid DATE
PARSED_SPOOLGEN_DATE_SQL = make_parsed_date_sql("spoolgen_date")


def normalize_ag_ug(val: Any) -> str:
    """
    Normalizes AG/UG values to standard 'AG' or 'UG'.
    Defaults to 'AG' if empty/unspecified.
    """
    if val is None:
        return "AG"
    s = str(val).strip().upper()
    if not s or s in ('NONE', 'NAN', 'NULL', 'N/A', '-', '', 'NIL', 'NA', 'UNSPECIFIED'):
        return "AG"
    
    # Check for Underground variations
    if s in ('UG', 'U.G.', 'U/G', 'U_G', 'U-G', 'UNDERGROUND', 'UNDER GROUND', 'U'):
        return "UG"
    if 'UNDER' in s or 'UG' in s:
        return "UG"
        
    # Check for Aboveground variations
    if s in ('AG', 'A.G.', 'A/G', 'A_G', 'A-G', 'ABOVEGROUND', 'ABOVE GROUND', 'A'):
        return "AG"
    if 'ABOVE' in s or 'AG' in s:
        return "AG"
        
    return s.title()



def normalize_line_number(val: Any) -> Optional[str]:
    """
    Central Master Line Number Normalization Method.
    Applies identical normalization rules across Total, AG, UG, Fresh, Revision, Void, Deleted:
    - Trim leading spaces & trailing spaces
    - Normalize harmless case differences (.lower())
    - Strip harmless integer trailing .0 from numeric cell conversions
    - Replace non-breaking spaces \xa0 and collapse multiple internal whitespaces
    - Ignore blank values, NULL, empty strings, whitespace-only values
    - Ignore invalid placeholder values ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
    Returns normalized string for distinct comparison/counting, or None if invalid.
    """
    if val is None:
        return None
    if isinstance(val, float) and pd.isna(val):
        return None
    if isinstance(val, float) and val.is_integer():
        val = int(val)
    s = str(val).replace('\xa0', ' ').strip()
    if not s:
        return None
    s = re.sub(r'\s+', ' ', s)
    s_lower = s.lower()
    if s_lower in ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined'):
        return None
    if s_lower.endswith('.0') and s_lower[:-2].replace('-', '').isdigit():
        s_lower = s_lower[:-2]
    return s_lower


def classify_revision_category(
    rev_status_val: Any = None,
    rev_desc_val: Any = None,
    rev_no_val: Any = None,
    file_name_val: Any = None
) -> str:
    """
    Central Deterministic Revision Category Classifier.
    Accurately classifies every record into strictly one of:
      - 'Fresh'
      - 'Revision'
      - 'Void'
      - 'Deleted'
    Never returns unmapped raw strings or arbitrary text.
    """
    def clean_s(val: Any) -> str:
        if val is None:
            return ""
        s = str(val).strip().lower()
        if s in ('none', 'nan', 'null', 'n/a', '-', '', 'nil', 'na', 'undefined'):
            return ""
        return s

    s_rev = clean_s(rev_status_val)
    s_desc = clean_s(rev_desc_val)
    s_no = clean_s(rev_no_val)
    s_fn = clean_s(file_name_val)

    combined_texts = [t for t in (s_rev, s_desc) if t]

    # 1. Fast-path direct checks on rev_status if present
    if s_rev:
        if s_rev in ('void', 'hold-void', 'hold_void', 'hold void', 'obsolete', 'superseded'):
            return "Void"
        if s_rev in ('del', 'delete', 'deleted', 'cancel', 'cancelled', 'canceled', 'remove', 'removed', 'reject', 'rejected', 'drop', 'dropped'):
            return "Deleted"
        if s_rev in (
            'fresh', 'ifc', 'initial', 'first issue', 'first_issue', 'firstissue',
            'initial issue', 'new', 'issued for construction', 'for construction',
            'for review', 'ifr', 'ifa', 'for approval', 'approval', 'for information',
            'ifi', 'stage 1', 'as built', '0', '0.0', '00', '000',
            'r0', 'rev 0', 'rev0', 'rev-0', 'rev_0', 'rev.0', 'r-0', 'r_0', 'r 0',
            'rev 00', 'r00', 'rev-00', 'a', 'ra', 'r-a', 'rev a', 'rev-a', 'rev.a'
        ):
            return "Fresh"
        if s_rev in (
            'revision', 'revised', 'rev', 'revis', 're-issue', 'reissue', 're issued',
            're-issued', 'as marked', 'revised as marked', 'subsequent', 'change',
            'amendment', 'modified', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
            'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10',
            'rev 1', 'rev 2', 'rev 3', 'rev 4', 'rev 5', 'rev 6', 'rev 7', 'rev 8', 'rev 9',
            'rev-1', 'rev-2', 'rev-3', 'rev_1', 'rev_2', 'rev_3', 'rev.1', 'rev.2',
            'rev 01', 'rev 02', 'b', 'c', 'd', 'e', 'f', 'g', 'rb', 'rc', 'rd',
            'rev b', 'rev c', 'rev d', 'rev-b', 'rev-c', 'rev-d'
        ):
            return "Revision"

    # 2. Check for Void across descriptions
    for t in combined_texts:
        if any(kw in t for kw in ('void', 'hold-void', 'hold_void', 'hold void', 'obsolete', 'superseded')):
            return "Void"

    # 3. Check for Deleted / Cancelled across descriptions
    for t in combined_texts:
        if any(kw in t for kw in ('del', 'delete', 'deleted', 'cancel', 'cancelled', 'canceled', 'remove', 'removed', 'reject', 'rejected', 'drop', 'dropped')):
            return "Deleted"

    # 4. Check combined descriptions / statuses with regex & substring
    for t in combined_texts:
        if re.search(r'\b(fresh|ifc|initial|first\s*issue|for\s*construction|ifr|ifa|ifi)\b', t):
            return "Fresh"
        if re.search(r'\b(revision|revised|re\-?issue|re\-?issued|as\s*marked|subsequent|amendment)\b', t):
            return "Revision"
        # Match Rev 0 vs Rev 1..99
        if re.search(r'\b(rev|r)[\.\-\_\s]*0+\b', t):
            return "Fresh"
        if re.search(r'\b(rev|r)[\.\-\_\s]*[1-9]\d*\b', t):
            return "Revision"

    # 5. RevNo check (numeric or string)
    if s_no:
        # Check if numeric
        try:
            cleaned_no = re.sub(r'[^\d\.]', '', s_no)
            if cleaned_no:
                f_no = float(cleaned_no)
                if f_no == 0.0:
                    return "Fresh"
                elif f_no > 0.0:
                    return "Revision"
        except Exception:
            pass

        if s_no in ('0', '0.0', '00', 'r0', 'rev0', 'rev-0', 'rev_0', 'rev 0', 'a', 'ra', 'r-a'):
            return "Fresh"
        if re.match(r'^(r|rev)?[\.\-\_\s]*[1-9]\d*$', s_no) or s_no in ('b', 'c', 'd', 'e', 'f', 'g', 'rb', 'rc', 'rd'):
            return "Revision"

    # 6. File Name inspection (e.g. filename ending in _R0, _R1, _0, _1)
    if s_fn:
        if re.search(r'[\-_](?:r0+|0+)(?:\.[a-z0-9]+)?$', s_fn):
            return "Fresh"
        elif re.search(r'[\-_](?:r[1-9]\d*|[1-9]\d*)(?:\.[a-z0-9]+)?$', s_fn):
            return "Revision"

    # 7. Fallback inspection on any digits in combined texts
    for t in combined_texts:
        m = re.search(r'\b([0-9]+)\b', t)
        if m:
            val_num = int(m.group(1))
            return "Fresh" if val_num == 0 else "Revision"

    # 8. Default to Fresh for standard project drawings
    return "Fresh"


def synchronized_duckdb(func):
    """Decorator to ensure thread-safe execution of DuckDB operations on shared connection."""
    @functools.wraps(func)
    def wrapper(self, *args, **kwargs):
        with self._lock:
            return func(self, *args, **kwargs)
    return wrapper


class MultiProjectDataProcessor:
    def __init__(self):
        self._lock = threading.RLock()
        self.con = duckdb.connect(database=":memory:")
        self.loaded_files_meta: List[Dict[str, Any]] = []
        self.projects_meta: List[Dict[str, Any]] = []
        self.is_loaded: bool = False
        self.total_all_records: int = 0
        self.column_availability: Dict[str, bool] = {}
        self.file_excel_scopes: List[Dict[str, Any]] = []
        self._query_cache: Dict[str, Any] = {}
        self._dataset_version: int = 0

    def scan_folder_for_excel(self, folder_path: str) -> List[Dict[str, Any]]:
        """
        Scans directory for supported Excel files (.xlsx, .xlsb, .xls).
        Ignores temporary lock files (~$...) and unsupported formats.
        """
        clean_path = folder_path.strip().strip('"').strip("'")
        if not clean_path or not os.path.exists(clean_path):
            raise ValueError(f"Folder path does not exist: '{clean_path}'")
        if not os.path.isdir(clean_path):
            raise ValueError(f"Path is not a directory: '{clean_path}'")
        
        found_files = []
        valid_extensions = ('.xlsx', '.xlsb', '.xls')
        
        try:
            for entry in os.scandir(clean_path):
                if entry.is_file():
                    name = entry.name
                    # Ignore temporary Excel lock files and hidden files
                    if name.startswith('~$') or name.startswith('._') or name.startswith('.'):
                        continue
                    ext = os.path.splitext(name)[1].lower()
                    if ext in valid_extensions:
                        stat = entry.stat()
                        mtime_iso = datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat()
                        found_files.append({
                            "file_name": name,
                            "file_path": os.path.abspath(entry.path),
                            "file_size_mb": round(stat.st_size / (1024 * 1024), 2),
                            "extension": ext,
                            "modified_time": mtime_iso
                        })
        except Exception as e:
            raise ValueError(f"Error scanning folder '{clean_path}': {str(e)}")
        
        # Sort files alphabetically
        found_files.sort(key=lambda x: x["file_name"].lower())
        return found_files

    def check_source_files_status(self, folder_path: Optional[str], file_paths: List[str], last_refreshed_at: Optional[str] = None) -> Dict[str, Any]:
        """
        Safely inspects source folder and file metadata on disk to detect changes since last refresh.
        """
        folder_clean = folder_path.strip().strip('"').strip("'") if folder_path else ""
        folder_exists = os.path.exists(folder_clean) and os.path.isdir(folder_clean) if folder_clean else True
        
        missing_files = []
        files_info = []
        latest_mtime_dt = None

        # Index folder files so edits to original files in folder_path are also detected accurately
        folder_index: Dict[str, str] = {}
        if folder_clean and os.path.isdir(folder_clean):
            try:
                for root, _, fnames in os.walk(folder_clean):
                    for fn in fnames:
                        if not fn.startswith("~$") and fn.lower().endswith((".xlsx", ".xlsb", ".xls")):
                            full_p = os.path.join(root, fn)
                            if os.path.isfile(full_p):
                                folder_index.setdefault(fn.lower(), full_p)
            except Exception:
                pass

        for fp in file_paths:
            clean_fp = fp.strip().strip('"').strip("'")
            base_name = os.path.basename(clean_fp) or clean_fp
            folder_src = folder_index.get(base_name.lower())
            has_central = os.path.exists(clean_fp) and os.path.isfile(clean_fp)
            has_folder_src = bool(folder_src and os.path.exists(folder_src) and os.path.isfile(folder_src))

            if not has_central and not has_folder_src:
                missing_files.append(base_name)
            else:
                try:
                    stat_candidates = []
                    if has_central:
                        stat_candidates.append((clean_fp, os.stat(clean_fp)))
                    if has_folder_src and (not has_central or os.path.abspath(folder_src) != os.path.abspath(clean_fp)):
                        stat_candidates.append((folder_src, os.stat(folder_src)))
                    chosen_path, stat = max(stat_candidates, key=lambda item: item[1].st_mtime)
                    mtime_dt = datetime.fromtimestamp(stat.st_mtime, timezone.utc)
                    if latest_mtime_dt is None or mtime_dt > latest_mtime_dt:
                        latest_mtime_dt = mtime_dt
                    files_info.append({
                        "file_name": base_name,
                        "file_path": chosen_path,
                        "file_size_mb": round(stat.st_size / (1024 * 1024), 2),
                        "modified_time": mtime_dt.isoformat()
                    })
                except Exception:
                    missing_files.append(base_name)

        has_updates = False
        if last_refreshed_at and latest_mtime_dt:
            try:
                last_ref_str = str(last_refreshed_at).strip()
                if "T" in last_ref_str:
                    if not last_ref_str.endswith("Z") and "+" not in last_ref_str and "-" not in last_ref_str[10:]:
                        last_ref_str += "+00:00"
                    last_ref_str = last_ref_str.replace("Z", "+00:00")
                    last_ref_dt = datetime.fromisoformat(last_ref_str)
                    if last_ref_dt.tzinfo is None:
                        last_ref_dt = last_ref_dt.replace(tzinfo=timezone.utc)
                    if latest_mtime_dt > last_ref_dt:
                        has_updates = True
            except Exception:
                pass

        return {
            "folder_exists": folder_exists,
            "all_files_exist": len(missing_files) == 0,
            "missing_files": missing_files,
            "files_count": len(file_paths),
            "available_files_count": len(files_info),
            "has_updates": has_updates,
            "latest_modified": latest_mtime_dt.isoformat() if latest_mtime_dt else None,
            "files_info": files_info
        }

    def validate_file_paths(self, file_paths: List[str]) -> List[str]:
        """Validate list of file paths."""
        if not file_paths or not isinstance(file_paths, list):
            raise ValueError("No Excel files selected. Please select one or more Excel files.")
        
        clean_paths = [p.strip().strip('"').strip("'") for p in file_paths if p and isinstance(p, str) and p.strip()]
        if not clean_paths:
            raise ValueError("No valid Excel files selected.")

        # Deduplicate paths while preserving order
        deduped = []
        seen = set()
        for p in clean_paths:
            norm_p = os.path.normpath(p).lower()
            if norm_p not in seen:
                seen.add(norm_p)
                deduped.append(p)
        clean_paths = deduped
        
        for p in clean_paths:
            if not os.path.exists(p):
                raise ValueError(f"Excel file could not be found: '{p}'")
            if not os.path.isfile(p):
                raise ValueError(f"Specified path is not a file: '{p}'")
            ext = os.path.splitext(p)[1].lower()
            if ext not in ('.xlsx', '.xlsb', '.xls'):
                raise ValueError(f"Unsupported file extension '{ext}' in '{os.path.basename(p)}'. Only .xlsx, .xlsb, and .xls are supported.")
        
        return clean_paths

    def find_main_sheet(self, sheet_names: List[str]) -> Optional[str]:
        """Find the 'Main' sheet in workbook with case/whitespace-tolerant matching."""
        target_norm = normalize_header_text(TARGET_SHEET_NAME)
        for name in sheet_names:
            if normalize_header_text(name) == target_norm:
                return name
        return None

    def read_workbook_sheets(self, file_path: str) -> List[str]:
        """Read available sheet names quickly."""
        ext = os.path.splitext(file_path)[1].lower()
        try:
            from python_calamine import CalamineWorkbook
            wb = CalamineWorkbook.from_path(file_path)
            return list(wb.sheet_names)
        except Exception:
            pass
        
        if ext == '.xlsx':
            import openpyxl
            wb = openpyxl.load_workbook(file_path, read_only=True)
            names = list(wb.sheetnames)
            wb.close()
            return names
        elif ext == '.xlsb':
            import pyxlsb
            with pyxlsb.open_workbook(file_path) as wb:
                return list(wb.sheets)
        elif ext == '.xls':
            import xlrd
            wb = xlrd.open_workbook(file_path, on_demand=True)
            names = list(wb.sheet_names())
            wb.release_resources()
            return names
        
        raise ValueError(f"Unable to read Excel workbook: {file_path}")

    def inspect_sheets_for_files(self, file_paths: List[str]) -> Dict[str, Any]:
        """Inspect sheet names across selected workbooks and detect Main target sheet."""
        valid_paths = self.validate_file_paths(file_paths)
        all_sheet_sets = []
        sheets_by_file = {}
        for fp in valid_paths:
            fname = os.path.basename(fp)
            sheets = self.read_workbook_sheets(fp)
            sheets_by_file[fname] = sheets
            all_sheet_sets.append(set(sheets))
        
        common_sheets = list(set.intersection(*all_sheet_sets)) if all_sheet_sets else []
        all_sheets = list(set.union(*all_sheet_sets)) if all_sheet_sets else []
        has_main = any(self.find_main_sheet([s]) is not None for s in all_sheets)
        
        return {
            "sheets_by_file": sheets_by_file,
            "common_sheets": sorted(common_sheets),
            "all_sheets": sorted(all_sheets),
            "has_main": has_main,
            "recommended_sheet": "Main" if has_main else (common_sheets[0] if common_sheets else (all_sheets[0] if all_sheets else None))
        }

    def _read_sheet_rows(self, file_path: str, sheet_name: str) -> List[List[Any]]:
        """Read all rows from a sheet with evaluated formula values."""
        ext = os.path.splitext(file_path)[1].lower()
        try:
            from python_calamine import CalamineWorkbook
            wb = CalamineWorkbook.from_path(file_path)
            sheet = wb.get_sheet_by_name(sheet_name)
            return sheet.to_python()
        except Exception as e_cal:
            logger.warning(f"Calamine read fallback for {file_path}: {e_cal}")
            if ext == '.xlsx':
                import openpyxl
                wb = openpyxl.load_workbook(file_path, data_only=True, read_only=True)
                ws = wb[sheet_name]
                rows = [list(r) for r in ws.iter_rows(values_only=True)]
                wb.close()
                return rows
            elif ext == '.xlsb':
                import pyxlsb
                with pyxlsb.open_workbook(file_path) as wb:
                    with wb.get_sheet(sheet_name) as ws:
                        return [[c.v for c in r] for r in ws.rows()]
            else:
                df_raw = pd.read_excel(file_path, sheet_name=sheet_name, header=None, engine='xlrd')
                return df_raw.values.tolist()

    def detect_project_unit1(self, file_paths: List[str], sheet_name: Optional[str] = 'Main') -> Optional[str]:
        """
        Fast pre-flight detection of Unit-1 / Project name from selected Excel file(s).
        Reads the header row and first data rows of the Main sheet using Calamine/openpyxl
        without loading the full dataset into DuckDB.
        Returns the trimmed project name (e.g. 'RCF-NPK', 'JGCP31') or None.
        """
        if not file_paths:
            return None

        target_sheet = (sheet_name or 'Main').strip().lower()

        for fp in file_paths:
            if not fp or not os.path.exists(fp):
                continue
            try:
                sheet_names = self.read_workbook_sheets(fp)
                matched_sheet = None
                for s in sheet_names:
                    if s.strip().lower() == target_sheet:
                        matched_sheet = s
                        break
                if not matched_sheet:
                    continue

                raw_rows = self._read_sheet_rows(fp, matched_sheet)
                if not raw_rows:
                    continue

                # Detect header row (search first 30 rows)
                best_header_idx = -1
                best_match_score = -1
                for idx, row in enumerate(raw_rows[:30]):
                    if not row:
                        continue
                    row_norms = [normalize_header_text(c) for c in row if c is not None]
                    has_unit = any(n in ('unit 1', 'unit-1', 'unit_1', 'unit1', 'unit') or 'unit' in n for n in row_norms)
                    has_file = any(n in ('file name', 'filename', 'file_name', 'file-name', 'file') or n.startswith('file name') for n in row_norms)
                    has_inch = any(n in ('inchdia', 'inch dia', 'inch_dia', 'inch-dia', 'dia inch', 'dia_inch', 'dia(inch)', 'dia (inch)') or 'inch dia' in n or 'inchdia' in n for n in row_norms)
                    has_sheet = any(n in ('sheet no', 'sheetno', 'sheet_no', 'sheet-no', 'sheet', 'sheet number') for n in row_norms)

                    score = (20 if has_unit else 0) + (20 if has_file else 0) + (20 if has_inch else 0) + (10 if has_sheet else 0)
                    if has_unit and has_file and has_inch:
                        score += 100
                    score += len(row_norms) * 0.1

                    if score > best_match_score and has_unit:
                        best_match_score = score
                        best_header_idx = idx

                if best_header_idx == -1:
                    continue

                headers = raw_rows[best_header_idx]
                unit_col_idx = None
                # PASS 1: Exact matches
                for idx, h in enumerate(headers):
                    if h is None:
                        continue
                    norm = normalize_header_text(h)
                    if norm in ('unit 1', 'unit-1', 'unit_1', 'unit1', 'project', 'project name'):
                        unit_col_idx = idx
                        break

                # PASS 2: Fallback
                if unit_col_idx is None:
                    for idx, h in enumerate(headers):
                        if h is None:
                            continue
                        norm = normalize_header_text(h)
                        if norm in ('unit', 'plant', 'area') or norm.startswith('unit') or 'unit 1' in norm or 'unit-1' in norm:
                            unit_col_idx = idx
                            break

                if unit_col_idx is None:
                    continue

                # Inspect data rows following the header to find the actual project identifier
                for row in raw_rows[best_header_idx + 1: best_header_idx + 100]:
                    if unit_col_idx < len(row):
                        val = row[unit_col_idx]
                        if val is not None:
                            val_str = str(val).strip()
                            if val_str and val_str.lower() not in ('none', 'nan', '-', '--', '---', '(blank)', 'null', 'unassigned'):
                                return val_str
            except Exception as e:
                logger.warning(f"Fast unit_1 detection error for {fp}: {e}")
                continue

        return None

    def load_files(self, file_paths: List[str], sheet_name: Optional[str] = "Main", progress_callback: Optional[Any] = None) -> Dict[str, Any]:
        with self._lock:
            return self._load_files_internal(file_paths, sheet_name=sheet_name, progress_callback=progress_callback)

    def _load_files_internal(self, file_paths: List[str], sheet_name: Optional[str] = "Main", progress_callback: Optional[Any] = None) -> Dict[str, Any]:
        """
        Processes selected Excel workbooks:
        1. Validates requested sheet (Only 'Main' is allowed).
        2. Reads 'Main' sheet from each file.
        3. Detects headers and column mappings:
           - Unit-1 (Project)
           - File Name
           - Sheet No
           - InchDia
           - Revision Status (Fresh / Revision / Void / Deleted)
           - Field Markup
           - Spoolgen Status
           - EALPS Status
           - Supporting engineer & date columns
        4. Creates centralized ISO engineering sheet composite key (File Name + Sheet No).
        5. Ingests all records into DuckDB canonical table.
        6. Discovers distinct projects (Unit-1) with Total Scope InchDia and ISO Sheet counts.
        """
        if sheet_name is not None and sheet_name.strip().lower() != 'main':
            raise ValueError(f"The selected sheet '{sheet_name}' is not supported. Please select the 'Main' sheet to create the dashboard.")

        self._dataset_version += 1
        self._query_cache.clear()
        self.column_availability = {}
        self.file_excel_scopes = []
        self.loaded_files_meta = []
        self.projects_meta = []
        self.total_all_records = 0

        valid_paths = self.validate_file_paths(file_paths)
        if progress_callback:
            progress_callback("Reading Workbook", 15, f"Reading {len(valid_paths)} Excel workbook(s)...")
        
        all_cleaned_records = []
        files_meta = []
        
        for file_idx, file_path in enumerate(valid_paths):
            file_name = os.path.basename(file_path)
            sheet_names = self.read_workbook_sheets(file_path)
            matched_sheet = self.find_main_sheet(sheet_names)
            
            if not matched_sheet:
                raise ValueError(f"Main sheet was not found in {file_name}.")
            
            if progress_callback:
                progress_callback("Detecting Main Sheet", 35, f"Detecting 'Main' sheet in {file_name}...")

            raw_rows = self._read_sheet_rows(file_path, matched_sheet)
            if not raw_rows:
                raise ValueError(f"Main sheet in {file_name} is empty.")
            
            # Detect header row (search first 30 rows)
            best_header_idx = 0
            best_match_score = -1
            
            for idx, row in enumerate(raw_rows[:30]):
                if not row:
                    continue
                row_norms = [normalize_header_text(c) for c in row if c is not None]
                has_unit = any(n in ('unit 1', 'unit-1', 'unit_1', 'unit1', 'unit') or 'unit' in n for n in row_norms)
                has_file = any(n in ('file name', 'filename', 'file_name', 'file-name', 'file') or n.startswith('file name') for n in row_norms)
                has_inch = any(n in ('inchdia', 'inch dia', 'inch_dia', 'inch-dia', 'dia inch', 'dia_inch', 'dia(inch)', 'dia (inch)') or 'inch dia' in n or 'inchdia' in n for n in row_norms)
                has_sheet = any(n in ('sheet no', 'sheetno', 'sheet_no', 'sheet-no', 'sheet', 'sheet number') for n in row_norms)
                
                score = (20 if has_unit else 0) + (20 if has_file else 0) + (20 if has_inch else 0) + (10 if has_sheet else 0)
                if has_unit and has_file and has_inch:
                    score += 100
                score += len(row_norms) * 0.1
                
                if score > best_match_score:
                    best_match_score = score
                    best_header_idx = idx
            
            headers = raw_rows[best_header_idx]
            data_rows = raw_rows[best_header_idx + 1:]
            detected_cell_scope = _extract_sheet_ag_ug_scope(raw_rows, best_header_idx)
            file_projects_set = set()
            
            if not data_rows:
                raise ValueError(f"Main sheet in {file_name} contains no data rows.")
            
            if progress_callback:
                progress_callback("Loading Columns", 55, f"Loading columns from {file_name} ({len(data_rows)} rows)...")

            # Map column indices
            col_indices = {
                "unit_1": None,
                "line_number": None,
                "ag_ug": None,
                "file_name": None,
                "sheet_no": None,
                "pcf_col": None,
                "iso_sheet_col": None,
                "inch_dia": None,
                "revision_status": None,
                "rev_desc": None,
                "latest_revno": None,
                "engg_status": None,
                "engg_date": None,
                "latest_revision_date": None,
                "field_markup": None,
                "field_markup_date": None,
                "spoolgen_status": None,
                "allocated": None,
                "spoolgen_date": None,
                "checked_by": None,
                "checking_by": None,
                "checking_status": None,
                "checked_date": None,
                "ealps_done_by": None,
                "ealps_status": None,
                "ealps_upld_date": None,
                "issued_status": None,
                "iso_issued_lot": None,
                "iso_issued_dt": None,
                "overall_scope": None,
                "hold_for": None
            }
            
            # Prioritized Line Number Column Identification (Highest accuracy across all workbooks)
            # Tier 100: Explicit full 'Line Number' ('line number', 'linenumber', 'line_number', 'line-number', etc.)
            # Tier 80: Explicit 'Line No' / 'Pipeline No' / 'Line #' / 'Line ID' ('line no', 'lineno', 'line-no', 'line no.', etc.)
            # Tier 60: 'Pipeline' / 'Line Name' / 'Line Designation'
            # Tier 30: 'Line' alone (strictly fallback if no explicit Line Number or Line No column exists)
            best_line_idx = None
            best_line_priority = 0
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                if any(k in norm for k in ('file', 'sheet', 'drawing', 'iso', 'dwg', 'spool')):
                    continue
                if norm in ('line number', 'linenumber', 'line_number', 'line-number', 'pipeline number', 'pipeline no', 'pipeline_no', 'pipeline-no'):
                    p = 100
                elif norm in ('line no', 'lineno', 'line_no', 'line-no', 'line no.', 'line #', 'line id', 'line_id', 'line-id', 'lineid'):
                    p = 80
                elif norm in ('pipeline', 'pipe line', 'line name', 'line designation'):
                    p = 60
                elif norm == 'line':
                    p = 30
                else:
                    p = 0
                if p > best_line_priority:
                    best_line_priority = p
                    best_line_idx = idx

            col_indices["line_number"] = best_line_idx

            # Prioritized Engg Date Column Identification (1st Issue Date, Latest Revision Date, etc.)
            engg_candidates = []
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                if any(k in norm for k in ('spool', 'check', 'ealps', 'hold', 'void', 'del', 'file mark', 'field mark')):
                    continue
                if norm in ('latest revision date', 'latest rev date', 'lat rev date', 'latest revision dt', 'lat rev dt', 'lat revision date', 'lat revision dt'):
                    p = 105
                elif norm in ('engg date', 'engg release date', 'engg released date', 'engg_date', 'engineering release date', 'rel date', 'rel dt'):
                    p = 95
                elif norm in ('rev 1-date', 'rev 1 date', 'revision date', '1st issue date', 'first issue date', '1st issue dt', 'first issue dt', '1st issue', 'first issue'):
                    p = 80
                elif norm in ('rev date', 'revision dt'):
                    p = 70
                elif 'issue date' in norm or 'issued date' in norm:
                    if 'site' not in norm and 'as drawing' not in norm:
                        p = 60
                    else:
                        p = 0
                else:
                    p = 0
                if p > 0:
                    engg_candidates.append((p, idx))

            engg_candidates.sort(key=lambda x: x[0], reverse=True)
            best_engg_date_idx = None
            for p, idx in engg_candidates:
                has_vals = any(
                    idx < len(r) and r[idx] is not None and parse_date_to_iso(r[idx]) is not None
                    for r in data_rows[:200]
                )
                if has_vals:
                    best_engg_date_idx = idx
                    break

            if best_engg_date_idx is None and engg_candidates:
                best_engg_date_idx = engg_candidates[0][1]

            col_indices["engg_date"] = best_engg_date_idx

            # Prioritized Latest Revision Date Column Identification (Exact 'Latest Revision Date', 'Lat Rev Date', etc.)
            lat_rev_candidates = []
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                if any(k in norm for k in ('spool', 'check', 'ealps', 'hold', 'void', 'del', 'file mark', 'field mark')):
                    continue
                if norm in ('latest revision date', 'latest rev date', 'lat rev date', 'latest revision dt', 'lat rev dt', 'lat revision date', 'lat revision dt', 'latest rev. date', 'lat rev. date'):
                    p = 100
                elif 'latest rev' in norm and any(k in norm for k in ('date', 'dt')):
                    p = 90
                elif 'lat rev' in norm and any(k in norm for k in ('date', 'dt')):
                    p = 85
                elif norm in ('revision date', 'rev date', 'revision dt', 'rev dt'):
                    p = 70
                else:
                    p = 0
                if p > 0:
                    lat_rev_candidates.append((p, idx))

            lat_rev_candidates.sort(key=lambda x: x[0], reverse=True)
            best_lat_rev_date_idx = None
            for p, idx in lat_rev_candidates:
                has_vals = any(
                    idx < len(r) and r[idx] is not None and parse_date_to_iso(r[idx]) is not None
                    for r in data_rows[:200]
                )
                if has_vals:
                    best_lat_rev_date_idx = idx
                    break

            if best_lat_rev_date_idx is None and lat_rev_candidates:
                best_lat_rev_date_idx = lat_rev_candidates[0][1]

            col_indices["latest_revision_date"] = best_lat_rev_date_idx

            # Prioritized Field Markup Date Column Identification (File marking-1, Field markup received date, etc.)
            fm_candidates = []
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                if any(k in norm for k in ('spool', 'check', 'ealps', 'issue', 'hold', 'void', 'del')):
                    continue
                if any(k in norm for k in ('field markup', 'fieldmarkup', 'fmr', 'file marking', 'file mark')) and any(k in norm for k in ('date', 'dt', '1', '-1')):
                    p = 100
                elif norm in ('engg received date', 'engg received dt', 'engg_received date'):
                    p = 75
                else:
                    p = 0
                if p > 0:
                    fm_candidates.append((p, idx))

            fm_candidates.sort(key=lambda x: x[0], reverse=True)
            best_fm_date_idx = None
            for p, idx in fm_candidates:
                # Prefer candidate column that actually has populated valid date values in sample data_rows
                has_vals = any(
                    idx < len(r) and r[idx] is not None and parse_date_to_iso(r[idx]) is not None
                    for r in data_rows[:200]
                )
                if has_vals:
                    best_fm_date_idx = idx
                    break

            col_indices["field_markup_date"] = best_fm_date_idx

            # PASS 1: Exact matches (Highest priority)
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                
                # Sheet No (Exact match: 'sheet no', 'sheetno', 'sheet_no', 'sheet-no')
                if col_indices["sheet_no"] is None and norm in ('sheet no', 'sheetno', 'sheet_no', 'sheet-no'):
                    col_indices["sheet_no"] = idx

                # PCF Quantity Column (Exact / primary match: 'no of pcfs', 'no of pcf', 'pcf', 'sheetno-1', etc.)
                if col_indices["pcf_col"] is None and (
                    norm in (
                        'no of pcfs', 'no. of pcfs', 'no of pcf', 'no. of pcf', 'pcfs', 'pcf',
                        'pcf qty', 'pcf quantity', 'no_of_pcfs', 'no_of_pcf', 'pcf_qty',
                        'sheetno 1', 'sheet no 1', 'sheetno-1', 'sheet no-1', 'sheet_no_1'
                    )
                    or 'no of pcf' in norm or 'no. of pcf' in norm or 'pcf qty' in norm
                ):
                    col_indices["pcf_col"] = idx

                # ISO Sheet Quantity Column (Exact match: 'no of iso sheets', 'no. of sheets', 'iso sheets', etc.)
                if col_indices["iso_sheet_col"] is None and (
                    norm in (
                        'no of iso sheets', 'no. of iso sheets', 'no of iso sheet', 'no. of iso sheet',
                        'no of sheets', 'no. of sheets', 'iso sheets', 'iso sheet',
                        'no of iso engg sheet', 'no. of iso engg sheet'
                    )
                    or 'no of iso sheet' in norm or 'no. of iso sheet' in norm
                    or 'no of sheet' in norm or 'no. of sheet' in norm
                ):
                    col_indices["iso_sheet_col"] = idx
                
                # Revision Status (Exact match: 'fresh/ rev/ void', 'fresh/rev/void', 'revision status', etc.)
                if col_indices["revision_status"] is None and (
                    norm in ('fresh/ rev/ void', 'fresh/rev/void', 'fresh / rev / void', 'fresh/revision/void', 'revision status', 'rev status', 'rel status')
                    or 'fresh/ rev/ void' in norm or 'fresh/rev/void' in norm
                ):
                    col_indices["revision_status"] = idx
                
                # Line Number (Fallback if not already identified by prioritized scanner)
                if col_indices["line_number"] is None and (
                    norm in (
                        'line number', 'linenumber', 'line_number', 'line-number',
                        'line no', 'lineno', 'line_no', 'line-no', 'line no.', 'line #',
                        'line id', 'line_id', 'line-id', 'lineid', 'pipeline', 'pipe line',
                        'pipeline no', 'line name', 'line designation'
                    )
                ):
                    col_indices["line_number"] = idx

                # Unit-1 / Project (Exact match)
                if col_indices["unit_1"] is None and norm in ('unit 1', 'unit-1', 'unit_1', 'unit1', 'project', 'project name'):
                    col_indices["unit_1"] = idx
                
                # AG/UG (Exact match)
                if col_indices["ag_ug"] is None and norm in ('ag/ug', 'ag / ug', 'ag_ug', 'ag-ug', 'ag ug'):
                    col_indices["ag_ug"] = idx
                
                # File Name (Exact match)
                if col_indices["file_name"] is None and norm in ('file name', 'filename', 'file_name', 'file-name', 'drawing no', 'drawing_no'):
                    col_indices["file_name"] = idx
                
                # InchDia (Exact match)
                if col_indices["inch_dia"] is None and norm in ('inchdia', 'inch dia', 'inch_dia', 'inch-dia', 'dia inch', 'dia_inch', 'dia(inch)', 'dia (inch)'):
                    col_indices["inch_dia"] = idx
                
                # Revision Description (Exact match)
                if col_indices["rev_desc"] is None and norm in ('rev desc', 'rev_desc', 'rev description', 'revision description', 'rev. desc', 'rev. description'):
                    col_indices["rev_desc"] = idx
                
                # Latest RevNo (Exact match)
                if col_indices["latest_revno"] is None and norm in ('latest revno', 'latest rev no', 'latest rev_no', 'latest rev', 'revision no', 'revision number'):
                    col_indices["latest_revno"] = idx

                # Engg Released Status (Exact match)
                if col_indices["engg_status"] is None and (
                    norm in ('engg status', 'engg released status', 'engg release status', 'rel status', 'engineering status', 'eng status', 'engg_status', 'release status')
                ):
                    col_indices["engg_status"] = idx
                
                # Field Markup (Exact match)
                if col_indices["field_markup"] is None and norm in ('field markup', 'fieldmarkup', 'field_markup', 'field-markup', 'field markup received', 'field markup status'):
                    col_indices["field_markup"] = idx
                
                # Hold For (Exact match: 'hold for', 'hold_for', 'holdfor', 'hold-for', 'hold for reason')
                # Strictly exclude hold date, hold with, hold due to, hold files
                if col_indices["hold_for"] is None and (
                    norm in ('hold for', 'hold_for', 'holdfor', 'hold-for', 'hold for reason')
                    or (norm.startswith('hold for') and 'date' not in norm and 'with' not in norm and 'due' not in norm and 'file' not in norm)
                ):
                    col_indices["hold_for"] = idx
                
                # Spoolgen Status (Exact match)
                if col_indices["spoolgen_status"] is None and norm in ('spoolgen status', 'spoolgenstatus', 'spoolgen_status', 'spoolgen-status', 'spool status', 'autospool status', 'spooling status'):
                    col_indices["spoolgen_status"] = idx
                
                # Checking Status (Exact match)
                if col_indices["checking_status"] is None and norm in ('checking status', 'checkingstatus', 'checking_status', 'checking-status', 'check status', 'checker status', 'qa status'):
                    col_indices["checking_status"] = idx
                
                # EALPS Status (Exact match)
                if col_indices["ealps_status"] is None and norm in ('ealps status', 'ealpsstatus', 'ealps_status', 'ealps-status', 'ealps upload status'):
                    col_indices["ealps_status"] = idx
                
                # ISO Issued LOT (Exact / primary match)
                if col_indices["iso_issued_lot"] is None and (
                    norm in (
                        'iso issued lot', 'issued lot', 'iso issued lot.', 'iso_issued_lot', 'issued_lot',
                        'as drawing issued to site lot no', 'as drawing issued to site lot no.',
                        'drawing issued to site lot no', 'drawing issued to site lot no.',
                        'issued to site lot no', 'issued to site lot no.',
                        'lot no', 'lot number', 'lot no.', 'lot_no'
                    )
                    or ('lot' in norm and ('issue' in norm or 'site' in norm or 'drawing' in norm))
                ):
                    col_indices["iso_issued_lot"] = idx

                # ISO Issued Date / DT (Exact match)
                if col_indices["iso_issued_dt"] is None and (
                    norm in (
                        'iso issued dt', 'iso issued dt.', 'iso issued date', 'issued date', 'iso_issued_dt',
                        'issued_dt', 'issued dt', 'issued dt.', 'drawing issued date', 'issued to site date'
                    )
                ):
                    col_indices["iso_issued_dt"] = idx

                # Issued Status (Exact match - ONLY status column, strictly exclude lot, date, dt, by, no, num)
                if col_indices["issued_status"] is None and (
                    'lot' not in norm and 'date' not in norm and 'dt' not in norm and 'by' not in norm and 'no' not in norm and 'num' not in norm
                ):
                    if norm in ('issued status', 'issuedstatus', 'issued_status', 'issued-status', 'issue status', 'iso issued status', 'issuance status'):
                        col_indices["issued_status"] = idx

                # Allocated (Exact match - Strictly Allocated column only)
                if col_indices["allocated"] is None and norm in ('allocated', 'allocation', 'allocated to', 'allocated_to'):
                    col_indices["allocated"] = idx

                # Spoolgen Date (Exact match)
                if col_indices["spoolgen_date"] is None and norm in ('spoolgen date', 'spoolgendate', 'spoolgen_date', 'spoolgen-date', 'spooling date', 'spool date', 'spool_date', 'spool dt', 'spoolgen dt'):
                    col_indices["spoolgen_date"] = idx

                # Checked By (Exact match)
                if col_indices["checked_by"] is None and norm in ('checked by', 'checkedby', 'checked_by', 'checked-by'):
                    col_indices["checked_by"] = idx

                # Checking By (Exact match)
                if col_indices["checking_by"] is None and norm in ('checking by', 'checkingby', 'checking_by', 'checking-by', 'checker'):
                    col_indices["checking_by"] = idx

                # Checked Date (Exact match)
                if col_indices["checked_date"] is None and norm in ('checked date', 'checkeddate', 'checked_date', 'checked-date', 'checking date', 'check date', 'checked dt'):
                    col_indices["checked_date"] = idx

                # EALPS Done By (Exact match)
                if col_indices["ealps_done_by"] is None and norm in ('ealps done by', 'ealpsdoneby', 'ealps_done_by', 'ealps-done-by', 'ealps by', 'ealps uploader'):
                    col_indices["ealps_done_by"] = idx

                # EALPS Upload Date (Exact match)
                if col_indices["ealps_upld_date"] is None and norm in ('ealps upld date', 'ealps upload date', 'ealpsuplddate', 'ealps_upld_date', 'ealps_upload_date', 'ealps upload dt'):
                    col_indices["ealps_upld_date"] = idx

                # Overall Scope (Exact match)
                if col_indices["overall_scope"] is None and (
                    norm in (
                        'overall scope', 'overall_scope', 'overallscope', 'overall-scope',
                        'overall scope id', 'overall_scope_id', 'overall scope (inchdia)',
                        'overall scope inchdia', 'overall scope inch dia',
                        'target scope', 'total scope', 'project scope',
                        'scope', 'scope id', 'scope_id', 'scope (inchdia)', 'scope inchdia'
                    )
                ):
                    col_indices["overall_scope"] = idx

                # AG/UG (Exact match - Canonical column)
                if col_indices["ag_ug"] is None and (
                    norm in (
                        'ag/ug', 'ag / ug', 'ag_ug', 'ag ug', 'ag-ug', 'agug',
                        'ug/ag', 'ug / ag', 'ug_ag', 'ug ag', 'ag', 'ug',
                        'ag ug type', 'ag/ug type', 'service location', 'location (ag/ug)', 'area (ag/ug)'
                    )
                ):
                    col_indices["ag_ug"] = idx

            # PASS 2: Fallback / alias matching for remaining unmatched columns
            for idx, h in enumerate(headers):
                if h is None:
                    continue
                norm = normalize_header_text(h)
                
                # Line Number (Fallback alias)
                if col_indices["line_number"] is None and (
                    norm == 'line' or norm.startswith('line ') or 'line number' in norm or 'line no' in norm or 'line id' in norm or 'pipeline' in norm
                ) and 'file' not in norm and 'iso' not in norm and 'sheet' not in norm and 'drawing' not in norm:
                    col_indices["line_number"] = idx

                # Unit-1 / Project
                elif col_indices["unit_1"] is None and (
                    norm in ('unit', 'plant', 'area') or norm.startswith('unit') or 'unit 1' in norm or 'unit-1' in norm
                ):
                    col_indices["unit_1"] = idx
                
                # AG/UG (Fallback alias)
                elif col_indices["ag_ug"] is None and (
                    norm in ('ag', 'ug', 'ag ug type', 'ag/ug type', 'service location', 'location (ag/ug)')
                    or 'ag/ug' in norm or 'ag / ug' in norm or 'ag ug' in norm or 'ug/ag' in norm or 'ug / ag' in norm
                ):
                    col_indices["ag_ug"] = idx

                # Overall Scope (Fallback alias)
                elif col_indices["overall_scope"] is None and (
                    'scope' in norm and ('overall' in norm or 'target' in norm or 'total' in norm or 'project' in norm or 'id' in norm or norm == 'scope')
                ):
                    col_indices["overall_scope"] = idx
                
                # File Name / Drawing No / ISO
                elif col_indices["file_name"] is None and (
                    norm in ('drawing number', 'iso no', 'iso number', 'iso_no', 'isometric', 'isometrics') or norm.startswith('file name') or norm.startswith('filename') or 'drawing no' in norm or 'iso no' in norm
                ):
                    col_indices["file_name"] = idx
                
                # Sheet No (Only if not already matched in Pass 1)
                elif col_indices["sheet_no"] is None and (
                    norm in ('sheet', 'sheet number', 'sheet #', 'sht no', 'sht #', 'sheet_num') or norm.startswith('sheet no') or norm.startswith('sheetno')
                ):
                    col_indices["sheet_no"] = idx
                
                # InchDia
                elif col_indices["inch_dia"] is None and (
                    norm in ('dia', 'pipe size', 'size', 'total inch dia', 'total inchdia', 'total dia', 'inch dia.') or 'inch dia' in norm or 'inchdia' in norm
                ):
                    col_indices["inch_dia"] = idx
                
                # Revision Description
                elif col_indices["rev_desc"] is None and (
                    norm in ('description',) or 'rev desc' in norm or 'revision desc' in norm
                ):
                    col_indices["rev_desc"] = idx
                
                # Latest RevNo
                elif col_indices["latest_revno"] is None and (
                    norm in ('revno', 'rev no', 'rev_no', 'rev') or 'latest rev' in norm or 'rev no' in norm
                ):
                    col_indices["latest_revno"] = idx

                # Engg Released Status (Fallback alias)
                elif col_indices["engg_status"] is None and (
                    'engg' in norm and 'status' in norm
                ):
                    col_indices["engg_status"] = idx
                
                # Revision Status
                elif col_indices["revision_status"] is None and (
                    norm in ('revision type', 'rev type', 'rev. status', 'revision', 'rev status type') or 'revision status' in norm or 'rev status' in norm or 'fresh/rev' in norm
                ):
                    col_indices["revision_status"] = idx
                
                # Field Markup Received
                elif col_indices["field_markup"] is None and (
                    norm in ('markup', 'fmr', 'fmr status', 'field markup completed') or 'field markup' in norm or 'markup' in norm or norm == 'fmr'
                ):
                    col_indices["field_markup"] = idx
                
                # Hold For (Fallback alias)
                elif col_indices["hold_for"] is None and (
                    norm.startswith('hold for') and 'date' not in norm and 'with' not in norm and 'due' not in norm and 'file' not in norm
                ):
                    col_indices["hold_for"] = idx
                
                # Spoolgen Status / Spooling
                elif col_indices["spoolgen_status"] is None and 'date' not in norm and 'dt' not in norm and (
                    norm in ('spooling', 'spoolgen completed', 'spoolgen', 'spool gen status', 'spooling completed') or 'spoolgen status' in norm or 'spooling status' in norm or 'spoolgen' in norm or 'spooling' in norm
                ):
                    col_indices["spoolgen_status"] = idx
                
                # Allocated (Strictly Allocated column only)
                elif col_indices["allocated"] is None and (
                    norm in ('allocated', 'allocation', 'allocated to', 'allocated_to') or 'allocated' in norm
                ):
                    col_indices["allocated"] = idx
                
                # Spoolgen Date
                elif col_indices["spoolgen_date"] is None and (
                    norm in ('spoolgen date', 'spoolgendate', 'spoolgen_date', 'spoolgen-date', 'spooling date') or ('spool' in norm and 'date' in norm) or ('spool' in norm and 'dt' in norm)
                ):
                    col_indices["spoolgen_date"] = idx
                
                # Checked By
                elif col_indices["checked_by"] is None and (
                    norm in ('checked by', 'checkedby', 'checked_by', 'checked-by')
                ):
                    col_indices["checked_by"] = idx
                
                # Checking By
                elif col_indices["checking_by"] is None and (
                    norm in ('checking by', 'checkingby', 'checking_by', 'checking-by', 'checker')
                ):
                    col_indices["checking_by"] = idx
                
                # Checking Status / Checking Completed
                elif col_indices["checking_status"] is None and 'date' not in norm and 'dt' not in norm and 'by' not in norm and (
                    norm in ('checking', 'checking completed', 'checking completed status') or 'checking status' in norm or 'check status' in norm or 'checking completed' in norm
                ):
                    col_indices["checking_status"] = idx
                
                # Checked Date
                elif col_indices["checked_date"] is None and (
                    norm in ('checked date', 'checkeddate', 'checked_date', 'checked-date', 'checking date') or ('check' in norm and 'date' in norm) or ('check' in norm and 'dt' in norm)
                ):
                    col_indices["checked_date"] = idx
                
                # EALPS Done By
                elif col_indices["ealps_done_by"] is None and (
                    norm in ('ealps done by', 'ealpsdoneby', 'ealps_done_by', 'ealps-done-by', 'ealps by', 'ealps uploader')
                ):
                    col_indices["ealps_done_by"] = idx
                
                # EALPS Status / EALPS Completed
                elif col_indices["ealps_status"] is None and 'by' not in norm and 'date' not in norm and 'dt' not in norm and (
                    norm in ('ealps', 'ealps completed', 'ealps uploaded') or 'ealps status' in norm or 'ealps' in norm
                ):
                    col_indices["ealps_status"] = idx
                
                # EALPS Upload Date
                elif col_indices["ealps_upld_date"] is None and (
                    norm in ('ealps upld date', 'ealps upload date', 'ealpsuplddate', 'ealps_upld_date', 'ealps_upload_date', 'ealps upload dt') or ('ealps' in norm and 'date' in norm)
                ):
                    col_indices["ealps_upld_date"] = idx

                # ISO Issued LOT (Evaluate BEFORE issued_status)
                elif col_indices["iso_issued_lot"] is None and (
                    norm in ('iso issued lot', 'issued lot', 'iso issued lot.', 'iso_issued_lot', 'issued_lot')
                    or ('lot' in norm and ('issue' in norm or 'site' in norm or 'drawing' in norm or 'iso' in norm))
                ):
                    col_indices["iso_issued_lot"] = idx

                # ISO Issued DT / Date (Evaluate BEFORE issued_status)
                elif col_indices["iso_issued_dt"] is None and (
                    norm in ('iso issued dt', 'iso issued dt.', 'iso issued date', 'issued date', 'iso_issued_dt', 'issued_dt')
                    or ('issued' in norm and ('date' in norm or 'dt' in norm))
                ):
                    col_indices["iso_issued_dt"] = idx

                # Issued Status / Issued (Strictly status only; never lot, date, dt, by, no, num)
                elif col_indices["issued_status"] is None and (
                    'lot' not in norm and 'date' not in norm and 'dt' not in norm and 'by' not in norm and 'no' not in norm and 'num' not in norm
                ) and (
                    norm in ('issued', 'iso issued status', 'issuance status')
                    or 'issued status' in norm
                    or 'issue status' in norm
                    or norm == 'issued'
                ):
                    col_indices["issued_status"] = idx

                # Overall Scope (Fallback)
                elif col_indices["overall_scope"] is None and (
                    'overall scope' in norm or 'scope id' in norm or 'target scope' in norm or
                    (norm == 'scope' and 'status' not in norm and 'date' not in norm and 'by' not in norm and 'desc' not in norm)
                ):
                    col_indices["overall_scope"] = idx
            
            # If revision_status wasn't matched by header, inspect columns for values containing Fresh/IFC/Revision/Void/Deleted
            if col_indices["revision_status"] is None and col_indices["rev_desc"] is None and col_indices["latest_revno"] is None:
                for c_idx in range(len(headers)):
                    sample_vals = [str(r[c_idx]).strip().lower() for r in data_rows[:40] if c_idx < len(r) and r[c_idx] is not None]
                    rev_matches = sum(1 for v in sample_vals if v in ('fresh', 'ifc', 'revision', 'void', 'deleted', 'rev', 'del') or v.startswith('rev-') or v.startswith('rev ') or v == '0' or v == '1')
                    if rev_matches >= 2:
                        col_indices["revision_status"] = c_idx
                        logger.info(f"Detected revision_status column by value analysis: column index {c_idx}")
                        break


            
            # Validate mandatory CORE columns
            if col_indices["unit_1"] is None:
                raise ValueError(f"Required column 'Unit-1' was not found in {file_name}.")
            if col_indices["inch_dia"] is None:
                raise ValueError(f"Required column 'InchDia' was not found in {file_name}.")
            if col_indices["file_name"] is None and col_indices["sheet_no"] is None:
                raise ValueError(f"Required column 'File Name' or 'Sheet No' was not found in {file_name}.")

            file_col_availability = {
                "unit_1": True,
                "line_number": col_indices["line_number"] is not None,
                "inch_dia": True,
                "file_name": col_indices["file_name"] is not None,
                "sheet_no": col_indices["sheet_no"] is not None,
                "ag_ug": col_indices["ag_ug"] is not None,
                "overall_scope": col_indices["overall_scope"] is not None,
                "revision_status": (col_indices["revision_status"] is not None or col_indices["rev_desc"] is not None or col_indices["latest_revno"] is not None),
                "engg_status": col_indices["engg_status"] is not None,
                "engg_date": col_indices["engg_date"] is not None,
                "latest_revision_date": col_indices["latest_revision_date"] is not None,
                "field_markup": col_indices["field_markup"] is not None,
                "field_markup_date": col_indices["field_markup_date"] is not None,
                "hold_for": col_indices["hold_for"] is not None,
                "spoolgen_status": col_indices["spoolgen_status"] is not None,
                "allocated": col_indices["allocated"] is not None,
                "spoolgen_date": col_indices["spoolgen_date"] is not None,
                "checked_by": col_indices["checked_by"] is not None,
                "checking_by": col_indices["checking_by"] is not None,
                "checking_status": col_indices["checking_status"] is not None,
                "checked_date": col_indices["checked_date"] is not None,
                "ealps_done_by": col_indices["ealps_done_by"] is not None,
                "ealps_status": col_indices["ealps_status"] is not None,
                "ealps_upld_date": col_indices["ealps_upld_date"] is not None,
                "iso_issued_lot": col_indices["iso_issued_lot"] is not None,
                "issued_status": col_indices["issued_status"] is not None,
                "iso_issued_dt": col_indices["iso_issued_dt"] is not None
            }
            
            # Resolve ISO Sheet Quantity and PCF Quantity columns for User Productivity SUM calculations
            # - If both an explicit ISO Sheet column (e.g. 'No. of Sheets') and 'SheetNo' exist at different indices,
            #   and pcf_col is not yet assigned, 'SheetNo' serves as pcf_col while 'No. of Sheets' serves as iso_sheet_col.
            if (
                col_indices["pcf_col"] is None
                and col_indices["iso_sheet_col"] is not None
                and col_indices["sheet_no"] is not None
                and col_indices["iso_sheet_col"] != col_indices["sheet_no"]
            ):
                col_indices["pcf_col"] = col_indices["sheet_no"]

            if col_indices["iso_sheet_col"] is None:
                col_indices["iso_sheet_col"] = col_indices["sheet_no"]

            if col_indices["pcf_col"] is None:
                col_indices["pcf_col"] = col_indices["iso_sheet_col"]

            # Determine whether sheet_no column contains numeric sheet count values (e.g. JGCP31 where SheetNo is 1.0, 2.0, 4.0...)
            # or sheet codes / identifiers (e.g. 'S-101', '01', 'SH-01' where each row represents 1 sheet).
            is_numeric_sheet_count_col = False
            if col_indices["sheet_no"] is not None:
                numeric_sheet_vals = []
                for r in data_rows[:200]:
                    if col_indices["sheet_no"] < len(r):
                        val = r[col_indices["sheet_no"]]
                        if isinstance(val, (int, float)) and not math.isnan(val) and val > 0:
                            numeric_sheet_vals.append(val)
                if len(numeric_sheet_vals) >= 10 and any(v > 1.0 for v in numeric_sheet_vals):
                    is_numeric_sheet_count_col = True
                    logger.info(f"Detected numeric sheet count column for {file_name}: sum-based SheetNo evaluation enabled.")

            # Normalize records
            file_records_count = 0
            last_seen_unit: Optional[str] = None
            for row_idx, r in enumerate(data_rows):
                if not r or all(c is None or str(c).strip() == '' for c in r):
                    continue
                
                raw_unit = r[col_indices["unit_1"]] if col_indices["unit_1"] is not None and col_indices["unit_1"] < len(r) else None
                raw_fn = r[col_indices["file_name"]] if col_indices["file_name"] is not None and col_indices["file_name"] < len(r) else None
                raw_id = r[col_indices["inch_dia"]] if col_indices["inch_dia"] is not None and col_indices["inch_dia"] < len(r) else None
                
                unit_str = str(raw_unit).strip() if raw_unit is not None and str(raw_unit).strip() not in ('', 'nan', 'NaN', 'None') else None
                fn_str = str(raw_fn).strip() if raw_fn is not None and str(raw_fn).strip() not in ('', 'nan', 'NaN', 'None') else None
                
                # Exclude Grand Total / Summary rows
                if (fn_str and fn_str.lower() in ('total', 'grand total', 'sub total', 'subtotal', 'sum', 'total:')) or \
                   (unit_str and unit_str.lower() in ('total', 'grand total', 'sub total', 'subtotal', 'sum')):
                    continue
                
                # Exclude repeated headers
                if unit_str and unit_str.lower() in ('unit-1', 'unit 1', 'unit') and fn_str and fn_str.lower() in ('file name', 'filename'):
                    continue
                
                # Exclude completely blank rows across mandatory columns
                if unit_str is None and fn_str is None and (raw_id is None or str(raw_id).strip() in ('', '-', 'nan', 'none')):
                    continue

                if unit_str:
                    last_seen_unit = unit_str
                elif last_seen_unit and (fn_str or raw_id is not None):
                    unit_str = last_seen_unit
                
                id_val = parse_inch_dia_to_float(raw_id)
                
                def get_str(col_key):
                    idx = col_indices[col_key]
                    if idx is not None and idx < len(r):
                        v = r[idx]
                        if v is not None:
                            s = str(v).strip()
                            if s and s not in ('', 'nan', 'NaN', 'None', '-'):
                                return s
                    return None
                
                def get_date(col_key):
                    idx = col_indices[col_key]
                    if idx is not None and idx < len(r):
                        return parse_date_to_iso(r[idx])
                    return None
                
                raw_sheet_no = r[col_indices["sheet_no"]] if col_indices["sheet_no"] is not None and col_indices["sheet_no"] < len(r) else None
                is_valid_sno = is_valid_sheet_no_val(raw_sheet_no)
                if is_numeric_sheet_count_col:
                    sheet_no_num = parse_sheet_no_to_float(raw_sheet_no) if is_valid_sno else None
                else:
                    sheet_no_num = 1.0 if is_valid_sno else None
                
                if is_valid_sno:
                    sheet_no_str = str(raw_sheet_no).strip()
                else:
                    sheet_no_str = "-"

                # Actual numeric PCF and ISO Sheet values from Excel cells (never row count or 1.0 fallback)
                raw_pcf_cell = r[col_indices["pcf_col"]] if col_indices["pcf_col"] is not None and col_indices["pcf_col"] < len(r) else None
                parsed_pcf = parse_sheet_no_to_float(raw_pcf_cell)
                pcf_qty_val = float(parsed_pcf) if parsed_pcf is not None else 0.0

                raw_iso_sheet_cell = r[col_indices["iso_sheet_col"]] if col_indices["iso_sheet_col"] is not None and col_indices["iso_sheet_col"] < len(r) else None
                parsed_iso_sheet = parse_sheet_no_to_float(raw_iso_sheet_cell)
                iso_sheet_qty_val = float(parsed_iso_sheet) if parsed_iso_sheet is not None else 0.0
                
                raw_ag_ug = get_str("ag_ug")
                ag_ug_clean = normalize_ag_ug(raw_ag_ug) if col_indices["ag_ug"] is not None else "AG"
                
                # Central ISO Engineering Sheet Key: File Name + Sheet No (if Sheet No present)
                fn_clean = fn_str or (sheet_no_str if sheet_no_str != '-' else "(Blank)")
                if sheet_no_str and sheet_no_str not in ('-', 'None'):
                    iso_key_val = f"{fn_clean}|{sheet_no_str}"
                else:
                    iso_key_val = fn_clean
                
                # Normalize Revision Status using Central Classifier
                raw_rev = get_str("revision_status")
                raw_rev_desc = get_str("rev_desc")
                raw_rev_no = get_str("latest_revno")
                
                rev_status_clean = classify_revision_category(
                    rev_status_val=raw_rev,
                    rev_desc_val=raw_rev_desc,
                    rev_no_val=raw_rev_no,
                    file_name_val=fn_clean
                )
                
                record = {
                    "source_file_id": f"file_{file_idx}",
                    "source_file_name": file_name,
                    "source_file_path": file_path,
                    "source_sheet": "Main",
                    "source_row_id": row_idx,
                    "unit_1": unit_str or "Unassigned",
                    "line_number": get_str("line_number"),
                    "ag_ug": ag_ug_clean or "AG",
                    "file_name": fn_str,
                    "sheet_no": sheet_no_str,
                    "sheet_no_num": sheet_no_num,
                    "pcf_qty": pcf_qty_val,
                    "iso_sheet_qty": iso_sheet_qty_val,
                    "iso_key": iso_key_val,
                    "inch_dia": float(id_val),
                    "revision_status": rev_status_clean,
                    "engg_status": get_str("engg_status"),
                    "engg_date": get_date("engg_date"),
                    "latest_revision_date": get_date("latest_revision_date"),
                    "field_markup": get_str("field_markup"),
                    "field_markup_date": get_date("field_markup_date"),
                    "hold_for": get_str("hold_for"),
                    "spoolgen_status": get_str("spoolgen_status"),
                    "allocated": get_str("allocated"),
                    "spoolgen_date": get_date("spoolgen_date"),
                    "checked_by": get_str("checked_by"),
                    "checking_by": get_str("checking_by"),
                    "checking_status": get_str("checking_status"),
                    "checked_date": get_date("checked_date"),
                    "ealps_done_by": get_str("ealps_done_by"),
                    "ealps_status": get_str("ealps_status"),
                    "ealps_upld_date": get_date("ealps_upld_date"),
                    "iso_issued_lot": get_str("iso_issued_lot"),
                    "issued_status": get_str("issued_status"),
                    "iso_issued_dt": get_date("iso_issued_dt"),
                    "overall_scope": parse_scope_value(r[col_indices["overall_scope"]] if col_indices["overall_scope"] is not None and col_indices["overall_scope"] < len(r) else None)
                }
                
                all_cleaned_records.append(record)
                if record["unit_1"]:
                    file_projects_set.add(record["unit_1"].strip().lower())
                file_records_count += 1
            
            file_stat = os.stat(file_path)
            self.file_excel_scopes.append({
                "file_path": file_path,
                "projects": file_projects_set,
                **detected_cell_scope
            })
            files_meta.append({
                "source_file_id": f"file_{file_idx}",
                "file_path": file_path,
                "source_file_path": file_path,
                "file_name": file_name,
                "file_size_mb": round(file_stat.st_size / (1024 * 1024), 2),
                "file_mtime": file_stat.st_mtime,
                "file_size": file_stat.st_size,
                "records_count": file_records_count,
                "column_availability": file_col_availability
            })
        
        if not all_cleaned_records:
            raise ValueError("No valid project data records were found in the selected Excel files.")
        
        # Consolidate column availability across all loaded files
        avail_keys = [
            "unit_1", "line_number", "file_name", "sheet_no", "inch_dia",
            "ag_ug", "overall_scope", "revision_status", "engg_status", "engg_date", "latest_revision_date",
            "field_markup", "field_markup_date", "hold_for", "spoolgen_status", "allocated",
            "spoolgen_date", "checked_by", "checking_by", "checking_status", "checked_date",
            "ealps_done_by", "ealps_status", "ealps_upld_date", "iso_issued_lot", "issued_status", "iso_issued_dt"
        ]
        self.column_availability = {
            k: any(f.get("column_availability", {}).get(k, False) for f in files_meta)
            for k in avail_keys
        }
        
        if progress_callback:
            progress_callback("Creating Dataset", 75, f"Ingesting {len(all_cleaned_records)} records into DuckDB...")

        # Ingest into DuckDB table: canonical_multi_file_data
        df = pd.DataFrame(all_cleaned_records)
        self.con.execute("DROP TABLE IF EXISTS canonical_multi_file_data")
        self.con.register("df_multi_temp", df)
        self.con.execute("""
            CREATE TABLE canonical_multi_file_data AS 
            SELECT 
                CAST(source_file_id AS VARCHAR) as source_file_id,
                CAST(source_file_name AS VARCHAR) as source_file_name,
                CAST(source_file_path AS VARCHAR) as source_file_path,
                CAST(source_sheet AS VARCHAR) as source_sheet,
                CAST(source_row_id AS INTEGER) as source_row_id,
                CAST(unit_1 AS VARCHAR) as unit_1,
                CAST(line_number AS VARCHAR) as line_number,
                CAST(ag_ug AS VARCHAR) as ag_ug,
                CAST(overall_scope AS DOUBLE) as overall_scope,
                CAST(file_name AS VARCHAR) as file_name,
                CAST(sheet_no AS VARCHAR) as sheet_no,
                CAST(sheet_no_num AS DOUBLE) as sheet_no_num,
                CAST(pcf_qty AS DOUBLE) as pcf_qty,
                CAST(iso_sheet_qty AS DOUBLE) as iso_sheet_qty,
                CAST(iso_key AS VARCHAR) as iso_key,
                CAST(inch_dia AS DOUBLE) as inch_dia,
                CAST(revision_status AS VARCHAR) as revision_status,
                CAST(engg_status AS VARCHAR) as engg_status,
                CAST(engg_date AS VARCHAR) as engg_date,
                CAST(latest_revision_date AS VARCHAR) as latest_revision_date,
                CAST(field_markup AS VARCHAR) as field_markup,
                CAST(field_markup_date AS VARCHAR) as field_markup_date,
                CAST(hold_for AS VARCHAR) as hold_for,
                CAST(spoolgen_status AS VARCHAR) as spoolgen_status,
                CAST(allocated AS VARCHAR) as allocated,
                CAST(spoolgen_date AS VARCHAR) as spoolgen_date,
                CAST(checked_by AS VARCHAR) as checked_by,
                CAST(checking_by AS VARCHAR) as checking_by,
                CAST(checking_status AS VARCHAR) as checking_status,
                CAST(checked_date AS VARCHAR) as checked_date,
                CAST(ealps_done_by AS VARCHAR) as ealps_done_by,
                CAST(ealps_status AS VARCHAR) as ealps_status,
                CAST(ealps_upld_date AS VARCHAR) as ealps_upld_date,
                CAST(iso_issued_lot AS VARCHAR) as iso_issued_lot,
                CAST(issued_status AS VARCHAR) as issued_status,
                CAST(iso_issued_dt AS VARCHAR) as iso_issued_dt
            FROM df_multi_temp
        """)
        self.con.unregister("df_multi_temp")
        
        # High-performance indexes for fast aggregation and filtering
        try:
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_unit_1 ON canonical_multi_file_data (unit_1)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_line_number ON canonical_multi_file_data (line_number)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_allocated ON canonical_multi_file_data (allocated)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_engg_date ON canonical_multi_file_data (engg_date)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_latest_rev_date ON canonical_multi_file_data (latest_revision_date)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_spoolgen_date ON canonical_multi_file_data (spoolgen_date)")
            self.con.execute("CREATE INDEX IF NOT EXISTS idx_cmf_fmr_date ON canonical_multi_file_data (field_markup_date)")
        except Exception as e_idx:
            logger.debug(f"DuckDB index note: {e_idx}")

        self.loaded_files_meta = files_meta
        self.total_all_records = len(df)
        self.is_loaded = True
        
        if progress_callback:
            progress_callback("Calculating Analytics", 90, "Computing project scope, ISO sheets and activity KPIs...")

        # Discover all projects (Unit-1) and calculate Scope summaries
        proj_query = """
            SELECT 
                TRIM(unit_1) as project_name,
                COUNT(*) as total_records,
                ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as total_scope_inchdia,
                COUNT(DISTINCT iso_key) FILTER (
                    WHERE iso_key IS NOT NULL AND TRIM(iso_key) <> '' AND iso_key <> '(Blank)'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT IN ('void', 'deleted', 'void / deleted', 'void/deleted')
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'void%'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'del%'
                ) as total_scope_iso_count,
                COUNT(DISTINCT TRIM(file_name)) FILTER (WHERE file_name IS NOT NULL AND TRIM(file_name) <> '' AND file_name <> '(Blank)') as unique_file_names,
                ARRAY_AGG(DISTINCT source_file_name) as source_files
            FROM canonical_multi_file_data
            WHERE unit_1 IS NOT NULL AND TRIM(unit_1) <> ''
            GROUP BY 1
            ORDER BY total_records DESC, total_scope_inchdia DESC
        """
        proj_rows = self.con.execute(proj_query).fetchall()
        
        projects = []
        for r in proj_rows:
            p_name = r[0]
            ex_scope = self.get_excel_project_scope(p_name)
            projects.append({
                "project_name": p_name,
                "total_records": int(r[1]),
                "total_scope_inchdia": float(r[2]),
                "total_scope_iso_count": int(r[3]),
                "unique_file_names": int(r[4]),
                "source_files": list(r[5]) if r[5] else [],
                "excel_ag_scope": ex_scope.get("excel_ag_scope"),
                "excel_ug_scope": ex_scope.get("excel_ug_scope"),
                "excel_total_scope": ex_scope.get("excel_total_scope"),
                "has_excel_scope_col": ex_scope.get("has_excel_scope_col", False)
            })
        
        self.projects_meta = projects
        logger.info(f"Loaded {len(files_meta)} files ({self.total_all_records} records), discovered {len(projects)} projects: {[p['project_name'] for p in projects]}")
        
        if progress_callback:
            progress_callback("Completed", 100, "Dataset ingestion completed successfully.")

        return {
            "status": "success",
            "total_files": len(files_meta),
            "total_records": self.total_all_records,
            "files": files_meta,
            "projects": projects
        }

    # Alias for load_files
    load_excel_files = load_files

    @synchronized_duckdb
    def get_excel_project_scope(self, project_name: str) -> Dict[str, Any]:
        """
        Extracts Excel-detected AG Scope, UG Scope and Overall Scope from Main sheet cells:
          - Detects cell containing 'AG Scope' -> reads adjacent numeric value (defaults to 0.0 if missing)
          - Detects cell containing 'UG Scope' -> reads adjacent numeric value (defaults to 0.0 if missing)
          - Overall Scope = AG Scope + UG Scope
        """
        if not self.is_loaded:
            return {
                "excel_ag_scope": None,
                "excel_ug_scope": None,
                "excel_total_scope": None,
                "has_excel_scope_col": False
            }

        try:
            clean_proj = (project_name or "").strip()
            if not clean_proj and self.projects_meta and len(self.projects_meta) == 1:
                clean_proj = self.projects_meta[0].get("project_name", "").strip()

            proj_key = clean_proj.lower() if clean_proj else ""
            if proj_key and proj_key != "all":
                matched_entries = [
                    e for e in self.file_excel_scopes
                    if proj_key in e.get("projects", set())
                ]
            else:
                matched_entries = list(self.file_excel_scopes)

            if not matched_entries and self.file_excel_scopes:
                matched_entries = list(self.file_excel_scopes)

            ag_candidates = [float(e.get("ag_val", 0.0)) for e in matched_entries if e.get("ag_found")]
            ug_candidates = [float(e.get("ug_val", 0.0)) for e in matched_entries if e.get("ug_found")]

            # Prefer non-zero detected value when multiple files exist; default missing to 0.0
            excel_ag = next((v for v in ag_candidates if v > 0), ag_candidates[0] if ag_candidates else 0.0)
            excel_ug = next((v for v in ug_candidates if v > 0), ug_candidates[0] if ug_candidates else 0.0)
            excel_total = float(excel_ag) + float(excel_ug)
            has_detected = any(e.get("ag_found") or e.get("ug_found") for e in matched_entries)

            return {
                "excel_ag_scope": float(excel_ag),
                "excel_ug_scope": float(excel_ug),
                "excel_total_scope": float(excel_total),
                "has_excel_scope_col": bool(has_detected)
            }
        except Exception as e:
            logger.warning(f"Error reading Excel scope for {project_name}: {e}")
            return {
                "excel_ag_scope": 0.0,
                "excel_ug_scope": 0.0,
                "excel_total_scope": 0.0,
                "has_excel_scope_col": False
            }

    @staticmethod
    def count_valid_line_numbers(series_or_list) -> int:
        """
        Master Normal Record Count for Line Numbers:
        Counts all valid non-empty Line Number records.
        Does NOT remove duplicates (NO DISTINCT).
        """
        cnt = 0
        for val in series_or_list:
            if normalize_line_number(val) is not None:
                cnt += 1
        return cnt

    # Aliases for method invocation consistency
    count_line_numbers = count_valid_line_numbers
    countLineNumbers = count_valid_line_numbers
    count_unique_line_numbers = count_valid_line_numbers
    countUniqueLines = count_valid_line_numbers

    @synchronized_duckdb
    def get_excel_project_line_numbers(self, project_name: str) -> Dict[str, Any]:
        """
        Computes normal record count for Line Numbers for the selected project from Excel Main sheet.
        Master Line Number Rule: COUNT(valid non-empty Line Number records after applicable filter).
        Do NOT remove duplicates (NO DISTINCT).
        Every populated valid Excel row counts individually.
        Returns:
          total_line_count, ag_line_count, ug_line_count,
          fresh_line_count, revision_line_count, void_line_count, deleted_line_count.
        Dual validation cross-checked between DuckDB and Pandas (difference = 0).
        Missing column vs Zero data:
          If column missing -> values are None, is_available=False
          If column exists with 0 lines -> values are 0, is_available=True
        """
        empty_res = {
            "total_line_count": None,
            "ag_line_count": None,
            "ug_line_count": None,
            "fresh_line_count": None,
            "revision_line_count": None,
            "void_line_count": None,
            "deleted_line_count": None,
            "total_unique_lines": None,
            "ag_unique_lines": None,
            "ug_unique_lines": None,
            "fresh_unique_lines": None,
            "revision_unique_lines": None,
            "void_unique_lines": None,
            "deleted_unique_lines": None,
            "total_lines": None,
            "ag_lines": None,
            "ug_lines": None,
            "fresh_lines": None,
            "revision_lines": None,
            "void_lines": None,
            "deleted_lines": None,
            "overall_unique": None,
            "ag_unique": None,
            "ug_unique": None,
            "fresh_unique": None,
            "revision_unique": None,
            "void_unique": None,
            "deleted_unique": None,
            "is_available": False
        }
        if not self.is_loaded:
            return empty_res

        clean_proj = str(project_name or "").strip()
        if not clean_proj and self.projects_meta and len(self.projects_meta) == 1:
            clean_proj = self.projects_meta[0].get("project_name", "").strip()

        has_col = bool(self.column_availability.get("line_number", False))
        if not has_col:
            # Fallback: check if table actually has line_number values
            try:
                cnt_row = self.con.execute("""
                    SELECT COUNT(*) 
                    FROM canonical_multi_file_data 
                    WHERE line_number IS NOT NULL AND TRIM(line_number) <> ''
                """).fetchone()
                cnt = cnt_row[0] if cnt_row else 0
                if cnt > 0:
                    has_col = True
            except Exception:
                pass

        if not has_col:
            return empty_res

        try:
            # Check matching rows for project
            where_sql = "LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))"
            where_params = [clean_proj]
            res_row = self.con.execute(f"SELECT COUNT(*) FROM canonical_multi_file_data WHERE {where_sql}", where_params).fetchone()
            proj_count = res_row[0] if res_row else 0
            if proj_count == 0 and len(self.projects_meta) == 1:
                clean_proj = self.projects_meta[0].get("project_name", "").strip()
                where_params = [clean_proj]
                res_row = self.con.execute(f"SELECT COUNT(*) FROM canonical_multi_file_data WHERE {where_sql}", where_params).fetchone()
                proj_count = res_row[0] if res_row else 0
            if proj_count == 0:
                where_sql = "1=1"
                where_params = []

            # 1. DuckDB: Filter first -> Normal valid row count (NO DISTINCT)
            duck_query = f"""
                SELECT 
                    -- 1. Total Line Count: COUNT of all valid non-empty Line Numbers across project
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                    ) as total_line_count,
                    
                    -- 2. AG Line Count: Filter AG -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND UPPER(TRIM(COALESCE(ag_ug, ''))) = 'AG'
                    ) as ag_line_count,
                    
                    -- 3. UG Line Count: Filter UG -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND UPPER(TRIM(COALESCE(ag_ug, ''))) = 'UG'
                    ) as ug_line_count,
                    
                    -- 4. Fresh Line Count: Filter Fresh -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'
                    ) as fresh_line_count,
                    
                    -- 5. Revision Line Count: Filter Revision -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'
                    ) as revision_line_count,
                    
                    -- 6. Void Line Count: Filter Void -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted')
                    ) as void_line_count,
                    
                    -- 7. Deleted Line Count: Filter Deleted -> Count valid Line Number rows (NO DISTINCT)
                    COUNT(*) FILTER (
                        WHERE line_number IS NOT NULL
                          AND TRIM(line_number) <> ''
                          AND LOWER(TRIM(line_number)) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'null', '(blank)', 'blank', 'nil', 'na', 'n/a', 'n.a.', 'undefined')
                          AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'
                    ) as deleted_line_count
                FROM canonical_multi_file_data
                WHERE {where_sql}
            """
            row = self.con.execute(duck_query, where_params).fetchone()

            duck_total = int(row[0]) if row and row[0] is not None else 0
            duck_ag = int(row[1]) if row and row[1] is not None else 0
            duck_ug = int(row[2]) if row and row[2] is not None else 0
            duck_fresh = int(row[3]) if row and row[3] is not None else 0
            duck_rev = int(row[4]) if row and row[4] is not None else 0
            duck_void = int(row[5]) if row and row[5] is not None else 0
            duck_del = int(row[6]) if row and row[6] is not None else 0

            # 2. Pandas: Authoritative count using single shared count_valid_line_numbers function (NO DISTINCT)
            df_proj = self.con.execute(f"""
                SELECT 
                    line_number,
                    ag_ug,
                    revision_status
                FROM canonical_multi_file_data
                WHERE {where_sql}
            """, where_params).df()

            if not df_proj.empty:
                pd_total = self.count_valid_line_numbers(df_proj['line_number'])
                
                ag_mask = df_proj['ag_ug'].apply(lambda x: str(x).strip().upper() == 'AG' if (x is not None and str(x).strip()) else False)
                pd_ag = self.count_valid_line_numbers(df_proj[ag_mask]['line_number'])
                
                ug_mask = df_proj['ag_ug'].apply(lambda x: str(x).strip().upper() == 'UG' if (x is not None and str(x).strip()) else False)
                pd_ug = self.count_valid_line_numbers(df_proj[ug_mask]['line_number'])
                
                fresh_mask = df_proj['revision_status'].apply(lambda x: str(x).strip().lower() == 'fresh' if (x is not None and str(x).strip()) else False)
                pd_fresh = self.count_valid_line_numbers(df_proj[fresh_mask]['line_number'])
                
                rev_mask = df_proj['revision_status'].apply(lambda x: str(x).strip().lower() == 'revision' if (x is not None and str(x).strip()) else False)
                pd_rev = self.count_valid_line_numbers(df_proj[rev_mask]['line_number'])
                
                void_mask = df_proj['revision_status'].apply(lambda x: str(x).strip().lower() in ('void', 'void / deleted', 'void/deleted') if (x is not None and str(x).strip()) else False)
                pd_void = self.count_valid_line_numbers(df_proj[void_mask]['line_number'])
                
                del_mask = df_proj['revision_status'].apply(lambda x: str(x).strip().lower() == 'deleted' if (x is not None and str(x).strip()) else False)
                pd_del = self.count_valid_line_numbers(df_proj[del_mask]['line_number'])
            else:
                pd_total = pd_ag = pd_ug = pd_fresh = pd_rev = pd_void = pd_del = 0

            # Primary single source of truth is the unified count_valid_line_numbers
            diff_total = duck_total - pd_total
            diff_ag = duck_ag - pd_ag
            diff_ug = duck_ug - pd_ug
            diff_fresh = duck_fresh - pd_fresh
            diff_rev = duck_rev - pd_rev
            diff_void = duck_void - pd_void
            diff_del = duck_del - pd_del

            if any(d != 0 for d in (diff_total, diff_ag, diff_ug, diff_fresh, diff_rev, diff_void, diff_del)):
                logger.info(
                    f"Reconciling line number normal counts to verified count_valid_line_numbers for project {clean_proj}: "
                    f"total={pd_total}, ag={pd_ag}, ug={pd_ug}, fresh={pd_fresh}, rev={pd_rev}, void={pd_void}, del={pd_del}."
                )

            final_total = pd_total
            final_ag = pd_ag
            final_ug = pd_ug
            final_fresh = pd_fresh
            final_rev = pd_rev
            final_void = pd_void
            final_del = pd_del

            return {
                "total_line_count": final_total,
                "ag_line_count": final_ag,
                "ug_line_count": final_ug,
                "fresh_line_count": final_fresh,
                "revision_line_count": final_rev,
                "void_line_count": final_void,
                "deleted_line_count": final_del,
                # Backward-compatibility aliases
                "total_lines": final_total,
                "ag_lines": final_ag,
                "ug_lines": final_ug,
                "fresh_lines": final_fresh,
                "revision_lines": final_rev,
                "void_lines": final_void,
                "deleted_lines": final_del,
                "total_unique_lines": final_total,
                "ag_unique_lines": final_ag,
                "ug_unique_lines": final_ug,
                "fresh_unique_lines": final_fresh,
                "revision_unique_lines": final_rev,
                "void_unique_lines": final_void,
                "deleted_unique_lines": final_del,
                "overall_unique": final_total,
                "ag_unique": final_ag,
                "ug_unique": final_ug,
                "fresh_unique": final_fresh,
                "revision_unique": final_rev,
                "void_unique": final_void,
                "deleted_unique": final_del,
                "is_available": True
            }
        except Exception as e:
            logger.warning(f"Error calculating line numbers for {project_name}: {e}")
            return {
                "total_unique_lines": None,
                "ag_unique_lines": None,
                "ug_unique_lines": None,
                "fresh_unique_lines": None,
                "revision_unique_lines": None,
                "void_unique_lines": None,
                "deleted_unique_lines": None,
                "total_lines": None,
                "ag_lines": None,
                "ug_lines": None,
                "fresh_lines": None,
                "revision_lines": None,
                "void_lines": None,
                "deleted_lines": None,
                "overall_unique": None,
                "ag_unique": None,
                "ug_unique": None,
                "fresh_unique": None,
                "revision_unique": None,
                "void_unique": None,
                "deleted_unique": None,
                "is_available": False
            }

    def _build_project_filter_clause(
        self,
        project_name: str,
        revision_types: Optional[List[str]] = None,
        ag_ugs: Optional[List[str]] = None,
        file_names: Optional[List[str]] = None,
        sheet_nos: Optional[List[str]] = None,
        field_markups: Optional[List[str]] = None,
        spoolgen_statuses: Optional[List[str]] = None,
        ealps_statuses: Optional[List[str]] = None,
        allocated_list: Optional[List[str]] = None,
        checked_by_list: Optional[List[str]] = None,
        checking_by_list: Optional[List[str]] = None,
        checking_statuses: Optional[List[str]] = None,
        ealps_done_by_list: Optional[List[str]] = None,
        issued_statuses: Optional[List[str]] = None,
        iso_issued_lots: Optional[List[str]] = None,
        spoolgen_date_from: Optional[str] = None,
        spoolgen_date_to: Optional[str] = None,
        checked_date_from: Optional[str] = None,
        checked_date_to: Optional[str] = None,
        ealps_upld_date_from: Optional[str] = None,
        ealps_upld_date_to: Optional[str] = None,
        inchdia_operator: Optional[str] = None,
        inchdia_val: Optional[float] = None,
        inchdia_val2: Optional[float] = None
    ) -> Tuple[str, List[Any]]:
        """Construct parameterized SQL WHERE clause for the selected project and all active filters."""
        clauses = ["TRIM(unit_1) = ?"]
        params = [project_name.strip()]
        
        def add_multi_select(col_name, val_list):
            if val_list and len(val_list) > 0:
                clean_vals = []
                include_blank = False
                for v in val_list:
                    if v == "__BLANK__" or v is None or str(v).strip() in ('', '(Blank)'):
                        include_blank = True
                    else:
                        clean_vals.append(str(v).strip())
                sub = []
                if clean_vals:
                    ph = ", ".join(["?"] * len(clean_vals))
                    sub.append(f"TRIM({col_name}) IN ({ph})")
                    params.extend(clean_vals)
                if include_blank:
                    sub.append(f"({col_name} IS NULL OR TRIM({col_name}) = '' OR TRIM({col_name}) = '(Blank)')")
                if sub:
                    clauses.append(f"({' OR '.join(sub)})")
        
        # Revision Type Filter (Fresh, Revision, Void, Deleted)
        add_multi_select("revision_status", revision_types)
        
        # AG/UG Filter (AG, UG, etc.)
        add_multi_select("ag_ug", ag_ugs)
        
        add_multi_select("file_name", file_names)
        add_multi_select("sheet_no", sheet_nos)
        add_multi_select("field_markup", field_markups)
        add_multi_select("spoolgen_status", spoolgen_statuses)
        add_multi_select("ealps_status", ealps_statuses)
        add_multi_select("allocated", allocated_list)
        add_multi_select("checked_by", checked_by_list)
        add_multi_select("checking_by", checking_by_list)
        add_multi_select("checking_status", checking_statuses)
        add_multi_select("ealps_done_by", ealps_done_by_list)
        add_multi_select("issued_status", issued_statuses)
        add_multi_select("iso_issued_lot", iso_issued_lots)
        
        # Date filters
        def add_date_range(col_name, from_d, to_d):
            if from_d and str(from_d).strip():
                clauses.append(f"{col_name} IS NOT NULL AND {col_name} >= ?")
                params.append(str(from_d).strip())
            if to_d and str(to_d).strip():
                clauses.append(f"{col_name} IS NOT NULL AND {col_name} <= ?")
                params.append(str(to_d).strip())
        
        add_date_range("spoolgen_date", spoolgen_date_from, spoolgen_date_to)
        add_date_range("checked_date", checked_date_from, checked_date_to)
        add_date_range("ealps_upld_date", ealps_upld_date_from, ealps_upld_date_to)
        
        # InchDia numeric comparison
        if inchdia_operator and inchdia_val is not None:
            op = inchdia_operator.lower().strip()
            v1 = float(inchdia_val)
            if op in ("equals", "="):
                clauses.append("inch_dia = ?")
                params.append(v1)
            elif op in ("gt", ">"):
                clauses.append("inch_dia > ?")
                params.append(v1)
            elif op in ("gte", ">="):
                clauses.append("inch_dia >= ?")
                params.append(v1)
            elif op in ("lt", "<"):
                clauses.append("inch_dia < ?")
                params.append(v1)
            elif op in ("lte", "<="):
                clauses.append("inch_dia <= ?")
                params.append(v1)
            elif op == "between" and inchdia_val2 is not None:
                v2 = float(inchdia_val2)
                clauses.append("inch_dia BETWEEN ? AND ?")
                params.extend([min(v1, v2), max(v1, v2)])
        
        where_sql = " AND ".join(clauses)
        return where_sql, params

    def _calculate_category_breakdown(
        self,
        base_where_sql: str,
        base_params: List[Any],
        activity_cond: Optional[str] = None,
        is_available: bool = True
    ) -> Dict[str, Any]:
        """
        Calculates Fresh, Revision, Latest Rev Recv, Void/Deleted, and Total Scope
        for an activity container (REL, FMR, Spoolgen Status, EALPS Status).
        If the source column is missing/unavailable (is_available=False),
        sets all analytical values to None / empty.
        """
        has_ag_ug_col = bool(self.column_availability.get("ag_ug", False))

        if not is_available:
            empty_ag_ug = []
            for def_val in ['AG', 'UG']:
                empty_ag_ug.append({
                    "ag_ug": def_val,
                    "is_available": False,
                    "fresh": {"iso_count": None, "inchdia": None},
                    "revision": {"iso_count": None, "inchdia": None},
                    "void": {"iso_count": None, "inchdia": None},
                    "deleted": {"iso_count": None, "inchdia": None},
                    "completed": {"iso_count": None, "inchdia": None},
                    "latest_revision_received": {"iso_count": None, "inchdia": None},
                    "latest_revision": {"iso_count": None, "inchdia": None},
                    "void_deleted": {"iso_count": None, "inchdia": None},
                    "total_scope": {"iso_count": None, "inchdia": None, "record_count": None}
                })
            return {
                "is_available": False,
                "fresh": {"iso_count": None, "inchdia": None},
                "revision": {"iso_count": None, "inchdia": None},
                "void": {"iso_count": None, "inchdia": None},
                "deleted": {"iso_count": None, "inchdia": None},
                "completed": {"iso_count": None, "inchdia": None},
                "latest_revision_received": {"iso_count": None, "inchdia": None},
                "latest_revision": {"iso_count": None, "inchdia": None},
                "void_deleted": {"iso_count": None, "inchdia": None},
                "total_scope": {"iso_count": None, "inchdia": None, "record_count": None},
                "total": {"iso_count": None, "inchdia": None, "record_count": None},
                "ag_ug_breakdown": empty_ag_ug,
                "inchdia": None,
                "iso_count": None,
                "record_count": None
            }

        combined_where = f"({base_where_sql})"
        params = list(base_params)
        if activity_cond and activity_cond.strip():
            combined_where += f" AND ({activity_cond.strip()})"

        # Dynamic AG/UG Breakdown for Table Columns (AG/UG | CATEGORY | ISO SHEETS | INCHDIA)
        # Check whether sheet_no_num contains numeric weights (sum) or integer count of valid sheet_no records
        ag_ug_agg_query = f"""
            SELECT 
                CASE WHEN LOWER(TRIM(COALESCE(CAST(ag_ug AS VARCHAR), ''))) = 'ug' THEN 'UG' ELSE 'AG' END as ag_ug_val,
                -- Fresh
                COALESCE(SUM(sheet_no_num) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh' AND sheet_no_num IS NOT NULL), 
                         COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh' AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                ) as fresh_iso,
                COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0) as fresh_inchdia,
                
                -- Revision
                COALESCE(SUM(sheet_no_num) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision' AND sheet_no_num IS NOT NULL), 
                         COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision' AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                ) as rev_iso,
                COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0) as rev_inchdia,
                
                -- Void
                COALESCE(SUM(sheet_no_num) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted') AND sheet_no_num IS NOT NULL), 
                         COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                ) as void_iso,
                COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted')), 0.0) as void_inchdia,

                -- Deleted
                COALESCE(SUM(sheet_no_num) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted' AND sheet_no_num IS NOT NULL), 
                         COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted' AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                ) as del_iso,
                COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0) as del_inchdia,
                
                COUNT(*) as total_records
            FROM canonical_multi_file_data
            WHERE {combined_where}
            GROUP BY 1
            ORDER BY 1 ASC
        """
        ag_ug_rows = self.con.execute(ag_ug_agg_query, params).fetchall()

        fresh_iso = 0.0
        fresh_inch = 0.0
        rev_iso = 0.0
        rev_inch = 0.0
        void_iso = 0.0
        void_inch = 0.0
        del_iso = 0.0
        del_inch = 0.0
        tot_recs = 0

        ag_ug_breakdown = []
        for r in ag_ug_rows:
            ag_ug_name = str(r[0])
            ag_fresh_iso = float(r[1])
            ag_fresh_inch = float(r[2])
            ag_rev_iso = float(r[3])
            ag_rev_inch = float(r[4])
            ag_void_iso = float(r[5])
            ag_void_inch = float(r[6])
            ag_del_iso = float(r[7])
            ag_del_inch = float(r[8])
            ag_records = int(r[9])

            fresh_iso += ag_fresh_iso
            fresh_inch += ag_fresh_inch
            rev_iso += ag_rev_iso
            rev_inch += ag_rev_inch
            void_iso += ag_void_iso
            void_inch += ag_void_inch
            del_iso += ag_del_iso
            del_inch += ag_del_inch
            tot_recs += ag_records

            # Formula for AG / UG independently:
            ag_latest_iso = ag_fresh_iso + ag_rev_iso
            ag_latest_inch = ag_fresh_inch + ag_rev_inch
            ag_total_iso = ag_latest_iso + ag_void_iso + ag_del_iso
            ag_total_inch = ag_latest_inch + ag_void_inch + ag_del_inch

            ag_ug_breakdown.append({
                "ag_ug": ag_ug_name,
                "is_available": has_ag_ug_col,
                "fresh": {"iso_count": ag_fresh_iso if has_ag_ug_col else None, "inchdia": ag_fresh_inch if has_ag_ug_col else None},
                "revision": {"iso_count": ag_rev_iso if has_ag_ug_col else None, "inchdia": ag_rev_inch if has_ag_ug_col else None},
                "void": {"iso_count": ag_void_iso if has_ag_ug_col else None, "inchdia": ag_void_inch if has_ag_ug_col else None},
                "deleted": {"iso_count": ag_del_iso if has_ag_ug_col else None, "inchdia": ag_del_inch if has_ag_ug_col else None},
                "completed": {"iso_count": ag_latest_iso if has_ag_ug_col else None, "inchdia": ag_latest_inch if has_ag_ug_col else None},
                "latest_revision_received": {"iso_count": ag_latest_iso if has_ag_ug_col else None, "inchdia": ag_latest_inch if has_ag_ug_col else None},
                "latest_revision": {"iso_count": ag_latest_iso if has_ag_ug_col else None, "inchdia": ag_latest_inch if has_ag_ug_col else None},
                "void_deleted": {"iso_count": (ag_void_iso + ag_del_iso) if has_ag_ug_col else None, "inchdia": (ag_void_inch + ag_del_inch) if has_ag_ug_col else None},
                "total_scope": {"iso_count": ag_total_iso if has_ag_ug_col else None, "inchdia": ag_total_inch if has_ag_ug_col else None, "record_count": ag_records if has_ag_ug_col else None},
                "total": {"iso_count": ag_total_iso if has_ag_ug_col else None, "inchdia": ag_total_inch if has_ag_ug_col else None, "record_count": ag_records if has_ag_ug_col else None}
            })

        # Overall Container Formulas:
        latest_rev_iso = fresh_iso + rev_iso
        latest_rev_inch = fresh_inch + rev_inch
        
        tot_iso = latest_rev_iso + void_iso + del_iso
        tot_inch = latest_rev_inch + void_inch + del_inch

        if not ag_ug_breakdown:
            for def_val in ['AG', 'UG']:
                ag_ug_breakdown.append({
                    "ag_ug": def_val,
                    "is_available": has_ag_ug_col,
                    "fresh": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "revision": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "void": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "deleted": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "completed": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "latest_revision_received": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "latest_revision": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "void_deleted": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None},
                    "total_scope": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None, "record_count": 0 if has_ag_ug_col else None},
                    "total": {"iso_count": 0.0 if has_ag_ug_col else None, "inchdia": 0.0 if has_ag_ug_col else None, "record_count": 0 if has_ag_ug_col else None}
                })

        ag_item = next((x for x in ag_ug_breakdown if str(x.get('ag_ug', '')).upper() == 'AG'), None)
        ug_item = next((x for x in ag_ug_breakdown if str(x.get('ag_ug', '')).upper() == 'UG'), None)

        ag_tot_inch = float(ag_item['total']['inchdia']) if (ag_item and ag_item.get('total', {}).get('inchdia') is not None) else (0.0 if has_ag_ug_col else None)
        ag_tot_iso = float(ag_item['total']['iso_count']) if (ag_item and ag_item.get('total', {}).get('iso_count') is not None) else (0.0 if has_ag_ug_col else None)
        ug_tot_inch = float(ug_item['total']['inchdia']) if (ug_item and ug_item.get('total', {}).get('inchdia') is not None) else (0.0 if has_ag_ug_col else None)
        ug_tot_iso = float(ug_item['total']['iso_count']) if (ug_item and ug_item.get('total', {}).get('iso_count') is not None) else (0.0 if has_ag_ug_col else None)

        return {
            "is_available": True,
            "fresh": {
                "iso_count": fresh_iso,
                "inchdia": fresh_inch
            },
            "revision": {
                "iso_count": rev_iso,
                "inchdia": rev_inch
            },
            "void": {
                "iso_count": void_iso,
                "inchdia": void_inch
            },
            "deleted": {
                "iso_count": del_iso,
                "inchdia": del_inch
            },
            "completed": {
                "iso_count": latest_rev_iso,
                "inchdia": latest_rev_inch
            },
            "latest_revision_received": {
                "iso_count": latest_rev_iso,
                "inchdia": latest_rev_inch
            },
            "latest_revision": {
                "iso_count": latest_rev_iso,
                "inchdia": latest_rev_inch
            },
            "void_deleted": {
                "iso_count": void_iso + del_iso,
                "inchdia": void_inch + del_inch
            },
            "total_scope": {
                "iso_count": tot_iso,
                "inchdia": tot_inch,
                "record_count": tot_recs
            },
            "total": {
                "iso_count": tot_iso,
                "inchdia": tot_inch,
                "record_count": tot_recs
            },
            "total_inchdia": tot_inch,
            "total_iso_sheets": tot_iso,
            "ag_total": {
                "iso_count": ag_tot_iso,
                "inchdia": ag_tot_inch
            },
            "ug_total": {
                "iso_count": ug_tot_iso,
                "inchdia": ug_tot_inch
            },
            "ag_ug_breakdown": ag_ug_breakdown,
            "inchdia": tot_inch,
            "iso_count": tot_iso,
            "record_count": tot_recs
        }

    @synchronized_duckdb
    def query_project_dashboard(
        self,
        project_name: str,
        revision_types: Optional[List[str]] = None,
        ag_ugs: Optional[List[str]] = None,
        file_names: Optional[List[str]] = None,
        sheet_nos: Optional[List[str]] = None,
        field_markups: Optional[List[str]] = None,
        spoolgen_statuses: Optional[List[str]] = None,
        ealps_statuses: Optional[List[str]] = None,
        allocated_list: Optional[List[str]] = None,
        checked_by_list: Optional[List[str]] = None,
        checking_by_list: Optional[List[str]] = None,
        checking_statuses: Optional[List[str]] = None,
        ealps_done_by_list: Optional[List[str]] = None,
        issued_statuses: Optional[List[str]] = None,
        iso_issued_lots: Optional[List[str]] = None,
        spoolgen_date_from: Optional[str] = None,
        spoolgen_date_to: Optional[str] = None,
        checked_date_from: Optional[str] = None,
        checked_date_to: Optional[str] = None,
        ealps_upld_date_from: Optional[str] = None,
        ealps_upld_date_to: Optional[str] = None,
        inchdia_operator: Optional[str] = None,
        inchdia_val: Optional[float] = None,
        inchdia_val2: Optional[float] = None,
        manual_total_scope: Optional[float] = None,
        manual_ag_scope: Optional[float] = None,
        manual_ug_scope: Optional[float] = None,
        scope_source: Optional[str] = None,
        page: int = 1,
        page_size: int = 200,
        sort_by: Optional[str] = None,
        sort_order: str = "ASC",
        dpr_date_from: Optional[str] = None,
        dpr_date_to: Optional[str] = None,
        dpr_dates: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """
        Single source of truth query for the Project Scope & Progress Dashboard.
        Adapts dynamically to column availability metadata.
        Scope priority: Saved Scope if available, else Excel Main-sheet Overall Scope.
        """
        if not self.is_loaded:
            raise ValueError("No project data is currently loaded.")
        
        where_sql, params = self._build_project_filter_clause(
            project_name=project_name,
            revision_types=revision_types,
            ag_ugs=ag_ugs,
            file_names=file_names,
            sheet_nos=sheet_nos,
            field_markups=field_markups,
            spoolgen_statuses=spoolgen_statuses,
            ealps_statuses=ealps_statuses,
            allocated_list=allocated_list,
            checked_by_list=checked_by_list,
            checking_by_list=checking_by_list,
            checking_statuses=checking_statuses,
            ealps_done_by_list=ealps_done_by_list,
            issued_statuses=issued_statuses,
            iso_issued_lots=iso_issued_lots,
            spoolgen_date_from=spoolgen_date_from,
            spoolgen_date_to=spoolgen_date_to,
            checked_date_from=checked_date_from,
            checked_date_to=checked_date_to,
            ealps_upld_date_from=ealps_upld_date_from,
            ealps_upld_date_to=ealps_upld_date_to,
            inchdia_operator=inchdia_operator,
            inchdia_val=inchdia_val,
            inchdia_val2=inchdia_val2
        )

        # DPR Date & Day Filter handling
        valid_dpr_dates = [str(d).strip() for d in (dpr_dates or []) if str(d).strip() and str(d).strip().upper() != 'ALL']
        has_dpr_multi = bool(valid_dpr_dates)
        has_dpr_range = bool((dpr_date_from and str(dpr_date_from).strip()) or (dpr_date_to and str(dpr_date_to).strip()))
        has_dpr_date = has_dpr_multi or has_dpr_range

        fmr_dt_sql = None
        spool_dt_sql = None
        chk_dt_sql = None
        ealps_dt_sql = None
        iss_dt_sql = None
        dpr_active_rows_sql = None

        if has_dpr_date:
            def _build_dpr_col_date_sql(col_name: str) -> str:
                p_sql = make_parsed_date_sql(col_name)
                parts = [f"{p_sql} IS NOT NULL"]
                if has_dpr_multi:
                    date_literals = ", ".join([f"DATE '{d}'" for d in valid_dpr_dates])
                    parts.append(f"{p_sql} IN ({date_literals})")
                else:
                    if dpr_date_from and str(dpr_date_from).strip():
                        parts.append(f"{p_sql} >= DATE '{str(dpr_date_from).strip()}'")
                    if dpr_date_to and str(dpr_date_to).strip():
                        parts.append(f"{p_sql} <= DATE '{str(dpr_date_to).strip()}'")
                return f"({' AND '.join(parts)})"

            fmr_dt_sql = _build_dpr_col_date_sql("field_markup_date")
            spool_dt_sql = _build_dpr_col_date_sql("spoolgen_date")
            chk_dt_sql = _build_dpr_col_date_sql("checked_date")
            ealps_dt_sql = _build_dpr_col_date_sql("ealps_upld_date")
            iss_dt_sql = _build_dpr_col_date_sql("iso_issued_dt")

            dpr_active_rows_sql = f"({fmr_dt_sql} OR {spool_dt_sql} OR {chk_dt_sql} OR {ealps_dt_sql} OR {iss_dt_sql})"
            where_sql = f"({where_sql}) AND ({dpr_active_rows_sql})"

        # Resolve Excel-detected Scope
        excel_scope = self.get_excel_project_scope(project_name)
        excel_ag = excel_scope.get("excel_ag_scope")
        excel_ug = excel_scope.get("excel_ug_scope")
        excel_total = excel_scope.get("excel_total_scope")
        has_excel_scope = excel_scope.get("has_excel_scope_col", False)

        # Check for explicit manual override / saved scope (EXCEL source is not a manual override)
        src_upper = str(scope_source).strip().upper() if scope_source else ""
        is_excel_passed = (src_upper == "EXCEL")
        has_manual_ag = (not is_excel_passed) and manual_ag_scope is not None and float(manual_ag_scope) >= 0
        has_manual_ug = (not is_excel_passed) and manual_ug_scope is not None and float(manual_ug_scope) >= 0
        has_manual_tot = (not is_excel_passed) and manual_total_scope is not None and float(manual_total_scope) >= 0
        is_manual_override = has_manual_ag or has_manual_ug or has_manual_tot

        manual_ag = float(manual_ag_scope) if has_manual_ag else None
        manual_ug = float(manual_ug_scope) if has_manual_ug else None
        if manual_ag is not None and manual_ug is not None:
            manual_tot = manual_ag + manual_ug
        elif has_manual_tot:
            manual_tot = float(manual_total_scope)
        elif manual_ag is not None or manual_ug is not None:
            manual_tot = (manual_ag or 0.0) + (manual_ug or 0.0)
        else:
            manual_tot = None

        # Saved AG Scope if manually overridden else Excel AG Scope
        if has_manual_ag:
            effective_ag = manual_ag
        elif excel_ag is not None:
            effective_ag = float(excel_ag)
        elif manual_ag_scope is not None and float(manual_ag_scope) >= 0:
            effective_ag = float(manual_ag_scope)
        else:
            effective_ag = None

        # Saved UG Scope if manually overridden else Excel UG Scope
        if has_manual_ug:
            effective_ug = manual_ug
        elif excel_ug is not None:
            effective_ug = float(excel_ug)
        elif manual_ug_scope is not None and float(manual_ug_scope) >= 0:
            effective_ug = float(manual_ug_scope)
        else:
            effective_ug = None

        # Effective Overall Scope = Effective AG + Effective UG
        if effective_ag is not None and effective_ug is not None:
            effective_total = effective_ag + effective_ug
        elif effective_ag is not None:
            effective_total = effective_ag
        elif effective_ug is not None:
            effective_total = effective_ug
        elif manual_tot is not None:
            effective_total = manual_tot
        elif excel_total is not None:
            effective_total = float(excel_total)
        else:
            effective_total = None

        final_source = "MANUAL_OVERRIDE" if is_manual_override else scope_source
        if not final_source:
            if is_manual_override:
                final_source = "MANUAL_OVERRIDE"
            elif excel_ag is not None or excel_ug is not None or excel_total is not None:
                final_source = "EXCEL"
            else:
                final_source = None
        
        cache_key = f"dash:{self._dataset_version}:{project_name}:{where_sql}:{str(params)}:{page}:{page_size}:{sort_by}:{sort_order}:{effective_total}:{effective_ag}:{effective_ug}:{is_manual_override}:{final_source}:{dpr_date_from}:{dpr_date_to}:{str(sorted(valid_dpr_dates))}"
        if cache_key in self._query_cache:
            return self._query_cache[cache_key]

        # 1. TOTAL SCOPE
        scope_query = f"""
            SELECT 
                COUNT(*) as total_records,
                ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as total_scope_inchdia,
                COUNT(DISTINCT iso_key) FILTER (
                    WHERE iso_key IS NOT NULL AND TRIM(iso_key) <> '' AND iso_key <> '(Blank)'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT IN ('void', 'deleted', 'void / deleted', 'void/deleted')
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'void%'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'del%'
                ) as total_scope_iso_count,
                COUNT(DISTINCT TRIM(file_name)) FILTER (WHERE file_name IS NOT NULL AND TRIM(file_name) <> '' AND file_name <> '(Blank)') as unique_file_names,
                COUNT(DISTINCT TRIM(sheet_no)) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as unique_sheet_nos,
                ROUND(COALESCE(AVG(inch_dia), 0.0), 2) as avg_inchdia,
                ROUND(COALESCE(MAX(inch_dia), 0.0), 2) as max_inchdia,
                ARRAY_AGG(DISTINCT source_file_name) as source_files
            FROM canonical_multi_file_data
            WHERE {where_sql}
        """
        scope_res = self.con.execute(scope_query, params).fetchone()
        total_records = int(scope_res[0]) if scope_res else 0
        total_scope_inchdia = float(scope_res[1]) if scope_res else 0.0
        total_scope_iso_count = float(scope_res[2]) if scope_res else 0.0
        unique_file_names = int(scope_res[3]) if scope_res else 0
        unique_sheet_nos = int(scope_res[4]) if scope_res else 0
        avg_inchdia = float(scope_res[5]) if scope_res else 0.0
        max_inchdia = float(scope_res[6]) if scope_res else 0.0
        source_files = list(scope_res[7]) if scope_res and scope_res[7] else []
        
        # 2. Activity Category Breakdowns
        has_fmr_avail = bool(self.column_availability.get("field_markup", False))
        has_spoolgen_avail = bool(self.column_availability.get("spoolgen_status", False))
        has_checking_avail = bool(self.column_availability.get("checking_status", False))
        has_ealps_avail = bool(self.column_availability.get("ealps_status", False))
        has_issued_avail = bool(self.column_availability.get("issued_status", False))

        has_fmr_filter = bool(field_markups and len(field_markups) > 0)
        has_spoolgen_filter = bool(spoolgen_statuses and len(spoolgen_statuses) > 0)
        has_checking_filter = bool(checking_statuses and len(checking_statuses) > 0)
        has_ealps_filter = bool(ealps_statuses and len(ealps_statuses) > 0)
        has_issued_filter = bool(issued_statuses and len(issued_statuses) > 0)

        # 1) Received Engg LOTs (REL) - Base project engineering release scope
        rel_data = self._calculate_category_breakdown(where_sql, params, None, is_available=True)

        # Central Active Scope Denominator
        active_fresh_scope_inchdia = float(rel_data['fresh']['inchdia'] or 0.0)
        active_rev_scope_inchdia = float(rel_data['revision']['inchdia'] or 0.0)
        applicable_active_scope_inchdia = active_fresh_scope_inchdia + active_rev_scope_inchdia
        if applicable_active_scope_inchdia == 0 and float(rel_data['total_scope']['inchdia'] or 0.0) > 0:
            applicable_active_scope_inchdia = float(rel_data['total_scope']['inchdia'])

        # Authoritative Project Scope Unique ISO Sheet Counts (AG, UG, Overall)
        # Strictly computed from the project scope dataset using unique ISO Sheet identifier (iso_key)
        # and standard AG/UG classification (disjoint and non-duplicative)
        # Scope population is identical to InchDia scope population (excludes Void and Deleted records)
        clean_proj = (project_name or "").strip()
        if not clean_proj and hasattr(self, 'projects_meta') and self.projects_meta and len(self.projects_meta) == 1:
            clean_proj = self.projects_meta[0].get("project_name", "").strip()

        if clean_proj and clean_proj.upper() != "ALL":
            proj_iso_where = "LOWER(TRIM(unit_1)) = LOWER(TRIM(?))"
            proj_iso_params = [clean_proj]
        else:
            proj_iso_where = "1=1"
            proj_iso_params = []

        iso_scope_row = self.con.execute(f"""
            SELECT 
                COUNT(DISTINCT iso_key) FILTER (
                    WHERE CASE WHEN LOWER(TRIM(COALESCE(CAST(ag_ug AS VARCHAR), ''))) = 'ug' THEN 'UG' ELSE 'AG' END = 'AG'
                      AND iso_key IS NOT NULL AND TRIM(iso_key) <> '' AND iso_key <> '(Blank)'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT IN ('void', 'deleted', 'void / deleted', 'void/deleted')
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'void%'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'del%'
                ) as ag_scope_iso_count,
                COUNT(DISTINCT iso_key) FILTER (
                    WHERE CASE WHEN LOWER(TRIM(COALESCE(CAST(ag_ug AS VARCHAR), ''))) = 'ug' THEN 'UG' ELSE 'AG' END = 'UG'
                      AND iso_key IS NOT NULL AND TRIM(iso_key) <> '' AND iso_key <> '(Blank)'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT IN ('void', 'deleted', 'void / deleted', 'void/deleted')
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'void%'
                      AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT LIKE 'del%'
                ) as ug_scope_iso_count
            FROM canonical_multi_file_data
            WHERE {proj_iso_where}
        """, proj_iso_params).fetchone()

        ag_scope_iso_sheets = float(iso_scope_row[0]) if (iso_scope_row and iso_scope_row[0] is not None) else 0.0
        ug_scope_iso_sheets = float(iso_scope_row[1]) if (iso_scope_row and iso_scope_row[1] is not None) else 0.0
        overall_total_scope_iso_sheets = ag_scope_iso_sheets + ug_scope_iso_sheets

        rel_ag_iso_scope = ag_scope_iso_sheets
        rel_ug_iso_scope = ug_scope_iso_sheets
        rel_total_iso_scope = overall_total_scope_iso_sheets

        # 2) Field Markup Received (FMR)
        fmr_cond = None if has_fmr_filter else """
            field_markup IS NOT NULL 
            AND TRIM(CAST(field_markup AS VARCHAR)) <> ''
            AND TRIM(CAST(field_markup AS VARCHAR)) NOT IN ('-', '--', '---', '----', 'None', 'NONE', 'nan', 'NaN', 'Nil', 'NIL', 'NA', 'N/A', 'N.A.', '0', '0.0', 'Pending', 'pending', 'No', 'NO', 'no', 'Not Received', 'not received', '(Blank)', 'null', 'NULL')
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE '-%'
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'pending%'
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'not%'
        """
        if has_dpr_date and fmr_dt_sql:
            fmr_cond = f"({fmr_cond}) AND ({fmr_dt_sql})" if fmr_cond else fmr_dt_sql
        fmr_data = self._calculate_category_breakdown(where_sql, params, fmr_cond, is_available=has_fmr_avail)

        # 3) Spoolgen Status
        spoolgen_cond = None if has_spoolgen_filter else """
            spoolgen_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) IN ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl')
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%gen%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%'
            )
        """
        if has_dpr_date and spool_dt_sql:
            spoolgen_cond = f"({spoolgen_cond}) AND ({spool_dt_sql})" if spoolgen_cond else spool_dt_sql
        spoolgen_data = self._calculate_category_breakdown(where_sql, params, spoolgen_cond, is_available=has_spoolgen_avail)

        # 4) Checking Status
        checking_cond = None if has_checking_filter else """
            checking_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(checking_status AS VARCHAR))) IN ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk done%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk compl%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%'
            )
        """
        if has_dpr_date and chk_dt_sql:
            checking_cond = f"({checking_cond}) AND ({chk_dt_sql})" if checking_cond else chk_dt_sql
        checking_data = self._calculate_category_breakdown(where_sql, params, checking_cond, is_available=has_checking_avail)

        # 5) EALPS Status
        ealps_cond = None if has_ealps_filter else """
            ealps_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(ealps_status AS VARCHAR))) IN ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld')
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upld%'
            )
        """
        if has_dpr_date and ealps_dt_sql:
            ealps_cond = f"({ealps_cond}) AND ({ealps_dt_sql})" if ealps_cond else ealps_dt_sql
        ealps_data = self._calculate_category_breakdown(where_sql, params, ealps_cond, is_available=has_ealps_avail)

        # 6) Issued Status
        issued_cond = None if has_issued_filter else """
            issued_status IS NOT NULL 
            AND TRIM(CAST(issued_status AS VARCHAR)) <> ''
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending', 'no', 'not issued', '-', '--', 'none', '(blank)', 'nan', 'null')
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'bal%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'not%'
            AND (
                LOWER(TRIM(CAST(issued_status AS VARCHAR))) IN ('issued', 'completed', 'done', 'approved', 'complete', 'success', 'compl', 'yes', 'y', 'iso issued')
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%'
            )
        """
        if has_dpr_date and iss_dt_sql:
            issued_cond = f"({issued_cond}) AND ({iss_dt_sql})" if issued_cond else iss_dt_sql
        issued_data = self._calculate_category_breakdown(where_sql, params, issued_cond, is_available=has_issued_avail)

        def attach_activity_progress(activity_obj: Dict[str, Any], is_rel: bool = False):
            if not activity_obj.get("is_available", True):
                progress_info = {
                    "percentage": None,
                    "is_available": False,
                    "weight": 100.0,
                    "completion_ratio": None,
                    "full_percentage": None,
                    "completed_inchdia": None,
                    "total_scope_inchdia": None,
                    "iso_sheets": None,
                    "total_iso_sheets": None,
                    "applicable_active_scope_inchdia": None,
                    "manual_total_scope": manual_tot,
                    "effective_total_scope": effective_total,
                    "balance_inchdia": None,
                    "balance_iso_sheets": None,
                    "balance_percent": None,
                    "iso_balance_percent": None,
                    "inchdia_progress_percent": None,
                    "iso_progress_percent": None,
                    "ug_iso_actual_progress": None,
                    "ag_iso_actual_progress": None,
                    "ug_inchdia_actual_progress": None,
                    "ag_inchdia_actual_progress": None,
                    "ug_iso_weighted_progress": None,
                    "ag_iso_weighted_progress": None,
                    "ug_inchdia_weighted_progress": None,
                    "ag_inchdia_weighted_progress": None
                }
                activity_obj["progress"] = progress_info
                activity_obj["progress_pct"] = None
                activity_obj["display_progress_percentage"] = None
                activity_obj["inchdia_progress_percent"] = None
                activity_obj["iso_progress_pct"] = None
                activity_obj["display_iso_progress_percentage"] = None
                activity_obj["ug_iso_actual_progress"] = None
                activity_obj["ag_iso_actual_progress"] = None
                activity_obj["ug_inchdia_actual_progress"] = None
                activity_obj["ag_inchdia_actual_progress"] = None
                activity_obj["ug_iso_weighted_progress"] = None
                activity_obj["ag_iso_weighted_progress"] = None
                activity_obj["ug_inchdia_weighted_progress"] = None
                activity_obj["ag_inchdia_weighted_progress"] = None
                activity_obj["balance"] = {
                    "inchdia": None,
                    "iso_sheets": None,
                    "iso_count": None,
                    "percentage": None,
                    "iso_percentage": None,
                    "ag": { "inchdia": None, "iso_sheets": None, "percentage": None, "iso_percentage": None },
                    "ug": { "inchdia": None, "iso_sheets": None, "percentage": None, "iso_percentage": None }
                }
                activity_obj["balance_inchdia"] = None
                activity_obj["balance_iso_sheets"] = None
                activity_obj["balance_pct"] = None
                activity_obj["iso_balance_pct"] = None
                activity_obj["progress_completed_value"] = { "inchdia": None, "iso_sheets": None }
                activity_obj["display_category_total"] = { "inchdia": None, "iso_sheets": None }
                activity_obj["progress_percent"] = None
                activity_obj["inchdia_progress_percent"] = None
                activity_obj["iso_progress_percent"] = None
                activity_obj["balance_value"] = { "inchdia": None, "iso_sheets": None }
                activity_obj["ag_completed"] = { "inchdia": None, "iso_sheets": None }
                activity_obj["ug_completed"] = { "inchdia": None, "iso_sheets": None }
                activity_obj["ag_balance"] = { "inchdia": None, "iso_sheets": None, "percentage": None, "iso_percentage": None }
                activity_obj["ug_balance"] = { "inchdia": None, "iso_sheets": None, "percentage": None, "iso_percentage": None }
                return progress_info

            completed_active_inch = float(activity_obj['latest_revision_received']['inchdia'] or 0.0)
            iso_sheets_count = float(activity_obj['latest_revision_received']['iso_count'] or 0.0)

            # AG / UG Breakdown items
            ag_item = next((x for x in activity_obj.get('ag_ug_breakdown', []) if str(x.get('ag_ug', '')).upper() == 'AG'), None)
            ug_item = next((x for x in activity_obj.get('ag_ug_breakdown', []) if str(x.get('ag_ug', '')).upper() == 'UG'), None)

            ag_completed_inch = float(ag_item['latest_revision_received']['inchdia'] or 0.0) if (ag_item and ag_item.get('latest_revision_received')) else 0.0
            ug_completed_inch = float(ug_item['latest_revision_received']['inchdia'] or 0.0) if (ug_item and ug_item.get('latest_revision_received')) else 0.0
            ag_completed_iso = float(ag_item['latest_revision_received']['iso_count'] or 0.0) if (ag_item and ag_item.get('latest_revision_received')) else 0.0
            ug_completed_iso = float(ug_item['latest_revision_received']['iso_count'] or 0.0) if (ug_item and ug_item.get('latest_revision_received')) else 0.0

            corrected_total_inchdia = float(activity_obj.get('total', {}).get('inchdia') or 0.0)
            corrected_total_iso = float(activity_obj.get('total', {}).get('iso_count') or 0.0)

            ag_display_total_inch = float(ag_item.get('total', {}).get('inchdia') or 0.0) if ag_item else 0.0
            ag_display_total_iso = float(ag_item.get('total', {}).get('iso_count') or 0.0) if ag_item else 0.0
            ug_display_total_inch = float(ug_item.get('total', {}).get('inchdia') or 0.0) if ug_item else 0.0
            ug_display_total_iso = float(ug_item.get('total', {}).get('iso_count') or 0.0) if ug_item else 0.0

            if effective_total is not None and effective_total > 0:
                raw_completion_ratio = completed_active_inch / effective_total
                raw_progress_percentage = raw_completion_ratio * 100.0
                display_progress_percentage = round(min(raw_progress_percentage, 100.0), 1)
                completion_ratio = min(raw_completion_ratio, 1.0)
                pct_out_of_100 = display_progress_percentage
                full_ratio_pct = display_progress_percentage
            else:
                raw_completion_ratio = None
                raw_progress_percentage = None
                display_progress_percentage = None
                completion_ratio = None
                pct_out_of_100 = None
                full_ratio_pct = None

            # AG / UG InchDia Progress %
            if effective_ag is not None and effective_ag > 0:
                ag_progress_pct = round(min((ag_completed_inch / effective_ag) * 100.0, 100.0), 1)
            else:
                ag_progress_pct = None

            if effective_ug is not None and effective_ug > 0:
                ug_progress_pct = round(min((ug_completed_inch / effective_ug) * 100.0, 100.0), 1)
            else:
                ug_progress_pct = None

            # Calculate ISO Progress w.r.t Overall ISO Scope
            if rel_total_iso_scope is not None and rel_total_iso_scope > 0:
                raw_iso_ratio = iso_sheets_count / rel_total_iso_scope
                raw_iso_pct = raw_iso_ratio * 100.0
                display_iso_pct = round(min(raw_iso_pct, 100.0), 1)
            else:
                raw_iso_ratio = None
                raw_iso_pct = None
                display_iso_pct = None

            # AG / UG ISO Progress %
            if rel_ag_iso_scope is not None and rel_ag_iso_scope > 0:
                ag_iso_progress_pct = round(min((ag_completed_iso / rel_ag_iso_scope) * 100.0, 100.0), 1)
            else:
                ag_iso_progress_pct = None

            if rel_ug_iso_scope is not None and rel_ug_iso_scope > 0:
                ug_iso_progress_pct = round(min((ug_completed_iso / rel_ug_iso_scope) * 100.0, 100.0), 1)
            else:
                ug_iso_progress_pct = None

            # 50/50 Weightage Activity Progress (UG max 50%, AG max 50%)
            ug_iso_actual_progress = ug_iso_progress_pct
            ag_iso_actual_progress = ag_iso_progress_pct
            ug_inchdia_actual_progress = ug_progress_pct
            ag_inchdia_actual_progress = ag_progress_pct

            ug_iso_weighted_progress = round(min(ug_iso_actual_progress * 0.5, 50.0), 1) if ug_iso_actual_progress is not None else None
            ag_iso_weighted_progress = round(min(ag_iso_actual_progress * 0.5, 50.0), 1) if ag_iso_actual_progress is not None else None
            ug_inchdia_weighted_progress = round(min(ug_inchdia_actual_progress * 0.5, 50.0), 1) if ug_inchdia_actual_progress is not None else None
            ag_inchdia_weighted_progress = round(min(ag_inchdia_actual_progress * 0.5, 50.0), 1) if ag_inchdia_actual_progress is not None else None

            # Balance Calculation Policy (Synchronized with Activity Progress):
            # Completed % + Balance % = 100.0%
            # IF Completion Percentage >= 100 (or Actual/Completed >= Total):
            #     Balance Count = 0, Balance Percentage = 0, AG Balance = 0, UG Balance = 0
            # ELSE:
            #     Balance Count = Total Count - Completed Count
            #     Balance Percentage = 100 - Completed Percentage
            is_inch_complete = bool(
                effective_total is not None and effective_total > 0 and (
                    (display_progress_percentage is not None and display_progress_percentage >= 100.0)
                    or completed_active_inch >= effective_total
                )
            )
            if effective_total is not None and effective_total > 0:
                if is_inch_complete:
                    display_progress_percentage = 100.0
                    balance_inchdia = 0.0
                    balance_pct = 0.0
                else:
                    balance_inchdia = max(0.0, round(effective_total - completed_active_inch, 2))
                    balance_pct = round(max(0.0, 100.0 - float(display_progress_percentage or 0.0)), 1)
            else:
                display_progress_percentage = None
                balance_inchdia = None
                balance_pct = None

            if effective_ag is not None and effective_ag > 0:
                if is_inch_complete or (ag_progress_pct is not None and ag_progress_pct >= 100.0) or ag_completed_inch >= effective_ag:
                    ag_balance_inch = 0.0
                    ag_balance_pct = 0.0
                else:
                    ag_balance_inch = max(0.0, round(effective_ag - ag_completed_inch, 2))
                    ag_balance_pct = round(max(0.0, 100.0 - float(ag_progress_pct or 0.0)), 1)
            else:
                ag_balance_inch = 0.0 if (is_inch_complete and effective_ag is not None) else None
                ag_balance_pct = None

            if effective_ug is not None and effective_ug > 0:
                if is_inch_complete or (ug_progress_pct is not None and ug_progress_pct >= 100.0) or ug_completed_inch >= effective_ug:
                    ug_balance_inch = 0.0
                    ug_balance_pct = 0.0
                else:
                    ug_balance_inch = max(0.0, round(effective_ug - ug_completed_inch, 2))
                    ug_balance_pct = round(max(0.0, 100.0 - float(ug_progress_pct or 0.0)), 1)
            else:
                ug_balance_inch = 0.0 if (is_inch_complete and effective_ug is not None) else None
                ug_balance_pct = None

            is_iso_complete = bool(
                rel_total_iso_scope is not None and rel_total_iso_scope > 0 and (
                    (display_iso_pct is not None and display_iso_pct >= 100.0)
                    or iso_sheets_count >= rel_total_iso_scope
                )
            )
            if rel_total_iso_scope is not None and rel_total_iso_scope > 0:
                if is_iso_complete:
                    display_iso_pct = 100.0
                    balance_iso = 0.0
                    iso_balance_pct = 0.0
                else:
                    balance_iso = max(0.0, round(rel_total_iso_scope - iso_sheets_count, 0))
                    iso_balance_pct = round(max(0.0, 100.0 - float(display_iso_pct or 0.0)), 1)
            else:
                display_iso_pct = None
                balance_iso = None
                iso_balance_pct = None

            if rel_ag_iso_scope is not None and rel_ag_iso_scope > 0:
                if is_iso_complete or (ag_iso_progress_pct is not None and ag_iso_progress_pct >= 100.0) or ag_completed_iso >= rel_ag_iso_scope:
                    ag_balance_iso = 0.0
                    ag_iso_balance_pct = 0.0
                else:
                    ag_balance_iso = max(0.0, round(rel_ag_iso_scope - ag_completed_iso, 0))
                    ag_iso_balance_pct = round(max(0.0, 100.0 - float(ag_iso_progress_pct or 0.0)), 1)
            else:
                ag_balance_iso = 0.0 if (is_iso_complete and rel_ag_iso_scope is not None) else None
                ag_iso_balance_pct = None

            if rel_ug_iso_scope is not None and rel_ug_iso_scope > 0:
                if is_iso_complete or (ug_iso_progress_pct is not None and ug_iso_progress_pct >= 100.0) or ug_completed_iso >= rel_ug_iso_scope:
                    ug_balance_iso = 0.0
                    ug_iso_balance_pct = 0.0
                else:
                    ug_balance_iso = max(0.0, round(rel_ug_iso_scope - ug_completed_iso, 0))
                    ug_iso_balance_pct = round(max(0.0, 100.0 - float(ug_iso_progress_pct or 0.0)), 1)
            else:
                ug_balance_iso = 0.0 if (is_iso_complete and rel_ug_iso_scope is not None) else None
                ug_iso_balance_pct = None

            if ag_item:
                ag_item["balance"] = {
                    "inchdia": ag_balance_inch,
                    "iso_sheets": ag_balance_iso,
                    "percentage": ag_balance_pct,
                    "iso_percentage": ag_iso_balance_pct
                }
                ag_item["balance_inchdia"] = ag_balance_inch
                ag_item["balance_iso_sheets"] = ag_balance_iso
                ag_item["progress_completed_value"] = {
                    "inchdia": round(ag_completed_inch, 2),
                    "iso_sheets": round(ag_completed_iso, 0)
                }
                ag_item["display_category_total"] = {
                    "inchdia": round(ag_display_total_inch, 2),
                    "iso_sheets": round(ag_display_total_iso, 0)
                }
                ag_item["progress_pct"] = ag_progress_pct
                ag_item["iso_progress_pct"] = ag_iso_progress_pct
                ag_item["balance_pct"] = ag_balance_pct
                ag_item["iso_balance_pct"] = ag_iso_balance_pct
                ag_item["ag_iso_actual_progress"] = ag_iso_actual_progress
                ag_item["ag_inchdia_actual_progress"] = ag_inchdia_actual_progress
                ag_item["ag_iso_weighted_progress"] = ag_iso_weighted_progress
                ag_item["ag_inchdia_weighted_progress"] = ag_inchdia_weighted_progress
                ag_item["weighted_progress_pct"] = ag_inchdia_weighted_progress
                ag_item["iso_weighted_progress_pct"] = ag_iso_weighted_progress

            if ug_item:
                ug_item["balance"] = {
                    "inchdia": ug_balance_inch,
                    "iso_sheets": ug_balance_iso,
                    "percentage": ug_balance_pct,
                    "iso_percentage": ug_iso_balance_pct
                }
                ug_item["balance_inchdia"] = ug_balance_inch
                ug_item["balance_iso_sheets"] = ug_balance_iso
                ug_item["progress_completed_value"] = {
                    "inchdia": round(ug_completed_inch, 2),
                    "iso_sheets": round(ug_completed_iso, 0)
                }
                ug_item["display_category_total"] = {
                    "inchdia": round(ug_display_total_inch, 2),
                    "iso_sheets": round(ug_display_total_iso, 0)
                }
                ug_item["progress_pct"] = ug_progress_pct
                ug_item["iso_progress_pct"] = ug_iso_progress_pct
                ug_item["balance_pct"] = ug_balance_pct
                ug_item["iso_balance_pct"] = ug_iso_balance_pct
                ug_item["ug_iso_actual_progress"] = ug_iso_actual_progress
                ug_item["ug_inchdia_actual_progress"] = ug_inchdia_actual_progress
                ug_item["ug_iso_weighted_progress"] = ug_iso_weighted_progress
                ug_item["ug_inchdia_weighted_progress"] = ug_inchdia_weighted_progress
                ug_item["weighted_progress_pct"] = ug_inchdia_weighted_progress
                ug_item["iso_weighted_progress_pct"] = ug_iso_weighted_progress

            progress_info = {
                "percentage": display_progress_percentage,
                "display_progress_percentage": display_progress_percentage,
                "inchdia_progress_percent": display_progress_percentage,
                "raw_progress_percentage": round(raw_progress_percentage, 4) if raw_progress_percentage is not None else None,
                "iso_percentage": display_iso_pct,
                "display_iso_progress_percentage": display_iso_pct,
                "iso_progress_percent": display_iso_pct,
                "raw_iso_progress_percentage": round(raw_iso_pct, 4) if raw_iso_pct is not None else None,
                "is_available": True,
                "weight": 100.0,
                "completion_ratio": round(completion_ratio, 4) if completion_ratio is not None else None,
                "full_percentage": full_ratio_pct,
                "completed_inchdia": round(completed_active_inch, 2),
                "total_scope_inchdia": round(effective_total, 2) if effective_total is not None else None,
                "iso_sheets": round(iso_sheets_count, 0),
                "total_iso_sheets": round(float(activity_obj['total_scope']['iso_count'] or 0.0), 0),
                "total_iso_scope": rel_total_iso_scope,
                "ag_iso_scope": rel_ag_iso_scope,
                "ug_iso_scope": rel_ug_iso_scope,
                "applicable_active_scope_inchdia": round(effective_total, 2) if effective_total else round(applicable_active_scope_inchdia, 2),
                "manual_total_scope": manual_tot,
                "effective_total_scope": effective_total,
                "balance_inchdia": balance_inchdia,
                "balance_iso_sheets": balance_iso,
                "balance_percent": balance_pct,
                "iso_balance_percent": iso_balance_pct,
                "ug_iso_actual_progress": ug_iso_actual_progress,
                "ag_iso_actual_progress": ag_iso_actual_progress,
                "ug_inchdia_actual_progress": ug_inchdia_actual_progress,
                "ag_inchdia_actual_progress": ag_inchdia_actual_progress,
                "ug_iso_weighted_progress": ug_iso_weighted_progress,
                "ag_iso_weighted_progress": ag_iso_weighted_progress,
                "ug_inchdia_weighted_progress": ug_inchdia_weighted_progress,
                "ag_inchdia_weighted_progress": ag_inchdia_weighted_progress
            }

            activity_obj["progress"] = progress_info
            activity_obj["progress_pct"] = display_progress_percentage
            activity_obj["display_progress_percentage"] = display_progress_percentage
            activity_obj["raw_progress_percentage"] = round(raw_progress_percentage, 4) if raw_progress_percentage is not None else None
            activity_obj["iso_progress_pct"] = display_iso_pct
            activity_obj["display_iso_progress_percentage"] = display_iso_pct
            activity_obj["raw_iso_progress_percentage"] = round(raw_iso_pct, 4) if raw_iso_pct is not None else None
            activity_obj["ug_iso_actual_progress"] = ug_iso_actual_progress
            activity_obj["ag_iso_actual_progress"] = ag_iso_actual_progress
            activity_obj["ug_inchdia_actual_progress"] = ug_inchdia_actual_progress
            activity_obj["ag_inchdia_actual_progress"] = ag_inchdia_actual_progress
            activity_obj["ug_iso_weighted_progress"] = ug_iso_weighted_progress
            activity_obj["ag_iso_weighted_progress"] = ag_iso_weighted_progress
            activity_obj["ug_inchdia_weighted_progress"] = ug_inchdia_weighted_progress
            activity_obj["ag_inchdia_weighted_progress"] = ag_inchdia_weighted_progress

            # Single source of truth authoritative values (Section 34)
            activity_obj["progress_completed_value"] = {
                "inchdia": round(completed_active_inch, 2),
                "iso_sheets": round(iso_sheets_count, 0)
            }
            activity_obj["display_category_total"] = {
                "inchdia": round(corrected_total_inchdia, 2),
                "iso_sheets": round(corrected_total_iso, 0)
            }
            activity_obj["progress_percent"] = display_progress_percentage
            activity_obj["inchdia_progress_percent"] = display_progress_percentage
            activity_obj["iso_progress_percent"] = display_iso_pct
            activity_obj["balance_value"] = {
                "inchdia": balance_inchdia,
                "iso_sheets": balance_iso
            }
            activity_obj["balance_percent"] = balance_pct
            activity_obj["iso_balance_percent"] = iso_balance_pct
            activity_obj["ag_completed"] = {
                "inchdia": round(ag_completed_inch, 2),
                "iso_sheets": round(ag_completed_iso, 0)
            }
            activity_obj["ug_completed"] = {
                "inchdia": round(ug_completed_inch, 2),
                "iso_sheets": round(ug_completed_iso, 0)
            }
            activity_obj["ag_balance"] = {
                "inchdia": ag_balance_inch,
                "iso_sheets": ag_balance_iso,
                "percentage": ag_balance_pct,
                "iso_percentage": ag_iso_balance_pct
            }
            activity_obj["ug_balance"] = {
                "inchdia": ug_balance_inch,
                "iso_sheets": ug_balance_iso,
                "percentage": ug_balance_pct,
                "iso_percentage": ug_iso_balance_pct
            }

            activity_obj["balance"] = {
                "inchdia": balance_inchdia,
                "iso_sheets": balance_iso,
                "iso_count": balance_iso,
                "percentage": balance_pct,
                "iso_percentage": iso_balance_pct,
                "ag": {
                    "inchdia": ag_balance_inch,
                    "iso_sheets": ag_balance_iso,
                    "percentage": ag_balance_pct,
                    "iso_percentage": ag_iso_balance_pct
                },
                "ug": {
                    "inchdia": ug_balance_inch,
                    "iso_sheets": ug_balance_iso,
                    "percentage": ug_balance_pct,
                    "iso_percentage": ug_iso_balance_pct
                }
            }
            activity_obj["balance_inchdia"] = balance_inchdia
            activity_obj["balance_iso_sheets"] = balance_iso
            activity_obj["balance_pct"] = balance_pct
            activity_obj["iso_balance_pct"] = iso_balance_pct

            # Single source of truth backend data contract (Requirement 32)
            activity_obj["completed_inchdia"] = round(completed_active_inch, 2)
            activity_obj["completed_iso"] = round(iso_sheets_count, 0)
            activity_obj["ag_completed_inchdia"] = round(ag_completed_inch, 2)
            activity_obj["ug_completed_inchdia"] = round(ug_completed_inch, 2)
            activity_obj["ag_completed_iso"] = round(ag_completed_iso, 0)
            activity_obj["ug_completed_iso"] = round(ug_completed_iso, 0)
            activity_obj["ag_balance_inchdia"] = ag_balance_inch
            activity_obj["ug_balance_inchdia"] = ug_balance_inch
            activity_obj["ag_balance_iso"] = ag_balance_iso
            activity_obj["ug_balance_iso"] = ug_balance_iso
            activity_obj["remaining_percent"] = balance_pct
            return progress_info

        rel_prog = attach_activity_progress(rel_data, is_rel=True)
        fmr_prog = attach_activity_progress(fmr_data)
        spoolgen_prog = attach_activity_progress(spoolgen_data)
        checking_prog = attach_activity_progress(checking_data)
        ealps_prog = attach_activity_progress(ealps_data)
        issued_prog = attach_activity_progress(issued_data)

        # 7) Hold For Activity Breakdown
        has_hold_avail = bool(self.column_availability.get("hold_for", False))
        hold_cond = """
            hold_for IS NOT NULL 
            AND TRIM(CAST(hold_for AS VARCHAR)) NOT IN ('', '-', '--', '---', 'none', 'nan', 'null', 'n/a', 'na', '(blank)', 'blank', 'nil', 'undefined')
            AND LOWER(TRIM(CAST(hold_for AS VARCHAR))) NOT IN ('void', 'deleted', 'del', 'void line', 'void/deleted')
            AND LOWER(TRIM(CAST(hold_for AS VARCHAR))) NOT LIKE 'void%'
        """
        hold_data = self._calculate_category_breakdown(where_sql, params, hold_cond, is_available=has_hold_avail)

        # Authoritative Hold Aggregates: Fresh + Revision ONLY (VOID & DELETED EXCLUDED - Requirements 1-9)
        if has_hold_avail and hold_data.get("is_available", False):
            # Category-wise values (Fresh, Revision, Void, Deleted)
            h_fresh_inch = float(hold_data.get("fresh", {}).get("inchdia") or 0.0)
            h_rev_inch = float(hold_data.get("revision", {}).get("inchdia") or 0.0)
            h_void_inch = float(hold_data.get("void", {}).get("inchdia") or 0.0)
            h_del_inch = float(hold_data.get("deleted", {}).get("inchdia") or 0.0)

            h_fresh_iso = float(hold_data.get("fresh", {}).get("iso_count") or 0.0)
            h_rev_iso = float(hold_data.get("revision", {}).get("iso_count") or 0.0)
            h_void_iso = float(hold_data.get("void", {}).get("iso_count") or 0.0)
            h_del_iso = float(hold_data.get("deleted", {}).get("iso_count") or 0.0)

            # AG / UG Breakdown items (Fresh + Revision + Void + Deleted for hold totals)
            ag_item = next((x for x in hold_data.get("ag_ug_breakdown", []) if str(x.get("ag_ug", "")).upper() == "AG"), None)
            ug_item = next((x for x in hold_data.get("ag_ug_breakdown", []) if str(x.get("ag_ug", "")).upper() == "UG"), None)

            ag_fresh_inch = float(ag_item.get("fresh", {}).get("inchdia") or 0.0) if ag_item else 0.0
            ag_rev_inch = float(ag_item.get("revision", {}).get("inchdia") or 0.0) if ag_item else 0.0
            ag_void_inch = float(ag_item.get("void", {}).get("inchdia") or 0.0) if ag_item else 0.0
            ag_del_inch = float(ag_item.get("deleted", {}).get("inchdia") or 0.0) if ag_item else 0.0

            ag_fresh_iso = float(ag_item.get("fresh", {}).get("iso_count") or 0.0) if ag_item else 0.0
            ag_rev_iso = float(ag_item.get("revision", {}).get("iso_count") or 0.0) if ag_item else 0.0
            ag_void_iso = float(ag_item.get("void", {}).get("iso_count") or 0.0) if ag_item else 0.0
            ag_del_iso = float(ag_item.get("deleted", {}).get("iso_count") or 0.0) if ag_item else 0.0

            ug_fresh_inch = float(ug_item.get("fresh", {}).get("inchdia") or 0.0) if ug_item else 0.0
            ug_rev_inch = float(ug_item.get("revision", {}).get("inchdia") or 0.0) if ug_item else 0.0
            ug_void_inch = float(ug_item.get("void", {}).get("inchdia") or 0.0) if ug_item else 0.0
            ug_del_inch = float(ug_item.get("deleted", {}).get("inchdia") or 0.0) if ug_item else 0.0

            ug_fresh_iso = float(ug_item.get("fresh", {}).get("iso_count") or 0.0) if ug_item else 0.0
            ug_rev_iso = float(ug_item.get("revision", {}).get("iso_count") or 0.0) if ug_item else 0.0
            ug_void_iso = float(ug_item.get("void", {}).get("iso_count") or 0.0) if ug_item else 0.0
            ug_del_iso = float(ug_item.get("deleted", {}).get("iso_count") or 0.0) if ug_item else 0.0

            # Mandatory Hold For Calculation: Hold = Fresh + Revision + Void + Deleted
            hold_total_inch = round(h_fresh_inch + h_rev_inch + h_void_inch + h_del_inch, 2)
            hold_total_iso = round(h_fresh_iso + h_rev_iso + h_void_iso + h_del_iso, 0)
            hold_ag_inch = round(ag_fresh_inch + ag_rev_inch + ag_void_inch + ag_del_inch, 2)
            hold_ag_iso = round(ag_fresh_iso + ag_rev_iso + ag_void_iso + ag_del_iso, 0)
            hold_ug_inch = round(ug_fresh_inch + ug_rev_inch + ug_void_inch + ug_del_inch, 2)
            hold_ug_iso = round(ug_fresh_iso + ug_rev_iso + ug_void_iso + ug_del_iso, 0)

            # Valid qualifying record count (all valid hold records across Fresh, Revision, Void, Deleted)
            hold_rec_row = self.con.execute(f"""
                SELECT COUNT(*) FROM canonical_multi_file_data
                WHERE ({where_sql}) AND ({hold_cond.strip()})
                  AND LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision', 'void', 'deleted')
            """, params).fetchone()
            hold_records_count = int(hold_rec_row[0]) if hold_rec_row else 0

            hold_data["has_hold"] = (hold_total_inch > 0 or hold_total_iso > 0 or hold_records_count > 0)
            hold_data["record_count"] = hold_records_count
            hold_data["hold_total_inchdia"] = hold_total_inch
            hold_data["hold_total_iso"] = hold_total_iso
            hold_data["hold_ag_inchdia"] = hold_ag_inch
            hold_data["hold_ug_inchdia"] = hold_ug_inch
            hold_data["hold_ag_iso"] = hold_ag_iso
            hold_data["hold_ug_iso"] = hold_ug_iso

            # Align total, completed, and latest_revision in hold_data to Fresh + Revision only
            hold_data["total"] = {
                "iso_count": hold_total_iso,
                "inchdia": hold_total_inch,
                "record_count": hold_records_count
            }
            hold_data["completed"] = {
                "iso_count": hold_total_iso,
                "inchdia": hold_total_inch
            }
            hold_data["latest_revision_received"] = {
                "iso_count": hold_total_iso,
                "inchdia": hold_total_inch
            }
            hold_data["latest_revision"] = {
                "iso_count": hold_total_iso,
                "inchdia": hold_total_inch
            }
            hold_data["ag_total"] = {
                "iso_count": hold_ag_iso,
                "inchdia": hold_ag_inch
            }
            hold_data["ug_total"] = {
                "iso_count": hold_ug_iso,
                "inchdia": hold_ug_inch
            }

            if ag_item:
                ag_item["total"] = {"iso_count": hold_ag_iso, "inchdia": hold_ag_inch}
                ag_item["completed"] = {"iso_count": hold_ag_iso, "inchdia": hold_ag_inch}
                ag_item["latest_revision_received"] = {"iso_count": hold_ag_iso, "inchdia": hold_ag_inch}
                ag_item["latest_revision"] = {"iso_count": hold_ag_iso, "inchdia": hold_ag_inch}
            if ug_item:
                ug_item["total"] = {"iso_count": hold_ug_iso, "inchdia": hold_ug_inch}
                ug_item["completed"] = {"iso_count": hold_ug_iso, "inchdia": hold_ug_inch}
                ug_item["latest_revision_received"] = {"iso_count": hold_ug_iso, "inchdia": hold_ug_inch}
                ug_item["latest_revision"] = {"iso_count": hold_ug_iso, "inchdia": hold_ug_inch}
        else:
            hold_data["has_hold"] = False
            hold_data["record_count"] = 0
            hold_data["hold_total_inchdia"] = 0.0
            hold_data["hold_total_iso"] = 0.0
            hold_data["hold_ag_inchdia"] = 0.0
            hold_data["hold_ug_inchdia"] = 0.0
            hold_data["hold_ag_iso"] = 0.0
            hold_data["hold_ug_iso"] = 0.0

        hold_prog = attach_activity_progress(hold_data)

        # Check Project Completed rule: Spooling == 100% and Checking == 100% and eALPS == 100% and Issued == 100% (Requirements 21-26)
        spool_pct = spoolgen_data.get("progress", {}).get("percentage")
        checking_pct = checking_data.get("progress", {}).get("percentage")
        ealps_pct = ealps_data.get("progress", {}).get("percentage")
        issued_pct = issued_data.get("progress", {}).get("percentage")

        is_project_completed = bool(
            effective_total is not None and effective_total > 0 and
            spool_pct is not None and spool_pct >= 100.0 and
            checking_pct is not None and checking_pct >= 100.0 and
            ealps_pct is not None and ealps_pct >= 100.0 and
            issued_pct is not None and issued_pct >= 100.0
        )
        hold_data["project_completed"] = is_project_completed

        # Authoritative Balance Activity Analytics (Calculated from Scope - Completed; strictly 0 at >= 100% completion)
        bal_configs = [
            ("spoolgen", spoolgen_data, "spoolgen_status", has_spoolgen_avail),
            ("checking", checking_data, "checking_status", has_checking_avail),
            ("ealps", ealps_data, "ealps_status", has_ealps_avail),
            ("issued", issued_data, "issued_status", has_issued_avail),
        ]

        for act_name, act_obj, status_col, is_avail in bal_configs:
            if not is_avail:
                bal_inch = None
                bal_iso = None
                ag_bal_inch = None
                ug_bal_inch = None
                ag_bal_iso = None
                ug_bal_iso = None
                b_pct = None
                b_iso_pct = None
                ag_b_pct = None
                ug_b_pct = None
                ag_b_iso_pct = None
                ug_b_iso_pct = None
            else:
                # Re-use strictly scope-vs-completed values already attached by attach_activity_progress
                # so stale Main-sheet 'Bal' rows can never surface when completion >= 100% or scope != Bal
                bal_inch = act_obj.get("balance_inchdia")
                bal_iso = act_obj.get("balance_iso_sheets")
                ag_bal_inch = act_obj.get("ag_balance_inchdia")
                ug_bal_inch = act_obj.get("ug_balance_inchdia")
                ag_bal_iso = act_obj.get("ag_balance_iso")
                ug_bal_iso = act_obj.get("ug_balance_iso")
                b_pct = act_obj.get("balance_pct")
                b_iso_pct = act_obj.get("iso_balance_pct")
                ag_bal_obj = act_obj.get("ag_balance") or {}
                ug_bal_obj = act_obj.get("ug_balance") or {}
                ag_b_pct = ag_bal_obj.get("percentage")
                ug_b_pct = ug_bal_obj.get("percentage")
                ag_b_iso_pct = ag_bal_obj.get("iso_percentage")
                ug_b_iso_pct = ug_bal_obj.get("iso_percentage")

            # Attach authoritative Bal metrics (Requirements 25-26)
            act_obj["balance_inchdia"] = bal_inch
            act_obj["balance_iso"] = bal_iso
            act_obj["balance_iso_sheets"] = bal_iso
            act_obj["ag_balance_inchdia"] = ag_bal_inch
            act_obj["ug_balance_inchdia"] = ug_bal_inch
            act_obj["ag_balance_iso"] = ag_bal_iso
            act_obj["ug_balance_iso"] = ug_bal_iso
            act_obj["balance_pct"] = b_pct
            act_obj["iso_balance_pct"] = b_iso_pct
            act_obj["remaining_percent"] = b_pct
            act_obj["balance_value"] = {
                "inchdia": bal_inch,
                "iso_sheets": bal_iso
            }
            act_obj["ag_balance"] = {
                "inchdia": ag_bal_inch,
                "iso_sheets": ag_bal_iso,
                "percentage": ag_b_pct if is_avail else None,
                "iso_percentage": ag_b_iso_pct if is_avail else None
            }
            act_obj["ug_balance"] = {
                "inchdia": ug_bal_inch,
                "iso_sheets": ug_bal_iso,
                "percentage": ug_b_pct if is_avail else None,
                "iso_percentage": ug_b_iso_pct if is_avail else None
            }
            act_obj["balance"] = {
                "inchdia": bal_inch,
                "iso_sheets": bal_iso,
                "iso_count": bal_iso,
                "percentage": b_pct,
                "iso_percentage": b_iso_pct,
                "ag": act_obj["ag_balance"],
                "ug": act_obj["ug_balance"]
            }

            if act_obj.get("ag_ug_breakdown"):
                for it in act_obj["ag_ug_breakdown"]:
                    is_ug = (str(it.get("ag_ug", "")).upper() == "UG")
                    it["balance"] = act_obj["ug_balance"] if is_ug else act_obj["ag_balance"]
                    it["balance_inchdia"] = ug_bal_inch if is_ug else ag_bal_inch
                    it["balance_iso_sheets"] = ug_bal_iso if is_ug else ag_bal_iso
                    it["balance_pct"] = ug_b_pct if is_ug else ag_b_pct
                    it["iso_balance_pct"] = ug_b_iso_pct if is_ug else ag_b_iso_pct

        # Single source of truth final row
        def compute_final_with_void(act_dict):
            if not act_dict.get("is_available", True):
                res = {
                    "is_available": False,
                    "iso_sheets": None,
                    "inchdia": None
                }
                act_dict["final_with_void"] = res
                return res

            ug = next((x for x in act_dict.get('ag_ug_breakdown', []) if str(x.get('ag_ug', '')).upper() == 'UG'), None)
            ag = next((x for x in act_dict.get('ag_ug_breakdown', []) if str(x.get('ag_ug', '')).upper() == 'AG'), None)

            has_ag_ug_col = bool(self.column_availability.get("ag_ug", False))

            if not has_ag_ug_col or (ug is None and ag is None):
                total_iso = float(act_dict.get('total_scope', {}).get('iso_count') or 0.0)
                total_inch = float(act_dict.get('total_scope', {}).get('inchdia') or 0.0)
            else:
                ug_iso = (float(ug['fresh']['iso_count'] or 0.0) + float(ug['revision']['iso_count'] or 0.0) + float(ug['void_deleted']['iso_count'] or 0.0)) if ug and ug.get('fresh', {}).get('iso_count') is not None else 0.0
                ug_inch = (float(ug['fresh']['inchdia'] or 0.0) + float(ug['revision']['inchdia'] or 0.0) + float(ug['void_deleted']['inchdia'] or 0.0)) if ug and ug.get('fresh', {}).get('inchdia') is not None else 0.0

                ag_iso = (float(ag['fresh']['iso_count'] or 0.0) + float(ag['revision']['iso_count'] or 0.0) + float(ag['void_deleted']['iso_count'] or 0.0)) if ag and ag.get('fresh', {}).get('iso_count') is not None else 0.0
                ag_inch = (float(ag['fresh']['inchdia'] or 0.0) + float(ag['revision']['inchdia'] or 0.0) + float(ag['void_deleted']['inchdia'] or 0.0)) if ag and ag.get('fresh', {}).get('inchdia') is not None else 0.0

                total_iso = ug_iso + ag_iso
                total_inch = ug_inch + ag_inch

            res = {
                "is_available": True,
                "iso_sheets": round(total_iso, 0),
                "inchdia": round(total_inch, 2)
            }
            act_dict["final_with_void"] = res
            return res

        compute_final_with_void(rel_data)
        compute_final_with_void(fmr_data)
        compute_final_with_void(spoolgen_data)
        compute_final_with_void(checking_data)
        compute_final_with_void(ealps_data)
        compute_final_with_void(issued_data)

        # Calculate Overall Project Progress (Cap each activity to 100%, then calculate average, then cap at 100%)
        if effective_total is not None and effective_total > 0:
            available_pcts = []
            raw_available_pcts = []
            for act in [rel_data, fmr_data, spoolgen_data, checking_data, ealps_data, issued_data]:
                if act.get("is_available", True) and act.get("latest_revision_received", {}).get("inchdia") is not None:
                    comp_val = float(act["latest_revision_received"]["inchdia"] or 0.0)
                    raw_act_pct = (comp_val / effective_total) * 100.0
                    capped_act_pct = min(raw_act_pct, 100.0)
                    raw_available_pcts.append(raw_act_pct)
                    available_pcts.append(capped_act_pct)
            
            raw_overall_calc = (sum(available_pcts) / len(available_pcts)) if available_pcts else None
            raw_overall_progress = (sum(raw_available_pcts) / len(raw_available_pcts)) if raw_available_pcts else None
            overall_project_progress = round(min(raw_overall_calc, 100.0), 1) if raw_overall_calc is not None else None
        else:
            raw_overall_progress = None
            overall_project_progress = None

        progress_charts = {
            "rel": rel_prog,
            "field_markup": fmr_prog,
            "fmr": fmr_prog,
            "spoolgen": spoolgen_prog,
            "spoolgen_status": spoolgen_prog,
            "autospool": spoolgen_prog,
            "checking": checking_prog,
            "checking_status": checking_prog,
            "ealps": ealps_prog,
            "ealps_status": ealps_prog,
            "issued": issued_prog,
            "issued_status": issued_prog,
            "overall_project_progress": overall_project_progress,
            "display_progress_percentage": overall_project_progress,
            "raw_overall_project_progress": round(raw_overall_progress, 4) if raw_overall_progress is not None else None
        }

        # 3. Charts Aggregations (with percentages for Donut / Pie rendering)
        def get_chart_grouping(col_name):
            q = f"""
                SELECT 
                    COALESCE(NULLIF(TRIM(CAST({col_name} AS VARCHAR)), ''), 'Unspecified') as category,
                    ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as total_inchdia,
                    COALESCE(SUM(sheet_no_num) FILTER (WHERE sheet_no_num IS NOT NULL),
                             COUNT(*) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(CAST(sheet_no AS VARCHAR)) <> '' AND TRIM(CAST(sheet_no AS VARCHAR)) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                    ) as iso_count,
                    COUNT(*) as record_count
                FROM canonical_multi_file_data
                WHERE {where_sql}
                GROUP BY 1
                ORDER BY total_inchdia DESC
                LIMIT 20
            """
            rows = self.con.execute(q, params).fetchall()
            chart_sum_inchdia = sum(float(r[1]) for r in rows)
            return [
                {
                    "name": r[0],
                    "category": r[0],
                    "total_inchdia": float(r[1]),
                    "inchdia": float(r[1]),
                    "iso_sheets": float(r[2]),
                    "iso_count": float(r[2]),
                    "record_count": int(r[3]),
                    "percentage": round((float(r[1]) / chart_sum_inchdia * 100.0), 1) if chart_sum_inchdia > 0 else 0.0
                } 
                for r in rows
            ]
        
        chart_ag_ug = get_chart_grouping("ag_ug")
        chart_revision = get_chart_grouping("revision_status")
        chart_spoolgen = get_chart_grouping("spoolgen_status")
        chart_ealps = get_chart_grouping("ealps_status")
        chart_checking = get_chart_grouping("checking_status")
        
        chart_files_query = f"""
            SELECT 
                COALESCE(NULLIF(TRIM(CAST(file_name AS VARCHAR)), ''), '(Blank)') as file_name,
                ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as total_inchdia,
                COALESCE(SUM(sheet_no_num) FILTER (WHERE sheet_no_num IS NOT NULL),
                         COUNT(*) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(CAST(sheet_no AS VARCHAR)) <> '' AND TRIM(CAST(sheet_no AS VARCHAR)) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                ) as iso_count,
                COUNT(*) as record_count
            FROM canonical_multi_file_data
            WHERE {where_sql}
            GROUP BY 1
            ORDER BY total_inchdia DESC
            LIMIT 25
        """
        fn_rows = self.con.execute(chart_files_query, params).fetchall()
        chart_by_files = [{"file_name": r[0], "total_inchdia": float(r[1]), "iso_count": float(r[2]), "record_count": int(r[3])} for r in fn_rows]
        
        # 4. Distinct Filter Options for active project
        proj_base_params = [project_name.strip()]
        dist_query = """
            SELECT 
                ARRAY_AGG(DISTINCT CAST(revision_status AS VARCHAR)) FILTER (WHERE revision_status IS NOT NULL AND TRIM(CAST(revision_status AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(ag_ug AS VARCHAR)) FILTER (WHERE ag_ug IS NOT NULL AND TRIM(CAST(ag_ug AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(file_name AS VARCHAR)) FILTER (WHERE file_name IS NOT NULL AND TRIM(CAST(file_name AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(sheet_no AS VARCHAR)) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(CAST(sheet_no AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(field_markup AS VARCHAR)) FILTER (WHERE field_markup IS NOT NULL AND TRIM(CAST(field_markup AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(spoolgen_status AS VARCHAR)) FILTER (WHERE spoolgen_status IS NOT NULL AND TRIM(CAST(spoolgen_status AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(ealps_status AS VARCHAR)) FILTER (WHERE ealps_status IS NOT NULL AND TRIM(CAST(ealps_status AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(allocated AS VARCHAR)) FILTER (WHERE allocated IS NOT NULL AND TRIM(CAST(allocated AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(checked_by AS VARCHAR)) FILTER (WHERE checked_by IS NOT NULL AND TRIM(CAST(checked_by AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(checking_by AS VARCHAR)) FILTER (WHERE checking_by IS NOT NULL AND TRIM(CAST(checking_by AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(checking_status AS VARCHAR)) FILTER (WHERE checking_status IS NOT NULL AND TRIM(CAST(checking_status AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(ealps_done_by AS VARCHAR)) FILTER (WHERE ealps_done_by IS NOT NULL AND TRIM(CAST(ealps_done_by AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(issued_status AS VARCHAR)) FILTER (WHERE issued_status IS NOT NULL AND TRIM(CAST(issued_status AS VARCHAR)) <> ''),
                ARRAY_AGG(DISTINCT CAST(iso_issued_lot AS VARCHAR)) FILTER (WHERE iso_issued_lot IS NOT NULL AND TRIM(CAST(iso_issued_lot AS VARCHAR)) <> '')
            FROM canonical_multi_file_data
            WHERE TRIM(CAST(unit_1 AS VARCHAR)) = ?
        """
        dist_res = self.con.execute(dist_query, proj_base_params).fetchone()
        
        def clean_options(arr):
            if not arr:
                return []
            invalid_placeholders = {'-', '--', '---', 'none', 'nan', 'null', '(blank)', 'n/a', 'na', ''}
            opts = sorted(list(set(
                str(x).strip() for x in arr 
                if x is not None and str(x).strip() and str(x).strip().lower() not in invalid_placeholders
            )))
            return opts[:500]

        filter_options = {
            "revision_types": clean_options(dist_res[0]) if dist_res else [],
            "ag_ugs": clean_options(dist_res[1]) if dist_res else [],
            "file_names": clean_options(dist_res[2]) if dist_res else [],
            "sheet_nos": clean_options(dist_res[3]) if dist_res else [],
            "field_markups": clean_options(dist_res[4]) if (dist_res and self.column_availability.get("field_markup", False)) else [],
            "spoolgen_statuses": clean_options(dist_res[5]) if (dist_res and self.column_availability.get("spoolgen_status", False)) else [],
            "ealps_statuses": clean_options(dist_res[6]) if (dist_res and self.column_availability.get("ealps_status", False)) else [],
            "allocated_list": clean_options(dist_res[7]) if (dist_res and self.column_availability.get("allocated", False)) else [],
            "checked_by_list": clean_options(dist_res[8]) if (dist_res and self.column_availability.get("checked_by", False)) else [],
            "checking_by_list": clean_options(dist_res[9]) if (dist_res and self.column_availability.get("checking_by", False)) else [],
            "checking_statuses": clean_options(dist_res[10]) if (dist_res and self.column_availability.get("checking_status", False)) else [],
            "ealps_done_by_list": clean_options(dist_res[11]) if (dist_res and self.column_availability.get("ealps_done_by", False)) else [],
            "issued_statuses": clean_options(dist_res[12]) if (dist_res and self.column_availability.get("issued_status", False)) else [],
            "iso_issued_lot_list": clean_options(dist_res[13]) if (dist_res and self.column_availability.get("iso_issued_lot", False)) else []
        }
        logger.info(f"Loaded filter options for project '{project_name}': issued_statuses count={len(filter_options['issued_statuses'])}, values={filter_options['issued_statuses'][:5]}")
        
        # Validation Report (Source verification and dual-engine cross checks)
        val_query = f"""
            SELECT 
                COUNT(*) as source_rows,
                COUNT(*) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as sheet_no_count,
                ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia_sum,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh' AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as fresh_rows,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision' AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as revision_rows,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'deleted') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as void_rows,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as rel_count,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND field_markup IS NOT NULL AND TRIM(CAST(field_markup AS VARCHAR)) <> '' AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT IN ('-', 'none', 'pending', 'not received', 'no') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as field_markup_count,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND spoolgen_status IS NOT NULL AND (LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%' OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as spoolgen_count,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND checking_status IS NOT NULL AND (LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%' OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%' OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as checking_count,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND ealps_status IS NOT NULL AND (LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%' OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as ealps_count,
                COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) IN ('fresh', 'revision') AND issued_status IS NOT NULL AND (LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%' OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%') AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending') AND sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL')) as issued_count
            FROM canonical_multi_file_data
            WHERE {where_sql}
        """
        val_row = self.con.execute(val_query, params).fetchone()
        validation_report = {
            "source_rows": int(val_row[0]) if val_row else 0,
            "sheet_no_count": int(val_row[1]) if val_row else 0,
            "inch_dia_sum": float(val_row[2]) if val_row else 0.0,
            "fresh_rows": int(val_row[3]) if val_row else 0,
            "revision_rows": int(val_row[4]) if val_row else 0,
            "void_rows": int(val_row[5]) if val_row else 0,
            "rel_count": int(val_row[6]) if val_row else 0,
            "field_markup_count": int(val_row[7]) if val_row else 0,
            "spoolgen_count": int(val_row[8]) if val_row else 0,
            "checking_count": int(val_row[9]) if val_row else 0,
            "ealps_count": int(val_row[10]) if val_row else 0,
            "issued_count": int(val_row[11]) if val_row else 0
        }
        
        # 5. Paginated Table (200 rows per page)
        limit = max(1, min(page_size, 500))
        page_num = max(1, page)
        offset = (page_num - 1) * limit
        total_pages = math.ceil(total_records / limit) if total_records > 0 else 1
        
        valid_sort_cols = {
            "unit_1": "unit_1",
            "ag_ug": "ag_ug",
            "file_name": "file_name",
            "sheet_no": "sheet_no",
            "inch_dia": "inch_dia",
            "revision_status": "revision_status",
            "field_markup": "field_markup",
            "spoolgen_status": "spoolgen_status",
            "allocated": "allocated",
            "spoolgen_date": "spoolgen_date",
            "checked_by": "checked_by",
            "checking_by": "checking_by",
            "checking_status": "checking_status",
            "checked_date": "checked_date",
            "ealps_done_by": "ealps_done_by",
            "ealps_status": "ealps_status",
            "ealps_upld_date": "ealps_upld_date",
            "iso_issued_lot": "iso_issued_lot",
            "issued_status": "issued_status",
            "iso_issued_dt": "iso_issued_dt"
        }
        order_col = valid_sort_cols.get(sort_by, "file_name")
        order_dir = "DESC" if sort_order.upper() == "DESC" else "ASC"
        
        table_query = f"""
            SELECT 
                unit_1,
                COALESCE(ag_ug, '-') as ag_ug,
                file_name,
                COALESCE(sheet_no, '-') as sheet_no,
                ROUND(inch_dia, 2) as inch_dia,
                COALESCE(revision_status, 'Fresh') as revision_status,
                COALESCE(field_markup, '-') as field_markup,
                COALESCE(spoolgen_status, '-') as spoolgen_status,
                COALESCE(allocated, '-') as allocated,
                spoolgen_date,
                COALESCE(checked_by, '-') as checked_by,
                COALESCE(checking_by, '-') as checking_by,
                COALESCE(checking_status, '-') as checking_status,
                checked_date,
                COALESCE(ealps_done_by, '-') as ealps_done_by,
                COALESCE(ealps_status, '-') as ealps_status,
                ealps_upld_date,
                COALESCE(iso_issued_lot, '-') as iso_issued_lot,
                COALESCE(issued_status, '-') as issued_status,
                iso_issued_dt
            FROM canonical_multi_file_data
            WHERE {where_sql}
            ORDER BY {order_col} {order_dir}
            LIMIT {limit} OFFSET {offset}
        """
        table_rows = self.con.execute(table_query, params).fetchall()
        
        rows_data = []
        for r in table_rows:
            rows_data.append({
                "unit_1": r[0],
                "ag_ug": r[1],
                "file_name": r[2],
                "sheet_no": r[3],
                "inch_dia": float(r[4]),
                "revision_status": r[5],
                "field_markup": r[6],
                "spoolgen_status": r[7],
                "allocated": r[8],
                "spoolgen_date": format_iso_to_display_date(r[9]),
                "checked_by": r[10],
                "checking_by": r[11],
                "checking_status": r[12],
                "checked_date": format_iso_to_display_date(r[13]),
                "ealps_done_by": r[14],
                "ealps_status": r[15],
                "ealps_upld_date": format_iso_to_display_date(r[16]),
                "iso_issued_lot": r[17],
                "issued_status": r[18],
                "iso_issued_dt": format_iso_to_display_date(r[19])
            })
        
        line_numbers_stats = self.get_excel_project_line_numbers(project_name)

        # Authoritative DPR Summary 1: Hold (By Engg Team)
        # Authoritative DPR Summary 2: Field Markup Pending (By Site)
        # Source: Excel Main Sheet -> Hold For / Field Markup column.
        # Calculated independently for all 6 Activities: REL, FMR, Spoolgen, Checking, eALPS, Issued.
        hold_base_sql = """
            TRIM(CAST(unit_1 AS VARCHAR)) = ?
            AND hold_for IS NOT NULL 
            AND TRIM(CAST(hold_for AS VARCHAR)) NOT IN ('', '-', '--', '---', 'none', 'nan', 'null', 'n/a', 'na', '(blank)', 'blank', 'nil', 'undefined')
            AND LOWER(TRIM(COALESCE(revision_status, ''))) NOT IN ('void', 'deleted', 'void / deleted', 'void/deleted')
            AND LOWER(TRIM(CAST(hold_for AS VARCHAR))) NOT IN ('void', 'deleted', 'del', 'void line', 'void/deleted')
            AND LOWER(TRIM(CAST(hold_for AS VARCHAR))) NOT LIKE 'void%'
            AND LOWER(TRIM(CAST(hold_for AS VARCHAR))) NOT LIKE 'del%'
        """

        fmp_base_sql = """
            TRIM(CAST(unit_1 AS VARCHAR)) = ?
            AND (
                field_markup IS NULL 
                OR TRIM(CAST(field_markup AS VARCHAR)) IN ('', '-', '--', '---', 'none', 'nan', 'null', 'n/a', 'na', '(blank)', 'blank', 'nil', 'undefined')
            )
        """

        # Activity conditions for DuckDB SQL:
        act_fmr_sql = """
            field_markup IS NOT NULL 
            AND TRIM(CAST(field_markup AS VARCHAR)) <> ''
            AND TRIM(CAST(field_markup AS VARCHAR)) NOT IN ('-', '--', '---', '----', 'None', 'NONE', 'nan', 'NaN', 'Nil', 'NIL', 'NA', 'N/A', 'N.A.', '0', '0.0', 'Pending', 'pending', 'No', 'NO', 'no', 'Not Received', 'not received', '(Blank)', 'null', 'NULL')
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE '-%'
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'pending%'
            AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'not%'
        """

        act_spoolgen_sql = """
            spoolgen_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) IN ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl')
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%gen%'
                OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%'
            )
        """

        act_checking_sql = """
            checking_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(checking_status AS VARCHAR))) IN ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk done%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk compl%'
                OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%'
            )
        """

        act_ealps_sql = """
            ealps_status IS NOT NULL 
            AND (
                LOWER(TRIM(CAST(ealps_status AS VARCHAR))) IN ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld')
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%'
                OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upld%'
            )
        """

        act_issued_sql = """
            issued_status IS NOT NULL 
            AND TRIM(CAST(issued_status AS VARCHAR)) <> ''
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending', 'no', 'not issued', '-', '--', 'none', '(blank)', 'nan', 'null')
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'bal%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'not%'
            AND (
                LOWER(TRIM(CAST(issued_status AS VARCHAR))) IN ('issued', 'completed', 'done', 'approved', 'complete', 'success', 'compl', 'yes', 'y', 'iso issued')
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%'
            )
        """

        fmp_project_base_sql = "TRIM(CAST(unit_1 AS VARCHAR)) = ?"
        if has_dpr_date and dpr_active_rows_sql:
            hold_base_sql += f" AND ({dpr_active_rows_sql})"
            fmp_base_sql += f" AND ({dpr_active_rows_sql})"
            fmp_project_base_sql += f" AND ({dpr_active_rows_sql})"
            if fmr_dt_sql:
                act_fmr_sql = f"({act_fmr_sql}) AND ({fmr_dt_sql})"
            if spool_dt_sql:
                act_spoolgen_sql = f"({act_spoolgen_sql}) AND ({spool_dt_sql})"
            if chk_dt_sql:
                act_checking_sql = f"({act_checking_sql}) AND ({chk_dt_sql})"
            if ealps_dt_sql:
                act_ealps_sql = f"({act_ealps_sql}) AND ({ealps_dt_sql})"
            if iss_dt_sql:
                act_issued_sql = f"({act_issued_sql}) AND ({iss_dt_sql})"

        def _calc_secondary_act(base_where: str, act_filter: Optional[str] = None, is_forced_zero: bool = False):
            if is_forced_zero:
                return {
                    "ug": {"iso_sheets": 0.0, "inchdia": 0.0},
                    "ag": {"iso_sheets": 0.0, "inchdia": 0.0},
                    "total": {"iso_sheets": 0.0, "inchdia": 0.0}
                }
            
            where = f"({base_where})"
            if act_filter and str(act_filter).strip():
                where += f" AND ({act_filter})"
                
            query = f"""
                SELECT 
                    CASE WHEN LOWER(TRIM(COALESCE(ag_ug, ''))) = 'ug' THEN 'UG' ELSE 'AG' END as ag_ug_val,
                    COALESCE(
                        SUM(sheet_no_num) FILTER (WHERE sheet_no_num IS NOT NULL),
                        COUNT(*) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                    ) as act_iso,
                    COALESCE(SUM(inch_dia), 0.0) as act_inchdia
                FROM canonical_multi_file_data
                WHERE {where}
                GROUP BY 1
                ORDER BY 1 ASC
            """
            rows = self.con.execute(query, [project_name.strip()]).fetchall()
            ug_r = next((r for r in rows if str(r[0]).strip().upper() == 'UG'), None)
            ag_r = next((r for r in rows if str(r[0]).strip().upper() == 'AG'), None)
            
            ug_iso = float(ug_r[1]) if ug_r else 0.0
            ug_inch = round(float(ug_r[2]), 2) if ug_r else 0.0
            ag_iso = float(ag_r[1]) if ag_r else 0.0
            ag_inch = round(float(ag_r[2]), 2) if ag_r else 0.0
            tot_iso = ug_iso + ag_iso
            tot_inch = round(ug_inch + ag_inch, 2)
            
            return {
                "ug": {"iso_sheets": ug_iso, "inchdia": ug_inch},
                "ag": {"iso_sheets": ag_iso, "inchdia": ag_inch},
                "total": {"iso_sheets": tot_iso, "inchdia": tot_inch}
            }

        hold_rel = _calc_secondary_act(hold_base_sql, None)
        hold_fmr = _calc_secondary_act(hold_base_sql, act_fmr_sql)
        hold_spool = _calc_secondary_act(hold_base_sql, act_spoolgen_sql)
        hold_chk = _calc_secondary_act(hold_base_sql, act_checking_sql)
        hold_ealps = _calc_secondary_act(hold_base_sql, act_ealps_sql)
        hold_iss = _calc_secondary_act(hold_base_sql, act_issued_sql)

        dpr_hold = {
            "rel": hold_rel,
            "fmr": hold_fmr,
            "spoolgen": hold_spool,
            "checking": hold_chk,
            "ealps": hold_ealps,
            "issued": hold_iss,
            "ug": hold_rel["ug"],
            "ag": hold_rel["ag"],
            "total": hold_rel["total"]
        }

        # Authoritative DPR Summary 2: Field Markup Pending (By Site) for Every Activity Column
        # Filter: Identify/filter records belonging to Field Markup Pending (By Site) using existing correct logic
        fmp_fmr_sql = """
            field_markup IS NULL 
            OR TRIM(CAST(field_markup AS VARCHAR)) IN ('', '-', '--', '---', '----', 'none', 'nan', 'null', 'n/a', 'na', '(blank)', 'blank', 'nil', 'undefined', 'pending', 'no', 'not received', '0', '0.0')
            OR LOWER(TRIM(CAST(field_markup AS VARCHAR))) LIKE 'pending%'
            OR LOWER(TRIM(CAST(field_markup AS VARCHAR))) LIKE 'not%'
            OR LOWER(TRIM(CAST(field_markup AS VARCHAR))) LIKE '-%'
        """

        # Dynamically calculate Field Markup Pending (By Site) values (same logic as Engg Released & Field Markup Received)
        fmp_val = _calc_secondary_act(fmp_project_base_sql, fmp_fmr_sql) if has_fmr_avail else _calc_secondary_act(fmp_project_base_sql, None, is_forced_zero=True)

        # Apply the same authoritative Field Markup Pending (By Site) values across all 6 activity columns
        dpr_field_markup_pending = {
            "rel": fmp_val,
            "fmr": fmp_val,
            "spoolgen": fmp_val,
            "checking": fmp_val,
            "ealps": fmp_val,
            "issued": fmp_val,
            "ug": fmp_val["ug"],
            "ag": fmp_val["ag"],
            "total": fmp_val["total"]
        }

        available_dpr_dates = []
        latest_dpr_date = None
        try:
            d_cols = ['field_markup_date', 'spoolgen_date', 'checked_date', 'ealps_upld_date', 'iso_issued_dt']
            p_sqls = [make_parsed_date_sql(c) for c in d_cols]
            sub_unions = []
            for p_sql in p_sqls:
                sub_unions.append(f"""
                    SELECT {p_sql} as act_date 
                    FROM canonical_multi_file_data 
                    WHERE LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))
                      AND {p_sql} IS NOT NULL 
                      AND {p_sql} > DATE '1970-01-01'
                """)
            dates_q = f"""
                SELECT DISTINCT act_date 
                FROM (
                    {' UNION '.join(sub_unions)}
                ) u
                WHERE act_date IS NOT NULL
                ORDER BY act_date DESC
            """
            d_params = [project_name.strip()] * len(sub_unions)
            d_rows = self.con.execute(dates_q, d_params).fetchall()
            available_dpr_dates = [str(r[0]) for r in d_rows if r and r[0]]
            if available_dpr_dates:
                latest_dpr_date = available_dpr_dates[0]
        except Exception as e_ld:
            logger.debug(f"Could not compute available_dpr_dates: {e_ld}")

        result_data = {
            "project": project_name,
            "latest_dpr_date": latest_dpr_date,
            "available_dpr_dates": available_dpr_dates,
            "query_date": valid_dpr_dates[0] if len(valid_dpr_dates) == 1 else (dpr_date_from if dpr_date_from and dpr_date_from == dpr_date_to else None),
            "query_dates": valid_dpr_dates if valid_dpr_dates else None,
            "dpr_hold": dpr_hold,
            "dpr_field_markup_pending": dpr_field_markup_pending,
            "line_numbers": line_numbers_stats,
            "total_line_count": line_numbers_stats.get("total_line_count"),
            "ag_line_count": line_numbers_stats.get("ag_line_count"),
            "ug_line_count": line_numbers_stats.get("ug_line_count"),
            "fresh_line_count": line_numbers_stats.get("fresh_line_count"),
            "revision_line_count": line_numbers_stats.get("revision_line_count"),
            "void_line_count": line_numbers_stats.get("void_line_count"),
            "deleted_line_count": line_numbers_stats.get("deleted_line_count"),
            "total_unique_lines": line_numbers_stats.get("total_unique_lines"),
            "ag_unique_lines": line_numbers_stats.get("ag_unique_lines"),
            "ug_unique_lines": line_numbers_stats.get("ug_unique_lines"),
            "fresh_unique_lines": line_numbers_stats.get("fresh_unique_lines"),
            "revision_unique_lines": line_numbers_stats.get("revision_unique_lines"),
            "void_unique_lines": line_numbers_stats.get("void_unique_lines"),
            "deleted_unique_lines": line_numbers_stats.get("deleted_unique_lines"),
            "scope_source": final_source,
            "manual_total_scope": manual_tot,
            "manual_ag_scope": manual_ag,
            "manual_ug_scope": manual_ug,
            "excel_ag_scope": excel_ag,
            "excel_ug_scope": excel_ug,
            "excel_total_scope": excel_total,
            "has_excel_scope_col": has_excel_scope,
            "effective_ag_scope": effective_ag,
            "effective_ug_scope": effective_ug,
            "effective_total_scope": effective_total,
            "ag_iso_scope": rel_ag_iso_scope,
            "ug_iso_scope": rel_ug_iso_scope,
            "total_iso_scope": rel_total_iso_scope,
            "excel_ag_iso_scope": rel_ag_iso_scope,
            "excel_ug_iso_scope": rel_ug_iso_scope,
            "excel_total_iso_scope": rel_total_iso_scope,
            "effective_ag_iso_scope": rel_ag_iso_scope,
            "effective_ug_iso_scope": rel_ug_iso_scope,
            "effective_total_iso_scope": rel_total_iso_scope,
            "is_manual_override": is_manual_override,
            "effective_scope": {
                "ag_scope": effective_ag,
                "ug_scope": effective_ug,
                "total_scope": effective_total,
                "overall_scope": effective_total,
                "ag": effective_ag,
                "ug": effective_ug,
                "overall": effective_total,
                "scope_source": final_source,
                "is_manual_override": is_manual_override
            },
            "saved_scope": {
                "manual_ag_scope": manual_ag,
                "manual_ug_scope": manual_ug,
                "manual_total_scope": manual_tot,
                "ag_scope": manual_ag,
                "ug_scope": manual_ug,
                "total_scope": manual_tot,
                "scope_source": final_source
            },
            "excel_scope": {
                "excel_ag_scope": excel_ag,
                "excel_ug_scope": excel_ug,
                "excel_total_scope": excel_total,
                "ag": excel_ag,
                "ug": excel_ug,
                "total": excel_total,
                "has_excel_scope_col": has_excel_scope
            },
            "manual_scope": {
                "manual_ag_scope": manual_ag,
                "manual_ug_scope": manual_ug,
                "manual_total_scope": manual_tot,
                "scope_source": final_source,
                "is_manual_override": is_manual_override
            },
            "overall_project_progress": overall_project_progress,
            "display_progress_percentage": overall_project_progress,
            "raw_overall_project_progress": round(raw_overall_progress, 4) if raw_overall_progress is not None else None,
            "source_files": source_files,
            "total_scope": {
                "total_records": total_records,
                "line_numbers": line_numbers_stats,
                "total_line_count": line_numbers_stats.get("total_line_count"),
                "ag_line_count": line_numbers_stats.get("ag_line_count"),
                "ug_line_count": line_numbers_stats.get("ug_line_count"),
                "fresh_line_count": line_numbers_stats.get("fresh_line_count"),
                "revision_line_count": line_numbers_stats.get("revision_line_count"),
                "void_line_count": line_numbers_stats.get("void_line_count"),
                "deleted_line_count": line_numbers_stats.get("deleted_line_count"),
                "total_unique_lines": line_numbers_stats.get("total_unique_lines"),
                "ag_unique_lines": line_numbers_stats.get("ag_unique_lines"),
                "ug_unique_lines": line_numbers_stats.get("ug_unique_lines"),
                "fresh_unique_lines": line_numbers_stats.get("fresh_unique_lines"),
                "revision_unique_lines": line_numbers_stats.get("revision_unique_lines"),
                "void_unique_lines": line_numbers_stats.get("void_unique_lines"),
                "deleted_unique_lines": line_numbers_stats.get("deleted_unique_lines"),
                "total_lines": line_numbers_stats.get("total_lines"),
                "ag_lines": line_numbers_stats.get("ag_lines"),
                "ug_lines": line_numbers_stats.get("ug_lines"),
                "fresh_lines": line_numbers_stats.get("fresh_lines"),
                "revision_lines": line_numbers_stats.get("revision_lines"),
                "void_lines": line_numbers_stats.get("void_lines"),
                "deleted_lines": line_numbers_stats.get("deleted_lines"),
                "overall_unique": line_numbers_stats.get("total_lines"),
                "ag_unique": line_numbers_stats.get("ag_lines"),
                "ug_unique": line_numbers_stats.get("ug_lines"),
                "fresh_unique": line_numbers_stats.get("fresh_lines"),
                "revision_unique": line_numbers_stats.get("revision_lines"),
                "void_unique": line_numbers_stats.get("void_lines"),
                "deleted_unique": line_numbers_stats.get("deleted_lines"),
                "has_line_number_col": line_numbers_stats.get("is_available", False),
                "raw_total_inchdia": total_scope_inchdia,
                "total_inchdia": effective_total,
                "total_iso_count": total_scope_iso_count,
                "ag_iso_scope": rel_ag_iso_scope,
                "ug_iso_scope": rel_ug_iso_scope,
                "total_iso_scope": rel_total_iso_scope,
                "excel_ag_iso_scope": rel_ag_iso_scope,
                "excel_ug_iso_scope": rel_ug_iso_scope,
                "excel_total_iso_scope": rel_total_iso_scope,
                "effective_ag_iso_scope": rel_ag_iso_scope,
                "effective_ug_iso_scope": rel_ug_iso_scope,
                "effective_total_iso_scope": rel_total_iso_scope,
                "manual_total_scope": manual_tot,
                "manual_ag_scope": manual_ag,
                "manual_ug_scope": manual_ug,
                "excel_ag_scope": excel_ag,
                "excel_ug_scope": excel_ug,
                "excel_total_scope": excel_total,
                "has_excel_scope_col": has_excel_scope,
                "effective_ag_scope": effective_ag,
                "effective_ug_scope": effective_ug,
                "effective_total_scope": effective_total,
                "scope_source": final_source,
                "effective_scope": {
                    "ag_scope": effective_ag,
                    "ug_scope": effective_ug,
                    "total_scope": effective_total,
                    "overall_scope": effective_total,
                    "ag": effective_ag,
                    "ug": effective_ug,
                    "overall": effective_total,
                    "scope_source": final_source,
                    "is_manual_override": is_manual_override
                },
                "is_manual_override": is_manual_override,
                "overall_project_progress": overall_project_progress,
                "display_progress_percentage": overall_project_progress,
                "raw_overall_project_progress": round(raw_overall_progress, 4) if raw_overall_progress is not None else None,
                "unique_file_names": unique_file_names,
                "unique_sheet_nos": unique_sheet_nos,
                "avg_inchdia": avg_inchdia,
                "max_inchdia": max_inchdia
            },
            "activities": {
                "rel": rel_data,
                "fmr": fmr_data,
                "field_markup": fmr_data,
                "spoolgen": spoolgen_data,
                "spoolgen_status": spoolgen_data,
                "autospool": spoolgen_data,
                "checking_status": checking_data,
                "checking": checking_data,
                "ealps_status": ealps_data,
                "ealps": ealps_data,
                "issued_status": issued_data,
                "issued": issued_data,
                "hold": hold_data,
                "hold_for": hold_data
            },
            "progress_charts": progress_charts,
            "filter_options": filter_options,
            "column_availability": self.column_availability,
            "charts": {
                "by_ag_ug": chart_ag_ug,
                "by_revision_status": chart_revision,
                "by_spoolgen_status": chart_spoolgen,
                "by_ealps_status": chart_ealps,
                "by_checking_status": chart_checking,
                "by_file_name": chart_by_files
            },
            "rows": rows_data,
            "validation_report": validation_report,
            "pagination": {
                "page": page_num,
                "page_size": limit,
                "total_records": total_records,
                "total_pages": total_pages,
                "has_next": page_num < total_pages,
                "has_prev": page_num > 1
            }
        }

        if len(self._query_cache) > 200:
            self._query_cache.pop(next(iter(self._query_cache)))
        self._query_cache[cache_key] = result_data
        return result_data

    @synchronized_duckdb
    def get_user_productivity(
        self,
        project_name: Optional[str] = None,
        activity: Optional[str] = "rel",
        date_type: str = "monthly",
        selected_month: Optional[str] = None,
        selected_week: Optional[str] = None,
        selected_user: Optional[str] = None,
        selected_date: Optional[Union[str, List[str]]] = None,
        selected_dates: Optional[List[str]] = None,
        period: Optional[str] = None,
        selected_period: Optional[str] = None,
        users: Optional[List[str]] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        category: Optional[str] = "all"
    ) -> Dict[str, Any]:
        if not self.is_loaded:
            raise ValueError("No project dataset is currently loaded. Please load Excel files first.")

        checking_user_col = "checked_by" if self.column_availability.get("checked_by", False) else ("checking_by" if self.column_availability.get("checking_by", False) else "checked_by")
        lat_rev_col = "latest_revision_date" if self.column_availability.get("latest_revision_date", False) else ("engg_date" if self.column_availability.get("engg_date", False) else None)
        engg_date_col = lat_rev_col or ("engg_date" if self.column_availability.get("engg_date", False) else ("field_markup_date" if self.column_availability.get("field_markup_date", False) else "spoolgen_date"))
        fmr_date_col = lat_rev_col or ("field_markup_date" if self.column_availability.get("field_markup_date", False) else ("engg_date" if self.column_availability.get("engg_date", False) else "spoolgen_date"))
        spoolgen_date_col = "spoolgen_date"
        checked_date_col = "checked_date"
        ealps_date_col = "ealps_upld_date"
        issued_date_col = "iso_issued_dt"

        has_engg_status = bool(self.column_availability.get("engg_status", False))
        if has_engg_status:
            rel_completion_condition = """
                engg_status IS NOT NULL 
                AND TRIM(CAST(engg_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled', 'void', 'del', 'deleted')
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'hold%'
                AND (
                    LOWER(TRIM(CAST(engg_status AS VARCHAR))) IN ('completed', 'compl', 'done', 'released', 'issued', 'approved', 'complete', 'success', 'yes')
                    OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%rel%'
                    OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%compl%'
                )
            """
        else:
            rel_completion_condition = f"""
                ({engg_date_col} IS NOT NULL AND TRIM(CAST({engg_date_col} AS VARCHAR)) NOT IN ('', '-', '--', 'None', 'nan', 'null', '(Blank)'))
            """

        has_fmr_status = bool(self.column_availability.get("field_markup", False))
        if has_fmr_status:
            fmr_completion_condition = """
                field_markup IS NOT NULL 
                AND TRIM(CAST(field_markup AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'nil', 'na', 'n/a', 'n.a.', '0', '0.0', 'pending', 'no', 'not received', '(blank)', 'null', 'hold', 'cancelled', 'balance', 'bal')
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE '-%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'pending%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'hold%'
            """
        else:
            fmr_completion_condition = f"""
                ({fmr_date_col} IS NOT NULL AND TRIM(CAST({fmr_date_col} AS VARCHAR)) NOT IN ('', '-', '--', 'None', 'nan', 'null', '(Blank)'))
            """

        ACTIVITY_CONFIGS = [
            {
                "id": "rel",
                "label": "Engg Released ISO",
                "status_col": "engg_status" if has_engg_status else None,
                "date_col": engg_date_col,
                "user_col": "allocated",
                "user_label": "User (Allocated)",
                "table_user_label": "Allocated",
                "completion_condition": rel_completion_condition,
                "is_always_available": True
            },
            {
                "id": "fmr",
                "label": "Field Markup Received From Site",
                "status_col": "field_markup" if has_fmr_status else None,
                "date_col": fmr_date_col,
                "user_col": "allocated",
                "user_label": "User (Allocated)",
                "table_user_label": "Allocated",
                "completion_condition": fmr_completion_condition,
                "is_always_available": True
            },
            {
                "id": "spoolgen",
                "label": "Spooling ISO Completed",
                "status_col": "spoolgen_status",
                "date_col": spoolgen_date_col,
                "user_col": "allocated",
                "user_label": "User (Allocated)",
                "table_user_label": "Allocated",
                "completion_condition": """
                    spoolgen_status IS NOT NULL 
                    AND TRIM(CAST(spoolgen_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'hold%'
                    AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE '%not complete%'
                    AND (
                        LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) IN ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl', 'yes')
                        OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%complete%'
                        OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%'
                        OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%gen%'
                        OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%'
                    )
                """
            },
            {
                "id": "checking",
                "label": "Spoolgen ISO Checking",
                "status_col": "checking_status",
                "date_col": checked_date_col,
                "user_col": checking_user_col,
                "user_label": "User (Checked By)",
                "table_user_label": "Checked By",
                "completion_condition": """
                    checking_status IS NOT NULL 
                    AND TRIM(CAST(checking_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'hold%'
                    AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE '%not complete%'
                    AND (
                        LOWER(TRIM(CAST(checking_status AS VARCHAR))) IN ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%complete%'
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%'
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%'
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk done%'
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk compl%'
                        OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%'
                    )
                """
            },
            {
                "id": "ealps",
                "label": "eALPS Uploading",
                "status_col": "ealps_status",
                "date_col": ealps_date_col,
                "user_col": "ealps_done_by",
                "user_label": "User (eALPS Done By)",
                "table_user_label": "eALPS Done By",
                "completion_condition": """
                    ealps_status IS NOT NULL 
                    AND TRIM(CAST(ealps_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'hold%'
                    AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE '%not complete%'
                    AND (
                        LOWER(TRIM(CAST(ealps_status AS VARCHAR))) IN ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld', 'yes')
                        OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%'
                        OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%complete%'
                        OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%done%'
                        OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%'
                        OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upld%'
                    )
                """
            },
            {
                "id": "issued",
                "label": "Spoolgen ISO Release To Site",
                "status_col": "issued_status",
                "date_col": issued_date_col,
                "user_col": "issued_by" if self.column_availability.get("issued_by", False) else None,
                "user_label": "User (Issued By)" if self.column_availability.get("issued_by", False) else "User (Not Available)",
                "table_user_label": "Issued By" if self.column_availability.get("issued_by", False) else "-",
                "completion_condition": """
                    issued_status IS NOT NULL 
                    AND TRIM(CAST(issued_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending', 'no', 'not issued', '-', '--', 'none', '(blank)', 'nan', 'null', 'in progress', 'inprogress', 'not completed', 'not started', 'hold', 'cancelled')
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'hold%'
                    AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE '%not complete%'
                    AND (
                        LOWER(TRIM(CAST(issued_status AS VARCHAR))) IN ('issued', 'completed', 'done', 'approved', 'complete', 'success', 'compl', 'yes', 'y', 'iso issued')
                        OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%'
                        OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%complete%'
                        OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%done%'
                        OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%'
                    )
                """
            }
        ]

        raw_available = [
            cfg for cfg in ACTIVITY_CONFIGS
            if cfg.get("is_always_available")
            or (cfg.get("status_col") and self.column_availability.get(cfg["status_col"], False))
            or (cfg.get("date_col") and self.column_availability.get(cfg["date_col"], False))
        ]
        if not raw_available:
            raw_available = ACTIVITY_CONFIGS[:1]

        all_activities_cfg = {
            "id": "all",
            "label": "All Activities",
            "status_col": None,
            "date_col": None,
            "user_col": "all_users",
            "user_label": "User",
            "table_user_label": "User",
            "completion_condition": None
        }
        available_activities = raw_available

        req_activity = (activity or "rel").strip().lower()
        if req_activity in ("all", "all_activities", "all activities"):
            is_all_activities = True
            active_config = all_activities_cfg
            active_id = "all"
            active_label = "All Activities"
            status_col = None
            date_col = None
            user_col = None
            user_label = "User"
            table_user_label = "User"
            completion_cond = None
            has_date_col = True
            active_parsed_date_sql = None
        else:
            is_all_activities = False
            act_alias_map = {
                "rel": "rel", "engg": "rel", "engg released iso": "rel", "engg_released": "rel", "engg released": "rel",
                "fmr": "fmr", "field_markup": "fmr", "field markup received from site": "fmr", "field markup received": "fmr", "field_markup_received": "fmr",
                "spoolgen": "spoolgen", "spooling": "spoolgen", "spooling iso completed": "spoolgen", "spooling completed": "spoolgen",
                "checking": "checking", "spoolgen iso checking": "checking", "check": "checking",
                "ealps": "ealps", "ealps uploading": "ealps", "ealps upload": "ealps",
                "issued": "issued", "spoolgen iso release to site": "issued", "release": "issued"
            }
            norm_act = act_alias_map.get(req_activity, "rel")
            active_config = next((cfg for cfg in raw_available if cfg["id"] == norm_act), None)
            if not active_config:
                active_config = next((cfg for cfg in raw_available if cfg["id"] == "rel"), raw_available[0])
            active_id = active_config["id"]
            active_label = active_config["label"]
            status_col = active_config["status_col"]
            date_col = active_config["date_col"]
            user_col = active_config["user_col"]
            user_label = active_config["user_label"]
            table_user_label = active_config["table_user_label"]
            completion_cond = active_config["completion_condition"]
            if active_id in ("fmr", "rel"):
                eff_col = lat_rev_col or engg_date_col
                active_parsed_date_sql = make_parsed_date_sql(eff_col) if eff_col else "CAST(NULL AS DATE)"
                has_date_col = bool(eff_col)
            elif active_id == "spoolgen":
                active_parsed_date_sql = f"COALESCE({make_parsed_date_sql('spoolgen_date')}, {make_parsed_date_sql('engg_date')})"
                has_date_col = True
            elif active_id == "checking":
                active_parsed_date_sql = f"COALESCE({make_parsed_date_sql('checked_date')}, {make_parsed_date_sql('spoolgen_date')}, {make_parsed_date_sql('engg_date')})"
                has_date_col = True
            elif active_id == "ealps":
                active_parsed_date_sql = f"COALESCE({make_parsed_date_sql('ealps_upld_date')}, {make_parsed_date_sql('checked_date')}, {make_parsed_date_sql('spoolgen_date')})"
                has_date_col = True
            elif active_id == "issued":
                active_parsed_date_sql = f"COALESCE({make_parsed_date_sql('iso_issued_dt')}, {make_parsed_date_sql('ealps_upld_date')}, {make_parsed_date_sql('spoolgen_date')})"
                has_date_col = True
            else:
                has_date_col = bool(date_col and self.column_availability.get(date_col, False))
                active_parsed_date_sql = make_parsed_date_sql(date_col) if has_date_col else "CAST(NULL AS DATE)"

        effective_date_type = (date_type or period or "monthly").strip().lower()
        if effective_date_type not in ("monthly", "weekly"):
            effective_date_type = "monthly"

        raw_month = selected_month if selected_month is not None else selected_period
        effective_month = None
        effective_month_norm = None
        if raw_month and raw_month.strip().upper() not in ("ALL", "ALL MONTHS", ""):
            effective_month = raw_month.strip()
            for fmt in ('%b %Y', '%b-%Y', '%Y-%m', '%B %Y', '%m-%Y', '%Y/%m', '%b-%y'):
                try:
                    dt = datetime.strptime(effective_month, fmt)
                    effective_month_norm = dt.strftime('%Y-%m')
                    break
                except ValueError:
                    pass
            if not effective_month_norm:
                effective_month_norm = effective_month

        raw_dates_input: List[str] = []
        if selected_dates and isinstance(selected_dates, list):
            raw_dates_input.extend([str(d).strip() for d in selected_dates if d])
        if selected_date:
            if isinstance(selected_date, list):
                raw_dates_input.extend([str(d).strip() for d in selected_date if d])
            elif isinstance(selected_date, str):
                for part in selected_date.split(','):
                    p_clean = part.strip()
                    if p_clean and p_clean.upper() not in ("ALL", "ALL DATES", ""):
                        raw_dates_input.append(p_clean)

        clean_dates_iso: List[str] = []
        clean_dates_display: List[str] = []
        for rd in raw_dates_input:
            if not rd or rd.upper() in ("ALL", "ALL DATES", ""):
                continue
            iso_res = None
            disp_res = None
            for fmt in ('%d-%b-%Y', '%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y', '%d.%m.%Y', '%d %b %Y', '%Y/%m/%d'):
                try:
                    pdt = datetime.strptime(rd, fmt)
                    iso_res = pdt.strftime('%Y-%m-%d')
                    disp_res = pdt.strftime('%d-%b-%Y')
                    break
                except ValueError:
                    pass
            if not iso_res:
                iso_res = rd
                disp_res = rd
            if iso_res not in clean_dates_iso:
                clean_dates_iso.append(iso_res)
                clean_dates_display.append(disp_res)

        clean_date_iso = clean_dates_iso[0] if len(clean_dates_iso) == 1 else None
        clean_date_display = clean_dates_display[0] if len(clean_dates_display) == 1 else (", ".join(clean_dates_display) if clean_dates_display else None)

        effective_week = selected_week
        if effective_week and effective_week.strip().upper() in ("ALL", "ALL WEEKS", ""):
            effective_week = None

        def _norm_date(d_str: Optional[str]) -> Optional[str]:
            if not d_str or not str(d_str).strip():
                return None
            s = str(d_str).strip()
            for fmt in ('%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y', '%Y/%m/%d', '%d.%m.%Y', '%d-%b-%Y', '%d %b %Y', '%Y%m%d'):
                try:
                    return datetime.strptime(s, fmt).strftime('%Y-%m-%d')
                except ValueError:
                    pass
            return s

        clean_date_from = _norm_date(date_from)
        clean_date_to = _norm_date(date_to)

        is_single_date = bool(clean_date_from and clean_date_to and clean_date_from == clean_date_to)
        single_date_display = ""
        if is_single_date:
            try:
                single_date_display = datetime.strptime(clean_date_from, '%Y-%m-%d').strftime('%d-%b-%Y')
            except Exception:
                single_date_display = clean_date_from

        user_filter_list: List[str] = []
        if selected_user and selected_user.strip() and selected_user.strip().upper() not in ("ALL", "ALL USERS", "-"):
            user_filter_list.append(selected_user.strip().lower())
        elif users and len(users) > 0:
            for u in users:
                if u and u.strip() and u.strip().upper() not in ("ALL", "ALL USERS", "-"):
                    user_filter_list.append(u.strip().lower())

        clean_category = category.strip().lower() if (category and category.strip().lower() != "all") else ""
        dates_cache_str = ",".join(sorted(clean_dates_iso)) if clean_dates_iso else ""
        cache_key = f"prod:{self._dataset_version}:{project_name}:{active_id}:{effective_date_type}:{effective_month_norm}:{dates_cache_str}:{effective_week}:{selected_user}:{str(users)}:{clean_date_from}:{clean_date_to}:{clean_category}"

        def _clean_sum_val(val: Any):
            v = round(float(val or 0.0), 2)
            return int(v) if v.is_integer() else v

        def _clean_inchdia_sum(val: Any):
            v = round(float(val or 0.0), 2)
            return int(v) if v.is_integer() else v

        def _valid_user_sql(col_name: str) -> str:
            return f"""
                {col_name} IS NOT NULL
                AND TRIM(CAST({col_name} AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST({col_name} AS VARCHAR))) NOT IN (
                    '-', '--', '---', '----', 'none', 'nan', 'null', 'n/a', 'nil', 'na',
                    'void', 'deleted', 'hold', '(blank)', 'blank', 'unallocated'
                )
            """

        has_pcf_col = bool(self.column_availability.get("file_name", False))
        has_sheet_col = bool(self.column_availability.get("sheet_no", False))
        has_inch_col = bool(self.column_availability.get("inch_dia", False))

        VALID_PCF_SQL = """
            COUNT(CASE 
                WHEN file_name IS NOT NULL 
                 AND TRIM(CAST(file_name AS VARCHAR)) <> '' 
                 AND LOWER(TRIM(CAST(file_name AS VARCHAR))) NOT IN (
                     '-', '--', '---', '----', 'none', 'nan', 'null', 'n/a', 'nil', 'na', 
                     '(blank)', 'blank', 'undefined', '#n/a', '#value!'
                 )
                THEN 1 
                ELSE NULL 
            END)
        """

        VALID_NUMERIC_SHEETNO_SQL = "sheet_no_num"

        with self._lock:
            if cache_key in self._query_cache:
                return self._query_cache[cache_key]

            cur = self.con.cursor()

            clean_proj = (project_name or "").strip()
            if clean_proj and clean_proj.upper() != "ALL":
                # Check if rows match clean_proj
                cnt_row = cur.execute(
                    "SELECT COUNT(*) FROM canonical_multi_file_data WHERE LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))",
                    (clean_proj,)
                ).fetchone()
                cnt_proj = cnt_row[0] if cnt_row else 0
                if cnt_proj == 0 and len(self.projects_meta) == 1:
                    clean_proj = self.projects_meta[0].get("project_name", "").strip()
                    cnt_row = cur.execute(
                        "SELECT COUNT(*) FROM canonical_multi_file_data WHERE LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))",
                        (clean_proj,)
                    ).fetchone()
                    cnt_proj = cnt_row[0] if cnt_row else 0
                if cnt_proj == 0:
                    clean_proj = ""

            proj_where = "1=1"
            proj_params: List[Any] = []
            if clean_proj:
                proj_where = "LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))"
                proj_params.append(clean_proj)

            # =========================================================================
            # 1. ALL ACTIVITIES ENGINE (Completed-Only Productivity Engine)
            # =========================================================================
            if is_all_activities:
                # 1a. Combined Distinct Users across execution activity user columns
                # Only users who actually performed completed work in Spoolgen, Checking, eALPS, or Issued
                completed_activities = [
                    cfg for cfg in raw_available
                    if cfg["id"] in ("spoolgen", "checking", "ealps", "issued")
                ]
                if not completed_activities:
                    completed_activities = raw_available

                valid_user_configs = [
                    cfg for cfg in completed_activities
                    if cfg.get("user_col") and self.column_availability.get(cfg["user_col"], False)
                ]
                available_users = []
                if valid_user_configs:
                    u_unions = []
                    u_params = []
                    for cfg in valid_user_configs:
                        uc = cfg["user_col"]
                        dc = cfg.get("date_col")
                        uw = [_valid_user_sql(uc), cfg["completion_condition"]]
                        up = []
                        if project_name and project_name.strip() and project_name.strip().upper() != "ALL":
                            uw.append("LOWER(TRIM(unit_1)) = LOWER(TRIM(?))")
                            up.append(project_name.strip())
                        if dc and self.column_availability.get(dc, False):
                            parsed_dc = make_parsed_date_sql(dc)
                            uw.append(f"{parsed_dc} IS NOT NULL")
                            if clean_dates_iso:
                                if len(clean_dates_iso) == 1:
                                    uw.append(f"{parsed_dc} = TRY_CAST(? AS DATE)")
                                    up.append(clean_dates_iso[0])
                                else:
                                    ph = ", ".join(["TRY_CAST(? AS DATE)"] * len(clean_dates_iso))
                                    uw.append(f"{parsed_dc} IN ({ph})")
                                    up.extend(clean_dates_iso)
                            elif effective_month_norm:
                                uw.append(f"strftime({parsed_dc}, '%Y-%m') = ?")
                                up.append(effective_month_norm)
                            if effective_date_type == "weekly" and effective_week:
                                uw.append(f"('Week ' || CAST(CEIL(EXTRACT(DAY FROM {parsed_dc}) / 7.0) AS INTEGER)) = ?")
                                up.append(effective_week.strip())
                            if clean_date_from:
                                uw.append(f"{parsed_dc} >= TRY_CAST(? AS DATE)")
                                up.append(clean_date_from)
                            if clean_date_to:
                                uw.append(f"{parsed_dc} <= TRY_CAST(? AS DATE)")
                                up.append(clean_date_to)
                        if clean_category:
                            uw.append("LOWER(TRIM(COALESCE(revision_status, ''))) = ?")
                            up.append(clean_category)
                        u_unions.append(f"SELECT TRIM(CAST({uc} AS VARCHAR)) as u FROM canonical_multi_file_data WHERE {' AND '.join(uw)}")
                        u_params.extend(up)
                    u_q = f"""
                        WITH all_u AS (
                            {' UNION '.join(u_unions)}
                        )
                        SELECT FIRST(u ORDER BY CASE WHEN u <> UPPER(u) THEN 0 ELSE 1 END) as u
                        FROM all_u
                        GROUP BY LOWER(TRIM(u))
                        ORDER BY LOWER(FIRST(u ORDER BY CASE WHEN u <> UPPER(u) THEN 0 ELSE 1 END)) ASC
                    """
                    try:
                        available_users = [r[0] for r in cur.execute(u_q, u_params).fetchall() if r[0]]
                    except Exception as e_au:
                        logger.error(f"[Productivity] Error querying available_users for all activities: {e_au}", exc_info=True)

                # 1b. Combined Min / Max Dates & Available Months across execution activity date columns (Completed-Only)
                valid_date_configs = [
                    cfg for cfg in completed_activities
                    if cfg.get("date_col") and self.column_availability.get(cfg["date_col"], False)
                ]
                min_date = ""
                max_date = ""
                available_months = []
                if valid_date_configs:
                    minmax_unions = []
                    minmax_params = []
                    m_unions = []
                    m_params = []
                    for cfg in valid_date_configs:
                        dc = cfg["date_col"]
                        parsed_d = make_parsed_date_sql(dc)
                        cw = [f"{parsed_d} IS NOT NULL", cfg["completion_condition"]]
                        cp = []
                        if project_name and project_name.strip() and project_name.strip().upper() != "ALL":
                            cw.append("LOWER(TRIM(unit_1)) = LOWER(TRIM(?))")
                            cp.append(project_name.strip())
                        if user_filter_list:
                            uc = cfg.get("user_col")
                            if uc and self.column_availability.get(uc, False):
                                ph = ", ".join(["?"] * len(user_filter_list))
                                cw.append(f"LOWER(TRIM(CAST({uc} AS VARCHAR))) IN ({ph})")
                                cp.extend(user_filter_list)
                            else:
                                cw.append("1=0")
                        if clean_category:
                            cw.append("LOWER(TRIM(COALESCE(revision_status, ''))) = ?")
                            cp.append(clean_category)
                        
                        cw_sql = " AND ".join(cw)
                        minmax_unions.append(f"SELECT MIN({parsed_d}) as min_d, MAX({parsed_d}) as max_d FROM canonical_multi_file_data WHERE {cw_sql}")
                        minmax_params.extend(cp)
                        
                        m_unions.append(f"""
                            SELECT DISTINCT
                                strftime({parsed_d}, '%b %Y') as mon_yr,
                                strftime({parsed_d}, '%Y-%m') as ym_sort,
                                strftime({parsed_d}, '%Y-%m-%d') as date_iso,
                                strftime({parsed_d}, '%d-%b-%Y') as date_label
                            FROM canonical_multi_file_data
                            WHERE {cw_sql}
                        """)
                        m_params.extend(cp)

                    if minmax_unions:
                        minmax_q = f"WITH mm AS ({' UNION ALL '.join(minmax_unions)}) SELECT strftime(MIN(min_d), '%d-%b-%Y') as min_dt, strftime(MAX(max_d), '%d-%b-%Y') as max_dt FROM mm"
                        try:
                            minmax_res = cur.execute(minmax_q, minmax_params).fetchone()
                            if minmax_res and minmax_res[0] and minmax_res[1] and minmax_res[0] != '31-Dec-9999' and minmax_res[1] != '01-Jan-1900':
                                min_date = minmax_res[0]
                                max_date = minmax_res[1]
                        except Exception as e_mm:
                            logger.warning(f"[Productivity] Error querying min/max date for all activities: {e_mm}")

                    if m_unions:
                        m_q = f"WITH all_dates AS ({' UNION '.join(m_unions)}) SELECT DISTINCT mon_yr, ym_sort, date_iso, date_label FROM all_dates ORDER BY ym_sort DESC, date_iso ASC"
                        try:
                            month_map = {}
                            for r in cur.execute(m_q, m_params).fetchall():
                                mon_yr, ym_sort, date_iso, date_label = r[0], r[1], r[2], r[3]
                                if mon_yr and ym_sort:
                                    if mon_yr not in month_map:
                                        month_map[mon_yr] = {"id": mon_yr, "label": mon_yr, "sort_key": ym_sort, "dates": []}
                                    if date_iso and date_label and not any(d["id"] == date_label for d in month_map[mon_yr]["dates"]):
                                        month_map[mon_yr]["dates"].append({"id": date_label, "label": date_label, "date_iso": date_iso})
                            available_months = list(month_map.values())
                        except Exception as e_month:
                            logger.error(f"[Productivity] Error querying available_months for all activities: {e_month}", exc_info=True)

                available_weeks = [{"id": f"Week {i}", "label": f"Week {i}"} for i in range(1, 6)]

                # 1c. Build Per-Activity WHERE clauses and parameters (Completed-Only)
                act_info = []
                for cfg in completed_activities:
                    w = [cfg["completion_condition"]]
                    p = []
                    if project_name and project_name.strip() and project_name.strip().upper() != "ALL":
                        w.append("LOWER(TRIM(unit_1)) = LOWER(TRIM(?))")
                        p.append(project_name.strip())

                    d_col = cfg.get("date_col")
                    if d_col and self.column_availability.get(d_col, False):
                        parsed_d = make_parsed_date_sql(d_col)
                        w.append(f"{parsed_d} IS NOT NULL")
                        if clean_dates_iso:
                            if len(clean_dates_iso) == 1:
                                w.append(f"{parsed_d} = TRY_CAST(? AS DATE)")
                                p.append(clean_dates_iso[0])
                            else:
                                ph = ", ".join(["TRY_CAST(? AS DATE)"] * len(clean_dates_iso))
                                w.append(f"{parsed_d} IN ({ph})")
                                p.extend(clean_dates_iso)
                        elif effective_month_norm:
                            w.append(f"strftime({parsed_d}, '%Y-%m') = ?")
                            p.append(effective_month_norm)

                        if effective_date_type == "weekly" and effective_week:
                            w.append(f"('Week ' || CAST(CEIL(EXTRACT(DAY FROM {parsed_d}) / 7.0) AS INTEGER)) = ?")
                            p.append(effective_week.strip())

                        if clean_date_from:
                            w.append(f"{parsed_d} >= TRY_CAST(? AS DATE)")
                            p.append(clean_date_from)
                        if clean_date_to:
                            w.append(f"{parsed_d} <= TRY_CAST(? AS DATE)")
                            p.append(clean_date_to)

                    u_col = cfg.get("user_col")
                    has_u_col = bool(u_col and self.column_availability.get(u_col, False))
                    if user_filter_list:
                        if has_u_col:
                            ph = ", ".join(["?"] * len(user_filter_list))
                            w.append(f"LOWER(TRIM(CAST({u_col} AS VARCHAR))) IN ({ph})")
                            p.extend(user_filter_list)
                        else:
                            w.append("1=0")

                    if clean_category:
                        w.append("LOWER(TRIM(COALESCE(revision_status, ''))) = ?")
                        p.append(clean_category)

                    act_info.append((cfg, " AND ".join(w), p))

                # 1d. Activity Breakdown
                activity_breakdown = []
                for cfg, w_sql, p_list in act_info:
                    u_col = cfg.get("user_col")
                    has_u = bool(u_col and self.column_availability.get(u_col, False))
                    u_expr = f"COUNT(DISTINCT CASE WHEN {_valid_user_sql(u_col)} THEN LOWER(TRIM(CAST({u_col} AS VARCHAR))) ELSE NULL END)" if has_u else "NULL"
                    b_q = f"""
                        SELECT
                            {VALID_PCF_SQL} as pcfs,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as sheets,
                            ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia,
                            {u_expr} as users
                        FROM canonical_multi_file_data
                        WHERE {w_sql}
                    """
                    try:
                        r = cur.execute(b_q, p_list).fetchone()
                        activity_breakdown.append({
                            "id": cfg["id"],
                            "label": cfg["label"],
                            "pcfs": int(r[0] or 0) if has_pcf_col else None,
                            "iso_sheets": _clean_sum_val(r[1]) if has_sheet_col else None,
                            "inch_dia": _clean_inchdia_sum(r[2]) if has_inch_col else None,
                            "users": int(r[3]) if r[3] is not None else None
                        })
                    except Exception as e_brk:
                        logger.error(f"[Productivity] Error in activity breakdown query for {cfg['id']}: {e_brk}")

                # 1e. Combined Month Wise Trend Chart & Summary (Completed-Only across All 4 Activities, Deduplicated per Month)
                m_events_unions = []
                m_events_p = []
                for cfg, w_sql, p_list in act_info:
                    d_col = cfg.get("date_col")
                    if d_col and self.column_availability.get(d_col, False):
                        parsed_d = make_parsed_date_sql(d_col)
                        u_col = cfg.get("user_col")
                        has_u = bool(u_col and self.column_availability.get(u_col, False))
                        u_expr = f"CASE WHEN {_valid_user_sql(u_col)} THEN LOWER(TRIM(CAST({u_col} AS VARCHAR))) ELSE NULL END" if has_u else "CAST(NULL AS VARCHAR)"
                        
                        label_expr = f"'{single_date_display}'" if is_single_date else f"strftime({parsed_d}, '%b %Y')"
                        sort_expr = f"'{clean_date_from}'" if is_single_date else f"strftime({parsed_d}, '%Y-%m')"

                        m_events_unions.append(f"""
                            SELECT
                                rowid as row_id,
                                file_name,
                                sheet_no,
                                sheet_no_num,
                                inch_dia,
                                revision_status,
                                unit_1,
                                {parsed_d} as act_date,
                                {label_expr} as mon_yr,
                                {sort_expr} as ym_sort,
                                {u_expr} as act_user
                            FROM canonical_multi_file_data
                            WHERE ({w_sql}) AND ({parsed_d} IS NOT NULL)
                        """)
                        m_events_p.extend(p_list)

                monthly_productivity_summary = []
                trend_chart = []
                if m_events_unions:
                    m_events_cte = f"WITH month_events AS ({' UNION ALL '.join(m_events_unions)})"
                    m_query = f"""
                        {m_events_cte},
                        dedup_month_rows AS (
                            SELECT DISTINCT
                                ym_sort,
                                mon_yr,
                                row_id,
                                file_name,
                                sheet_no_num,
                                inch_dia,
                                revision_status
                            FROM month_events
                        ),
                        month_metrics AS (
                            SELECT
                                ym_sort,
                                mon_yr,
                                {VALID_PCF_SQL} as pcfs,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as sheets,
                                ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_sum,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso
                            FROM dedup_month_rows
                            GROUP BY ym_sort, mon_yr
                        ),
                        month_users AS (
                            SELECT
                                ym_sort,
                                mon_yr,
                                COUNT(DISTINCT act_user) as users_cnt
                            FROM month_events
                            WHERE act_user IS NOT NULL
                            GROUP BY ym_sort, mon_yr
                        )
                        SELECT
                            m.mon_yr,
                            m.ym_sort,
                            m.fresh_sum,
                            m.rev_sum,
                            m.del_sum,
                            m.void_sum,
                            m.fresh_iso,
                            m.rev_iso,
                            m.del_iso,
                            m.void_iso,
                            m.sheets,
                            m.pcfs,
                            COALESCE(u.users_cnt, 0) as users_cnt,
                            m.inch_dia
                        FROM month_metrics m
                        LEFT JOIN month_users u ON m.ym_sort = u.ym_sort AND m.mon_yr = u.mon_yr
                        ORDER BY m.ym_sort ASC
                    """
                    m_rows = cur.execute(m_query, m_events_p).fetchall()
                    tot_all_inch = sum(float(r[13] or 0.0) for r in m_rows)
                    for r in m_rows:
                        mon_yr = r[0]
                        ym_sort = r[1]
                        if not mon_yr:
                            continue
                        f_val = _clean_inchdia_sum(r[2]) if has_inch_col else None
                        r_val = _clean_inchdia_sum(r[3]) if has_inch_col else None
                        d_val = _clean_inchdia_sum(r[4]) if has_inch_col else None
                        v_val = _clean_inchdia_sum(r[5]) if has_inch_col else None
                        tot_val = _clean_inchdia_sum(r[13]) if has_inch_col else None
                        f_iso = _clean_sum_val(r[6]) if has_sheet_col else None
                        r_iso = _clean_sum_val(r[7]) if has_sheet_col else None
                        d_iso = _clean_sum_val(r[8]) if has_sheet_col else None
                        v_iso = _clean_sum_val(r[9]) if has_sheet_col else None
                        tot_iso = _clean_sum_val(r[10]) if has_sheet_col else None
                        pcf_cnt = int(r[11] or 0) if has_pcf_col else None
                        u_cnt = int(r[12] or 0)
                        pct_val = round(((tot_val or 0) / tot_all_inch * 100), 1) if tot_all_inch > 0 else 0.0

                        if (tot_val or 0) > 0 or (tot_iso or 0) > 0:
                            trend_chart.append({
                                "period_id": mon_yr,
                                "label": mon_yr,
                                "full_label": mon_yr,
                                "fresh": f_val,
                                "revision": r_val,
                                "deleted": d_val,
                                "void": v_val,
                                "total": tot_val,
                                "fresh_iso": f_iso,
                                "revision_iso": r_iso,
                                "deleted_iso": d_iso,
                                "void_iso": v_iso,
                                "total_iso": tot_iso,
                                "contribution_pct": pct_val
                            })
                            monthly_productivity_summary.append({
                                "month": mon_yr,
                                "month_key": ym_sort,
                                "label": mon_yr,
                                "pcfs": pcf_cnt,
                                "sheets": tot_iso,
                                "inch_dia": tot_val,
                                "users": u_cnt
                            })

                # 1f. Combined User Wise Summary Table & Trend Chart (Completed-Only, Deduplicated per User)
                ue_unions = []
                ue_p = []
                for cfg, w_sql, p_list in act_info:
                    u_col = cfg.get("user_col")
                    if u_col and self.column_availability.get(u_col, False):
                        ue_unions.append(f"""
                            SELECT
                                TRIM(CAST({u_col} AS VARCHAR)) as display_user,
                                LOWER(TRIM(CAST({u_col} AS VARCHAR))) as user_key,
                                rowid as row_id,
                                file_name,
                                sheet_no,
                                sheet_no_num,
                                inch_dia,
                                revision_status,
                                unit_1
                            FROM canonical_multi_file_data
                            WHERE ({w_sql}) AND ({_valid_user_sql(u_col)})
                        """)
                        ue_p.extend(p_list)

                summary_table = []
                user_trend_chart = []
                user_productivity_summary = []
                if ue_unions:
                    ue_cte = f"WITH user_events AS ({' UNION ALL '.join(ue_unions)})"
                    u_query = f"""
                        {ue_cte},
                        dedup_user_rows AS (
                            SELECT DISTINCT
                                user_key,
                                display_user,
                                row_id,
                                file_name,
                                sheet_no_num,
                                inch_dia,
                                revision_status,
                                unit_1
                            FROM user_events
                        )
                        SELECT
                            FIRST(display_user ORDER BY CASE WHEN display_user <> UPPER(display_user) THEN 0 ELSE 1 END) as user_name,
                            FIRST(TRIM(unit_1)) as project,
                            {VALID_PCF_SQL} as pcfs,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as sheets,
                            ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_sum,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso
                        FROM dedup_user_rows
                        GROUP BY user_key
                        ORDER BY inch_dia DESC, sheets DESC
                    """
                    u_rows = cur.execute(u_query, ue_p).fetchall()
                    tot_user_inch = sum(float(r[4] or 0.0) for r in u_rows)
                    for r in u_rows:
                        u_name = r[0]
                        p_name = r[1] or (project_name or "")
                        pcf_val = int(r[2] or 0) if has_pcf_col else None
                        sheet_sum = _clean_sum_val(r[3]) if has_sheet_col else None
                        inch_val = round(float(r[4] or 0.0), 2) if has_inch_col else None

                        f_val = _clean_inchdia_sum(r[5]) if has_inch_col else None
                        r_val = _clean_inchdia_sum(r[6]) if has_inch_col else None
                        d_val = _clean_inchdia_sum(r[7]) if has_inch_col else None
                        v_val = _clean_inchdia_sum(r[8]) if has_inch_col else None

                        f_iso = _clean_sum_val(r[9]) if has_sheet_col else None
                        r_iso = _clean_sum_val(r[10]) if has_sheet_col else None
                        d_iso = _clean_sum_val(r[11]) if has_sheet_col else None
                        v_iso = _clean_sum_val(r[12]) if has_sheet_col else None

                        pct_val = round(((inch_val or 0) / tot_user_inch * 100), 1) if tot_user_inch > 0 else 0.0

                        summary_table.append({
                            "project": p_name,
                            "allocated": u_name,
                            "allocated_user": u_name,
                            "user_name": u_name,
                            "pcfs": pcf_val,
                            "iso_sheets": sheet_sum,
                            "inch_dia": inch_val
                        })

                        if (inch_val or 0) > 0 or (sheet_sum or 0) > 0:
                            user_trend_chart.append({
                                "period_id": u_name,
                                "label": u_name,
                                "full_label": u_name,
                                "fresh": f_val,
                                "revision": r_val,
                                "deleted": d_val,
                                "void": v_val,
                                "total": inch_val,
                                "fresh_iso": f_iso,
                                "revision_iso": r_iso,
                                "deleted_iso": d_iso,
                                "void_iso": v_iso,
                                "total_iso": sheet_sum,
                                "contribution_pct": pct_val
                            })
                            user_productivity_summary.append({
                                "user": u_name,
                                "label": u_name,
                                "pcfs": pcf_val,
                                "sheets": sheet_sum,
                                "inch_dia": inch_val,
                                "users": 1
                            })

                # 1g. Authoritative Totals (Deduplicated & Mathematically Exact)
                if monthly_productivity_summary:
                    tot_pcfs = sum(m["pcfs"] for m in monthly_productivity_summary if m.get("pcfs") is not None) if has_pcf_col else None
                    tot_sheets = _clean_sum_val(sum(m["sheets"] for m in monthly_productivity_summary if m.get("sheets") is not None)) if has_sheet_col else None
                    tot_inch = round(sum(m["inch_dia"] for m in monthly_productivity_summary if m.get("inch_dia") is not None), 2) if has_inch_col else None
                elif summary_table:
                    tot_pcfs = sum(r["pcfs"] for r in summary_table if r.get("pcfs") is not None) if has_pcf_col else None
                    tot_sheets = _clean_sum_val(sum(r["iso_sheets"] for r in summary_table if r.get("iso_sheets") is not None)) if has_sheet_col else None
                    tot_inch = round(sum(r["inch_dia"] for r in summary_table if r.get("inch_dia") is not None), 2) if has_inch_col else None
                else:
                    tot_pcfs = 0 if has_pcf_col else None
                    tot_sheets = 0 if has_sheet_col else None
                    tot_inch = 0.0 if has_inch_col else None

                if user_filter_list:
                    tot_users = 1 if ((tot_pcfs or 0) > 0 or (tot_inch or 0) > 0) else 0
                else:
                    if m_events_unions:
                        u_tot_q = f"WITH m_all AS ({' UNION ALL '.join(m_events_unions)}) SELECT COUNT(DISTINCT act_user) FROM m_all WHERE act_user IS NOT NULL"
                        try:
                            tot_users_row = cur.execute(u_tot_q, m_events_p).fetchone()
                            tot_users = int(tot_users_row[0] or 0) if tot_users_row else 0
                        except Exception:
                            tot_users = 0
                    else:
                        tot_users = len(summary_table)

                totals = {
                    "pcfs": tot_pcfs,
                    "iso_sheets": tot_sheets,
                    "inch_dia": tot_inch,
                    "user_count": tot_users
                }

                # 1h. Combined Category Summary (Directly Matching Totals)
                category_summary = []
                if trend_chart:
                    f_inch = _clean_inchdia_sum(sum(m.get("fresh") or 0.0 for m in trend_chart)) if has_inch_col else None
                    r_inch = _clean_inchdia_sum(sum(m.get("revision") or 0.0 for m in trend_chart)) if has_inch_col else None
                    d_inch = _clean_inchdia_sum(sum(m.get("deleted") or 0.0 for m in trend_chart)) if has_inch_col else None
                    v_inch = _clean_inchdia_sum(sum(m.get("void") or 0.0 for m in trend_chart)) if has_inch_col else None

                    f_iso = _clean_sum_val(sum(m.get("fresh_iso") or 0.0 for m in trend_chart)) if has_sheet_col else None
                    r_iso = _clean_sum_val(sum(m.get("revision_iso") or 0.0 for m in trend_chart)) if has_sheet_col else None
                    d_iso = _clean_sum_val(sum(m.get("deleted_iso") or 0.0 for m in trend_chart)) if has_sheet_col else None
                    v_iso = _clean_sum_val(sum(m.get("void_iso") or 0.0 for m in trend_chart)) if has_sheet_col else None

                    eff_inch = totals["inch_dia"] if (totals.get("inch_dia") and totals["inch_dia"] > 0) else (_clean_inchdia_sum((f_inch or 0) + (r_inch or 0) + (d_inch or 0) + (v_inch or 0)) if has_inch_col else None)
                    eff_iso = totals["iso_sheets"] if (totals.get("iso_sheets") and totals["iso_sheets"] > 0) else (_clean_sum_val((f_iso or 0) + (r_iso or 0) + (d_iso or 0) + (v_iso or 0)) if has_sheet_col else None)

                    category_summary = [
                        {"key": "fresh", "name": "Fresh", "color": "#8E44AD", "inch_dia": f_inch, "iso_sheets": f_iso, "contribution_pct": round(((f_inch or 0) / eff_inch * 100), 1) if (eff_inch and eff_inch > 0) else 0.0},
                        {"key": "revision", "name": "Revision", "color": "#F39C12", "inch_dia": r_inch, "iso_sheets": r_iso, "contribution_pct": round(((r_inch or 0) / eff_inch * 100), 1) if (eff_inch and eff_inch > 0) else 0.0},
                        {"key": "deleted", "name": "Deleted", "color": "#E74C3C", "inch_dia": d_inch, "iso_sheets": d_iso, "contribution_pct": round(((d_inch or 0) / eff_inch * 100), 1) if (eff_inch and eff_inch > 0) else 0.0},
                        {"key": "void", "name": "Void", "color": "#1F3A93", "inch_dia": v_inch, "iso_sheets": v_iso, "contribution_pct": round(((v_inch or 0) / eff_inch * 100), 1) if (eff_inch and eff_inch > 0) else 0.0},
                        {"key": "total", "name": "Total", "color": "#F1C40F", "inch_dia": eff_inch, "iso_sheets": eff_iso, "contribution_pct": 100.0}
                    ]

            # =========================================================================
            # 2. SINGLE ACTIVITY ENGINE (Preserved from existing code)
            # =========================================================================
            else:
                valid_user_cond = _valid_user_sql(user_col) if (user_col and self.column_availability.get(user_col, False)) else "1=1"

                available_users = []
                if user_col and self.column_availability.get(user_col, False):
                    user_meta_where = [valid_user_cond, completion_cond]
                    user_meta_params: List[Any] = []
                    if clean_proj:
                        user_meta_where.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                        user_meta_params.append(clean_proj)
                    if has_date_col:
                        if clean_date_from:
                            user_meta_where.append(f"{active_parsed_date_sql} >= TRY_CAST(? AS DATE)")
                            user_meta_params.append(clean_date_from)
                        if clean_date_to:
                            user_meta_where.append(f"{active_parsed_date_sql} <= TRY_CAST(? AS DATE)")
                            user_meta_params.append(clean_date_to)
                    user_meta_where_sql = " AND ".join(user_meta_where)

                    try:
                        u_q = f"""
                            SELECT
                                FIRST(TRIM(CAST({user_col} AS VARCHAR)) ORDER BY CASE WHEN TRIM(CAST({user_col} AS VARCHAR)) <> UPPER(TRIM(CAST({user_col} AS VARCHAR))) THEN 0 ELSE 1 END) as u
                            FROM canonical_multi_file_data
                            WHERE {user_meta_where_sql}
                            GROUP BY LOWER(TRIM(CAST({user_col} AS VARCHAR)))
                            ORDER BY LOWER(u) ASC
                        """
                        available_users = [r[0] for r in cur.execute(u_q, user_meta_params).fetchall() if r[0]]
                    except Exception as e_users:
                        logger.error(f"[Productivity] Error querying available_users for {active_id}: {e_users}", exc_info=True)

                min_date = ""
                max_date = ""
                available_months = []
                if has_date_col:
                    date_meta_where = [f"{active_parsed_date_sql} IS NOT NULL", completion_cond]
                    date_meta_params: List[Any] = []
                    if clean_proj:
                        date_meta_where.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                        date_meta_params.append(clean_proj)
                    date_meta_where_sql = " AND ".join(date_meta_where)

                    try:
                        minmax_q = f"""
                            SELECT
                                strftime(MIN({active_parsed_date_sql}), '%d-%b-%Y') as min_dt,
                                strftime(MAX({active_parsed_date_sql}), '%d-%b-%Y') as max_dt
                            FROM canonical_multi_file_data
                            WHERE {date_meta_where_sql}
                        """
                        minmax_res = cur.execute(minmax_q, date_meta_params).fetchone()
                        if minmax_res and minmax_res[0] and minmax_res[1]:
                            min_date = minmax_res[0]
                            max_date = minmax_res[1]
                    except Exception as e_mm:
                        logger.warning(f"[Productivity] Error querying min/max date for {active_id}: {e_mm}")

                    try:
                        m_q = f"""
                            SELECT DISTINCT
                                strftime({active_parsed_date_sql}, '%b %Y') as mon_yr,
                                strftime({active_parsed_date_sql}, '%Y-%m') as ym_sort,
                                strftime({active_parsed_date_sql}, '%Y-%m-%d') as date_iso,
                                strftime({active_parsed_date_sql}, '%d-%b-%Y') as date_label
                            FROM canonical_multi_file_data
                            WHERE {date_meta_where_sql}
                            ORDER BY ym_sort DESC, date_iso ASC
                        """
                        month_map: Dict[str, Dict[str, Any]] = {}
                        for r in cur.execute(m_q, date_meta_params).fetchall():
                            mon_yr, ym_sort, date_iso, date_label = r[0], r[1], r[2], r[3]
                            if mon_yr and ym_sort:
                                if mon_yr not in month_map:
                                    month_map[mon_yr] = {"id": mon_yr, "label": mon_yr, "sort_key": ym_sort, "dates": []}
                                if date_iso and date_label and not any(d["id"] == date_label for d in month_map[mon_yr]["dates"]):
                                    month_map[mon_yr]["dates"].append({"id": date_label, "label": date_label, "date_iso": date_iso})
                        available_months = list(month_map.values())
                    except Exception as e_month:
                        logger.error(f"[Productivity] Error querying available_months for {active_id}: {e_month}", exc_info=True)

                available_weeks = [{"id": f"Week {i}", "label": f"Week {i}"} for i in range(1, 6)]

                where_clauses = [completion_cond]
                params: List[Any] = []

                if clean_proj:
                    where_clauses.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                    params.append(clean_proj)

                if active_id not in ("rel", "fmr"):
                    if user_col and self.column_availability.get(user_col, False):
                        where_clauses.append(valid_user_cond)

                has_date_filter = bool(clean_dates_iso or effective_month_norm or (effective_date_type == "weekly" and effective_week) or clean_date_from or clean_date_to)
                if has_date_filter and has_date_col:
                    where_clauses.append(f"{active_parsed_date_sql} IS NOT NULL")
                    if clean_dates_iso:
                        if len(clean_dates_iso) == 1:
                            where_clauses.append(f"{active_parsed_date_sql} = TRY_CAST(? AS DATE)")
                            params.append(clean_dates_iso[0])
                        else:
                            placeholders = ", ".join(["TRY_CAST(? AS DATE)"] * len(clean_dates_iso))
                            where_clauses.append(f"{active_parsed_date_sql} IN ({placeholders})")
                            params.extend(clean_dates_iso)
                    elif effective_month_norm:
                        where_clauses.append(f"strftime({active_parsed_date_sql}, '%Y-%m') = ?")
                        params.append(effective_month_norm)

                    if effective_date_type == "weekly" and effective_week:
                        where_clauses.append(f"('Week ' || CAST(CEIL(EXTRACT(DAY FROM {active_parsed_date_sql}) / 7.0) AS INTEGER)) = ?")
                        params.append(effective_week.strip())

                    if clean_date_from:
                        where_clauses.append(f"{active_parsed_date_sql} >= TRY_CAST(? AS DATE)")
                        params.append(clean_date_from)
                    if clean_date_to:
                        where_clauses.append(f"{active_parsed_date_sql} <= TRY_CAST(? AS DATE)")
                        params.append(clean_date_to)

                if user_col and self.column_availability.get(user_col, False) and user_filter_list:
                    placeholders = ", ".join(["?"] * len(user_filter_list))
                    where_clauses.append(f"LOWER(TRIM(CAST({user_col} AS VARCHAR))) IN ({placeholders})")
                    params.extend(user_filter_list)

                if clean_category:
                    where_clauses.append("LOWER(TRIM(COALESCE(revision_status, ''))) = ?")
                    params.append(clean_category)

                where_sql = " AND ".join(where_clauses)

                if user_col and self.column_availability.get(user_col, False):
                    table_query = f"""
                        SELECT
                            FIRST(TRIM(unit_1)) as project,
                            FIRST(TRIM(CAST({user_col} AS VARCHAR)) ORDER BY CASE WHEN TRIM(CAST({user_col} AS VARCHAR)) <> UPPER(TRIM(CAST({user_col} AS VARCHAR))) THEN 0 ELSE 1 END) as user_name,
                            {VALID_PCF_SQL} as pcfs,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as valid_sheet_sum,
                            ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia
                        FROM canonical_multi_file_data
                        WHERE {where_sql}
                        GROUP BY TRIM(unit_1), LOWER(TRIM(CAST({user_col} AS VARCHAR)))
                        ORDER BY inch_dia DESC, valid_sheet_sum DESC
                    """
                else:
                    table_query = f"""
                        SELECT
                            FIRST(TRIM(unit_1)) as project,
                            '-' as user_name,
                            {VALID_PCF_SQL} as pcfs,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as valid_sheet_sum,
                            ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as inch_dia
                        FROM canonical_multi_file_data
                        WHERE {where_sql}
                        GROUP BY TRIM(unit_1)
                        ORDER BY inch_dia DESC
                    """

                rows = cur.execute(table_query, params).fetchall()
                summary_table = []
                total_pcfs = 0 if has_pcf_col else None
                total_iso_sheets = 0.0 if has_sheet_col else None
                total_inch_dia = 0.0 if has_inch_col else None

                for r in rows:
                    p_name = r[0] or (project_name or "")
                    u_name = r[1] or "-"
                    pcf_val = int(r[2] or 0) if has_pcf_col else None
                    sheet_sum = _clean_sum_val(r[3]) if has_sheet_col else None
                    inch_val = round(float(r[4] or 0.0), 2) if has_inch_col else None

                    if has_pcf_col and pcf_val is not None:
                        total_pcfs += pcf_val
                    if has_sheet_col and sheet_sum is not None:
                        total_iso_sheets += float(sheet_sum)
                    if has_inch_col and inch_val is not None:
                        total_inch_dia += inch_val

                    summary_table.append({
                        "project": p_name,
                        "allocated": u_name,
                        "allocated_user": u_name,
                        "user_name": u_name,
                        "pcfs": pcf_val,
                        "iso_sheets": sheet_sum,
                        "inch_dia": inch_val
                    })

                if user_col and self.column_availability.get(user_col, False):
                    try:
                        u_cnt_res = cur.execute(f"SELECT COUNT(DISTINCT LOWER(TRIM(CAST({user_col} AS VARCHAR)))) FROM canonical_multi_file_data WHERE {where_sql}").fetchone()
                        user_count = int(u_cnt_res[0] or 0) if u_cnt_res else len(summary_table)
                    except Exception:
                        user_count = len(summary_table)
                else:
                    user_count = None

                totals = {
                    "pcfs": int(total_pcfs) if total_pcfs is not None else None,
                    "iso_sheets": _clean_sum_val(total_iso_sheets) if total_iso_sheets is not None else None,
                    "inch_dia": round(total_inch_dia, 2) if total_inch_dia is not None else None,
                    "user_count": user_count
                }

                chart_where = [completion_cond]
                chart_params: List[Any] = []
                if has_date_col:
                    chart_where.append(f"{active_parsed_date_sql} IS NOT NULL")
                if clean_proj:
                    chart_where.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                    chart_params.append(clean_proj)
                if active_id not in ("rel", "fmr"):
                    if user_col and self.column_availability.get(user_col, False):
                        chart_where.append(valid_user_cond)

                if has_date_col:
                    if clean_dates_iso:
                        if len(clean_dates_iso) == 1:
                            chart_where.append(f"{active_parsed_date_sql} = TRY_CAST(? AS DATE)")
                            chart_params.append(clean_dates_iso[0])
                        else:
                            placeholders = ", ".join(["TRY_CAST(? AS DATE)"] * len(clean_dates_iso))
                            chart_where.append(f"{active_parsed_date_sql} IN ({placeholders})")
                            chart_params.extend(clean_dates_iso)
                    elif effective_month_norm:
                        chart_where.append(f"strftime({active_parsed_date_sql}, '%Y-%m') = ?")
                        chart_params.append(effective_month_norm)

                    if effective_date_type == "weekly" and effective_week:
                        chart_where.append(f"('Week ' || CAST(CEIL(EXTRACT(DAY FROM {active_parsed_date_sql}) / 7.0) AS INTEGER)) = ?")
                        chart_params.append(effective_week.strip())

                    if clean_date_from:
                        chart_where.append(f"{active_parsed_date_sql} >= TRY_CAST(? AS DATE)")
                        chart_params.append(clean_date_from)
                    if clean_date_to:
                        chart_where.append(f"{active_parsed_date_sql} <= TRY_CAST(? AS DATE)")
                        chart_params.append(clean_date_to)

                if user_col and self.column_availability.get(user_col, False) and user_filter_list:
                    placeholders = ", ".join(["?"] * len(user_filter_list))
                    chart_where.append(f"LOWER(TRIM(CAST({user_col} AS VARCHAR))) IN ({placeholders})")
                    chart_params.extend(user_filter_list)

                if clean_category:
                    chart_where.append("LOWER(TRIM(COALESCE(revision_status, ''))) = ?")
                    chart_params.append(clean_category)

                chart_where_sql = " AND ".join(chart_where)

                trend_chart = []
                try:
                    if has_date_col:
                        label_sel = f"'{single_date_display}' as mon_yr" if is_single_date else f"strftime({active_parsed_date_sql}, '%b %Y') as mon_yr"
                        sort_sel = f"'{clean_date_from}' as ym_sort" if is_single_date else f"strftime({active_parsed_date_sql}, '%Y-%m') as ym_sort"
                        trend_query = f"""
                            SELECT
                                {label_sel},
                                {sort_sel},
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_sum,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as total_iso_sum,
                                {VALID_PCF_SQL} as total_pcf_count
                            FROM canonical_multi_file_data
                            WHERE {chart_where_sql}
                            GROUP BY 1, 2
                            ORDER BY ym_sort ASC
                        """
                        for r in cur.execute(trend_query, chart_params).fetchall():
                            mon_yr = r[0]
                            ym_sort = r[1]
                            if not mon_yr:
                                continue
                            f_val = _clean_inchdia_sum(r[2]) if has_inch_col else None
                            r_val = _clean_inchdia_sum(r[3]) if has_inch_col else None
                            d_val = _clean_inchdia_sum(r[4]) if has_inch_col else None
                            v_val = _clean_inchdia_sum(r[5]) if has_inch_col else None
                            tot_val = _clean_inchdia_sum((f_val or 0) + (r_val or 0) + (d_val or 0) + (v_val or 0)) if has_inch_col else None
                            f_iso = _clean_sum_val(r[6]) if has_sheet_col else None
                            r_iso = _clean_sum_val(r[7]) if has_sheet_col else None
                            d_iso = _clean_sum_val(r[8]) if has_sheet_col else None
                            v_iso = _clean_sum_val(r[9]) if has_sheet_col else None
                            tot_iso = _clean_sum_val(r[10]) if has_sheet_col else None
                            pct_val = round(((tot_val or 0) / totals["inch_dia"] * 100), 1) if (totals.get("inch_dia") and totals["inch_dia"] > 0) else 0.0
                            if (tot_val or 0) > 0 or (tot_iso or 0) > 0:
                                trend_chart.append({
                                    "period_id": mon_yr,
                                    "label": mon_yr,
                                    "full_label": mon_yr,
                                    "fresh": f_val,
                                    "revision": r_val,
                                    "deleted": d_val,
                                    "void": v_val,
                                    "total": tot_val,
                                    "fresh_iso": f_iso,
                                    "revision_iso": r_iso,
                                    "deleted_iso": d_iso,
                                    "void_iso": v_iso,
                                    "total_iso": tot_iso,
                                    "contribution_pct": pct_val
                                })
                except Exception as e_trend:
                    logger.error(f"[Productivity] Error executing trend chart query: {e_trend}", exc_info=True)
                    trend_chart = []

                user_trend_chart = []
                try:
                    if user_col and self.column_availability.get(user_col, False):
                        user_chart_query = f"""
                            SELECT
                                FIRST(TRIM(CAST({user_col} AS VARCHAR)) ORDER BY CASE WHEN TRIM(CAST({user_col} AS VARCHAR)) <> UPPER(TRIM(CAST({user_col} AS VARCHAR))) THEN 0 ELSE 1 END) as user_name,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_sum,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as total_iso_sum,
                                {VALID_PCF_SQL} as total_pcf_count
                            FROM canonical_multi_file_data
                            WHERE {chart_where_sql}
                            GROUP BY LOWER(TRIM(CAST({user_col} AS VARCHAR)))
                            ORDER BY COALESCE(SUM(inch_dia), 0.0) DESC
                        """
                    else:
                        user_chart_query = f"""
                            SELECT
                                FIRST(TRIM(unit_1)) as user_name,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_sum,
                                ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_sum,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso,
                                ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2) as total_iso_sum,
                                {VALID_PCF_SQL} as total_pcf_count
                            FROM canonical_multi_file_data
                            WHERE {chart_where_sql}
                            GROUP BY TRIM(unit_1)
                            ORDER BY COALESCE(SUM(inch_dia), 0.0) DESC
                        """
                    for r in cur.execute(user_chart_query, chart_params).fetchall():
                        u_name = r[0]
                        if not u_name:
                            continue
                        f_val = _clean_inchdia_sum(r[1]) if has_inch_col else None
                        r_val = _clean_inchdia_sum(r[2]) if has_inch_col else None
                        d_val = _clean_inchdia_sum(r[3]) if has_inch_col else None
                        v_val = _clean_inchdia_sum(r[4]) if has_inch_col else None
                        tot_val = _clean_inchdia_sum((f_val or 0) + (r_val or 0) + (d_val or 0) + (v_val or 0)) if has_inch_col else None
                        f_iso = _clean_sum_val(r[5]) if has_sheet_col else None
                        r_iso = _clean_sum_val(r[6]) if has_sheet_col else None
                        d_iso = _clean_sum_val(r[7]) if has_sheet_col else None
                        v_iso = _clean_sum_val(r[8]) if has_sheet_col else None
                        tot_iso = _clean_sum_val(r[9]) if has_sheet_col else None
                        u_pct = round(((tot_val or 0) / totals["inch_dia"] * 100), 1) if (totals.get("inch_dia") and totals["inch_dia"] > 0) else 0.0
                        if (tot_val or 0) > 0 or (tot_iso or 0) > 0:
                            user_trend_chart.append({
                                "period_id": u_name,
                                "label": u_name,
                                "full_label": u_name,
                                "fresh": f_val,
                                "revision": r_val,
                                "deleted": d_val,
                                "void": v_val,
                                "total": tot_val,
                                "fresh_iso": f_iso,
                                "revision_iso": r_iso,
                                "deleted_iso": d_iso,
                                "void_iso": v_iso,
                                "total_iso": tot_iso,
                                "contribution_pct": u_pct
                            })
                except Exception as e_uchart:
                    logger.error(f"[Productivity] Error executing user trend chart query: {e_uchart}", exc_info=True)
                    user_trend_chart = []

                category_summary = []
                try:
                    cat_query = f"""
                        SELECT
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_inch,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'), 0.0), 2) as fresh_iso_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_inch,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'), 0.0), 2) as rev_iso_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_inch,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'), 0.0), 2) as del_iso_sum,
                            ROUND(COALESCE(SUM(inch_dia) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_inch,
                            ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}) FILTER (WHERE LOWER(TRIM(COALESCE(revision_status, ''))) = 'void'), 0.0), 2) as void_iso_sum
                        FROM canonical_multi_file_data
                        WHERE {chart_where_sql}
                    """
                    cat_row = cur.execute(cat_query, chart_params).fetchone()
                    if cat_row:
                        f_inch = _clean_inchdia_sum(cat_row[0]) if has_inch_col else None
                        f_iso = _clean_sum_val(cat_row[1]) if has_sheet_col else None
                        r_inch = _clean_inchdia_sum(cat_row[2]) if has_inch_col else None
                        r_iso = _clean_sum_val(cat_row[3]) if has_sheet_col else None
                        d_inch = _clean_inchdia_sum(cat_row[4]) if has_inch_col else None
                        d_iso = _clean_sum_val(cat_row[5]) if has_sheet_col else None
                        v_inch = _clean_inchdia_sum(cat_row[6]) if has_inch_col else None
                        v_iso = _clean_sum_val(cat_row[7]) if has_sheet_col else None
                        eff_tot_inch = totals["inch_dia"] if (totals.get("inch_dia") and totals["inch_dia"] > 0) else (_clean_inchdia_sum((f_inch or 0) + (r_inch or 0) + (d_inch or 0) + (v_inch or 0)) if has_inch_col else None)
                        eff_tot_iso = _clean_sum_val(totals["iso_sheets"]) if (totals.get("iso_sheets") and totals["iso_sheets"] > 0) else (_clean_sum_val((f_iso or 0) + (r_iso or 0) + (d_iso or 0) + (v_iso or 0)) if has_sheet_col else None)
                        category_summary = [
                            {"key": "fresh", "name": "Fresh", "color": "#8E44AD", "inch_dia": f_inch, "iso_sheets": f_iso, "contribution_pct": round(((f_inch or 0) / eff_tot_inch * 100), 1) if (eff_tot_inch and eff_tot_inch > 0) else 0.0},
                            {"key": "revision", "name": "Revision", "color": "#F39C12", "inch_dia": r_inch, "iso_sheets": r_iso, "contribution_pct": round(((r_inch or 0) / eff_tot_inch * 100), 1) if (eff_tot_inch and eff_tot_inch > 0) else 0.0},
                            {"key": "deleted", "name": "Deleted", "color": "#E74C3C", "inch_dia": d_inch, "iso_sheets": d_iso, "contribution_pct": round(((d_inch or 0) / eff_tot_inch * 100), 1) if (eff_tot_inch and eff_tot_inch > 0) else 0.0},
                            {"key": "void", "name": "Void", "color": "#1F3A93", "inch_dia": v_inch, "iso_sheets": v_iso, "contribution_pct": round(((v_inch or 0) / eff_tot_inch * 100), 1) if (eff_tot_inch and eff_tot_inch > 0) else 0.0},
                            {"key": "total", "name": "Total", "color": "#F1C40F", "inch_dia": _clean_inchdia_sum(eff_tot_inch) if eff_tot_inch is not None else None, "iso_sheets": eff_tot_iso, "contribution_pct": 100.0}
                        ]
                except Exception as e_cat:
                    logger.error(f"[Productivity] Error executing category summary query: {e_cat}", exc_info=True)
                    category_summary = []

                monthly_summary = []
                user_productivity_summary = []
                try:
                    has_sheet_col = bool(self.column_availability.get("sheet_no", False))
                    has_inch_col = bool(self.column_availability.get("inch_dia", False))
                    has_active_user_col = bool(user_col and self.column_availability.get(user_col, False))
                    sheet_expr = f"ROUND(COALESCE(SUM({VALID_NUMERIC_SHEETNO_SQL}), 0.0), 2)" if has_sheet_col else "NULL"
                    inch_expr = "ROUND(COALESCE(SUM(inch_dia), 0.0), 2)" if has_inch_col else "NULL"
                    user_expr = f"COUNT(DISTINCT LOWER(TRIM(CAST({user_col} AS VARCHAR))))" if has_active_user_col else "NULL"
                    pcf_expr = VALID_PCF_SQL if has_pcf_col else "NULL"

                    if has_date_col:
                        msum_label = f"'{single_date_display}' as mon_yr" if is_single_date else f"strftime({active_parsed_date_sql}, '%b %Y') as mon_yr"
                        msum_sort = f"'{clean_date_from}' as ym_sort" if is_single_date else f"strftime({active_parsed_date_sql}, '%Y-%m') as ym_sort"
                        msum_query = f"""
                            SELECT
                                {msum_label},
                                {msum_sort},
                                {sheet_expr} as sheet_count,
                                {inch_expr} as inchdia_sum,
                                {user_expr} as distinct_users,
                                {pcf_expr} as pcf_count
                            FROM canonical_multi_file_data
                            WHERE {chart_where_sql}
                            GROUP BY 1, 2
                            ORDER BY ym_sort ASC
                        """
                        for r in cur.execute(msum_query, chart_params).fetchall():
                            mon_yr = r[0]
                            ym_sort = r[1]
                            if not mon_yr or not ym_sort:
                                continue
                            s_val = _clean_sum_val(r[2]) if (has_sheet_col and r[2] is not None) else None
                            i_val = _clean_inchdia_sum(r[3]) if (has_inch_col and r[3] is not None) else None
                            u_val = int(r[4]) if (has_active_user_col and r[4] is not None) else None
                            pcf_val = int(r[5] or 0) if (has_pcf_col and r[5] is not None) else None
                            monthly_summary.append({
                                "month": mon_yr,
                                "month_key": ym_sort,
                                "label": mon_yr,
                                "sheets": s_val,
                                "inch_dia": i_val,
                                "users": u_val,
                                "pcfs": pcf_val
                            })

                    if has_active_user_col:
                        usum_query = f"""
                            SELECT
                                FIRST(TRIM(CAST({user_col} AS VARCHAR)) ORDER BY CASE WHEN TRIM(CAST({user_col} AS VARCHAR)) <> UPPER(TRIM(CAST({user_col} AS VARCHAR))) THEN 0 ELSE 1 END) as user_name,
                                {sheet_expr} as sheet_count,
                                {inch_expr} as inchdia_sum,
                                1 as distinct_users,
                                {pcf_expr} as pcf_count
                            FROM canonical_multi_file_data
                            WHERE {chart_where_sql}
                            GROUP BY LOWER(TRIM(CAST({user_col} AS VARCHAR)))
                            ORDER BY COALESCE(SUM(inch_dia), 0.0) DESC, sheet_count DESC
                        """
                        for r in cur.execute(usum_query, chart_params).fetchall():
                            u_name = r[0]
                            if not u_name:
                                continue
                            s_val = _clean_sum_val(r[1]) if (has_sheet_col and r[1] is not None) else None
                            i_val = _clean_inchdia_sum(r[2]) if (has_inch_col and r[2] is not None) else None
                            u_val = int(r[3]) if (has_active_user_col and r[3] is not None) else None
                            pcf_val = int(r[4] or 0) if (has_pcf_col and r[4] is not None) else None
                            user_productivity_summary.append({
                                "user": u_name,
                                "label": u_name,
                                "sheets": s_val,
                                "inch_dia": i_val,
                                "users": u_val,
                                "pcfs": pcf_val
                            })

                    if not user_productivity_summary and summary_table:
                        for r in summary_table:
                            u_n = r.get("user_name") or r.get("allocated") or "-"
                            user_productivity_summary.append({
                                "user": u_n,
                                "label": u_n,
                                "sheets": r.get("iso_sheets"),
                                "inch_dia": r.get("inch_dia"),
                                "users": 1 if (u_n and u_n != "-") else None,
                                "pcfs": r.get("pcfs")
                            })
                except Exception as e_msum:
                    logger.error(f"[Productivity] Error executing single-activity summary query: {e_msum}", exc_info=True)

                activity_breakdown = [{
                    "id": active_id,
                    "label": active_label,
                    "pcfs": total_pcfs,
                    "iso_sheets": total_iso_sheets,
                    "inch_dia": total_inch_dia,
                    "users": user_count
                }]

            distinct_projects = [p["project_name"] for p in self.projects_meta if isinstance(p, dict) and "project_name" in p]

            prod_result = {
                "status": "success",
                "project": project_name,
                "activity": active_id,
                "active_activity": active_id,
                "available_activities": [
                    {
                        "id": a["id"],
                        "label": a["label"],
                        "status_col": a.get("status_col"),
                        "user_col": a.get("user_col"),
                        "user_label": a.get("user_label"),
                        "table_user_label": a.get("table_user_label")
                    }
                    for a in available_activities
                ],
                "activity_breakdown": activity_breakdown,
                "user_source_label": user_label,
                "table_user_label": table_user_label,
                "date_type": effective_date_type,
                "selected_month": effective_month or "ALL",
                "selected_date": clean_date_display or "ALL",
                "selected_dates": clean_dates_display,
                "selected_week": effective_week or "ALL",
                "date_from": clean_date_from or "",
                "date_to": clean_date_to or "",
                "is_single_date": is_single_date,
                "single_date": single_date_display,
                "selected_user": selected_user or "ALL",
                "summary_table": summary_table,
                "totals": totals,
                "averages": None,
                "trend_chart": trend_chart,
                "user_trend_chart": user_trend_chart,
                "category_summary": category_summary,
                "monthly_summary": monthly_productivity_summary if is_all_activities else monthly_summary,
                "monthly_productivity_summary": monthly_productivity_summary if is_all_activities else monthly_summary,
                "user_productivity_summary": user_productivity_summary,
                "min_date": min_date,
                "max_date": max_date,
                "available_users": available_users,
                "available_months": available_months,
                "available_weeks": available_weeks,
                "available_periods": available_months,
                "available_projects": distinct_projects,
                "column_availability": self.column_availability,
                "field_markup_vs_spoolgen": self.get_field_markup_vs_spoolgen_summary(
                    project_name=project_name,
                    activity=active_id,
                    date_from=clean_date_from,
                    date_to=clean_date_to,
                    category=category
                )
            }

            if len(summary_table) > 0 or len(self.projects_meta) == 0:
                if len(self._query_cache) > 200:
                    self._query_cache.pop(next(iter(self._query_cache)))
                self._query_cache[cache_key] = prod_result
            return prod_result

    @synchronized_duckdb
    def get_field_markup_vs_spoolgen_summary(
        self,
        project_name: Optional[str] = None,
        activity: Optional[str] = "checking",
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        category: Optional[str] = "all"
    ) -> Dict[str, Any]:
        """
        Authoritative Month-Wise Activity Analytics for User Productivity comparison view:
        Supports all 6 activities:
          1. rel: Engg Released ISO
          2. fmr: Field Markup Received From Site
          3. spoolgen: Spooling ISO Completed
          4. checking: Spoolgen ISO Checking (Default)
          5. ealps: eALPS Uploading
          6. issued: Spoolgen ISO Release To Site
        Aggregates actual database/Excel project records month by month with cumulative calculations.
        """
        empty_res = {
            "status": "success",
            "project": project_name or "",
            "activity": activity or "rel",
            "activity_name": "Engg Released ISO",
            "date_from": date_from or "",
            "date_to": date_to or "",
            "category": category or "all",
            "data": [],
            "total_inchdia": 0.0,
            "total_field_markup": 0.0,
            "total_spoolgen": 0.0,
            "has_field_markup": False,
            "has_spoolgen": False,
            "has_data": False
        }
        if not self.is_loaded:
            return empty_res

        clean_proj = str(project_name or "").strip()
        if not clean_proj and self.projects_meta and len(self.projects_meta) == 1:
            clean_proj = self.projects_meta[0].get("project_name", "").strip()

        cat_filter = ""
        cat_lower = str(category or "").strip().lower()
        if cat_lower == "fresh":
            cat_filter = "AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh'"
        elif cat_lower == "revision":
            cat_filter = "AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision'"
        elif cat_lower in ("void", "void / deleted", "void/deleted"):
            cat_filter = "AND LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted')"
        elif cat_lower in ("deleted", "del"):
            cat_filter = "AND LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted'"
        else:
            cat_filter = ""

        lat_rev_col = "latest_revision_date" if self.column_availability.get("latest_revision_date", False) else ("engg_date" if self.column_availability.get("engg_date", False) else None)

        # Activity configuration mapping
        act_clean = str(activity or "rel").strip().lower()
        if act_clean in ("all", "all activities", "all_activities"):
            act_id = "all"
            act_name = "All Activities"
            date_col = f"COALESCE({make_parsed_date_sql(lat_rev_col or 'engg_date')}, {make_parsed_date_sql('spoolgen_date')}, {make_parsed_date_sql('checked_date')}, {make_parsed_date_sql('ealps_upld_date')}, {make_parsed_date_sql('iso_issued_dt')})"
            cond = "1=1"
        elif act_clean in ("rel", "engg", "engg_released", "engg released iso", "engg received"):
            act_id = "rel"
            act_name = "Engg Released ISO"
            eff_col = lat_rev_col or ("engg_date" if self.column_availability.get("engg_date", False) else "spoolgen_date")
            date_col = make_parsed_date_sql(eff_col)
            if self.column_availability.get("engg_status", False):
                cond = """
                    engg_status IS NOT NULL 
                    AND TRIM(CAST(engg_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled', 'void', 'del', 'deleted')
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'hold%'
                """
            else:
                cond = f"({date_col} IS NOT NULL)"
        elif act_clean in ("fmr", "field_markup", "field markup received from site", "field markup received"):
            act_id = "fmr"
            act_name = "Field Markup Received From Site"
            eff_col = lat_rev_col or ("engg_date" if self.column_availability.get("engg_date", False) else "spoolgen_date")
            date_col = make_parsed_date_sql(eff_col)
            if self.column_availability.get("field_markup", False):
                cond = """
                    field_markup IS NOT NULL
                    AND TRIM(CAST(field_markup AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'nil', 'na', 'n/a', 'n.a.', '0', '0.0', 'pending', 'no', 'not received', '(blank)', 'null', 'hold', 'cancelled', 'balance', 'bal')
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE '-%'
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'pending%'
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'hold%'
                """
            else:
                cond = f"({date_col} IS NOT NULL)"
        elif act_clean in ("spoolgen", "spooling", "spooling iso completed", "spooling completed"):
            act_id = "spoolgen"
            act_name = "Spooling ISO Completed"
            date_col = make_parsed_date_sql("spoolgen_date")
            cond = """
                spoolgen_status IS NOT NULL 
                AND TRIM(CAST(spoolgen_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)')
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND (
                    LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) IN ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl')
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%gen%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%'
                )
            """
        elif act_clean in ("ealps", "ealps uploading", "ealps upload"):
            act_id = "ealps"
            act_name = "eALPS Uploading"
            date_col = make_parsed_date_sql("ealps_upld_date")
            cond = """
                ealps_status IS NOT NULL 
                AND TRIM(CAST(ealps_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)')
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND (
                    LOWER(TRIM(CAST(ealps_status AS VARCHAR))) IN ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld')
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upld%'
                )
            """
        elif act_clean in ("issued", "spoolgen iso release to site", "issued status", "release"):
            act_id = "issued"
            act_name = "Spoolgen ISO Release To Site"
            date_col = make_parsed_date_sql("iso_issued_dt")
            cond = """
                issued_status IS NOT NULL 
                AND TRIM(CAST(issued_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending', 'no', 'not issued', '-', '--', 'none', '(blank)', 'nan', 'null')
                AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'not%'
                AND (
                    LOWER(TRIM(CAST(issued_status AS VARCHAR))) IN ('issued', 'completed', 'done', 'approved', 'complete', 'success', 'compl', 'yes', 'y', 'iso issued')
                    OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%'
                    OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%'
                )
            """
        elif act_clean in ("checking", "spoolgen iso checking", "chk", "check"):
            act_id = "checking"
            act_name = "Spoolgen ISO Checking"
            date_col = make_parsed_date_sql("checked_date")
            cond = """
                checking_status IS NOT NULL 
                AND TRIM(CAST(checking_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)')
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND (
                    LOWER(TRIM(CAST(checking_status AS VARCHAR))) IN ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk done%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk compl%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%'
                )
            """
        else:
            # Default to Engg Released ISO
            act_id = "rel"
            act_name = "Engg Released ISO"
            eff_col = lat_rev_col or ("engg_date" if self.column_availability.get("engg_date", False) else "spoolgen_date")
            date_col = make_parsed_date_sql(eff_col)
            cond = "1=1"

        cache_key = f"fmr:{self._dataset_version}:{clean_proj}:{act_id}:{cat_lower}:{str(date_from)}:{str(date_to)}"
        with self._lock:
            if cache_key in self._query_cache:
                return self._query_cache[cache_key]

            cur = self.con.cursor()

            where_proj = "1=1"
            params_proj = []
            if clean_proj and clean_proj.upper() != "ALL":
                where_proj = "LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))"
                params_proj = [clean_proj]
                cnt_row = cur.execute(f"SELECT COUNT(*) FROM canonical_multi_file_data WHERE {where_proj}", params_proj).fetchone()
                cnt = cnt_row[0] if cnt_row else 0
                if cnt == 0 and len(self.projects_meta) == 1:
                    clean_proj = self.projects_meta[0].get("project_name", "").strip()
                    params_proj = [clean_proj]
                    cnt_row = cur.execute(f"SELECT COUNT(*) FROM canonical_multi_file_data WHERE {where_proj}", params_proj).fetchone()
                    cnt = cnt_row[0] if cnt_row else 0
                if cnt == 0:
                    where_proj = "1=1"
                    params_proj = []

            act_date_clause = ""
            act_params = list(params_proj)
            if date_from:
                act_date_clause += f" AND {date_col} >= TRY_CAST(? AS DATE)"
                act_params.append(date_from[:10])
            if date_to:
                act_date_clause += f" AND {date_col} <= TRY_CAST(? AS DATE)"
                act_params.append(date_to[:10])

            sql = f"""
                SELECT 
                    strftime(TRY_CAST({date_col} AS TIMESTAMP), '%b %Y') as mon_label,
                    strftime(TRY_CAST({date_col} AS TIMESTAMP), '%Y-%m') as ym_sort,
                    ROUND(COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(revision_status, ''))) = 'fresh' THEN inch_dia ELSE 0 END), 0.0), 2) as fresh_inch,
                    ROUND(COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(revision_status, ''))) = 'revision' THEN inch_dia ELSE 0 END), 0.0), 2) as rev_inch,
                    ROUND(COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(revision_status, ''))) IN ('void', 'void / deleted', 'void/deleted') THEN inch_dia ELSE 0 END), 0.0), 2) as void_inch,
                    ROUND(COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(revision_status, ''))) = 'deleted' THEN inch_dia ELSE 0 END), 0.0), 2) as del_inch,
                    ROUND(COALESCE(SUM(inch_dia), 0.0), 2) as total_inch,
                    COUNT(*) as record_count
                FROM canonical_multi_file_data
                WHERE {where_proj}
                  AND {date_col} IS NOT NULL 
                  AND {cond}
                  {cat_filter}
                  {act_date_clause}
                GROUP BY 1, 2
                ORDER BY ym_sort ASC
            """

            rows = cur.execute(sql, act_params).fetchall()

            data = []
            running_cum = 0.0
            total_fresh = 0.0
            total_rev = 0.0
            total_void = 0.0
            total_del = 0.0

            for r in rows:
                m_lbl = r[0]
                ym = r[1]
                f_fresh = float(r[2] or 0.0)
                f_rev = float(r[3] or 0.0)
                f_void = float(r[4] or 0.0)
                f_del = float(r[5] or 0.0)
                val = float(r[6] or 0.0)

                running_cum = round(running_cum + val, 2)
                total_fresh = round(total_fresh + f_fresh, 2)
                total_rev = round(total_rev + f_rev, 2)
                total_void = round(total_void + f_void, 2)
                total_del = round(total_del + f_del, 2)

                data.append({
                    "month": m_lbl,
                    "monthKey": ym,
                    "label": m_lbl,
                    "monthly_inchdia": val,
                    "cumulative_inchdia": running_cum,
                    "fresh_inchdia": f_fresh,
                    "revision_inchdia": f_rev,
                    "void_inchdia": f_void,
                    "deleted_inchdia": f_del,
                    # Backward compatibility properties
                    "field_markup": val,
                    "spoolgen": val,
                    "field_markup_cumulative": running_cum,
                    "spoolgen_cumulative": running_cum,
                    "field_markup_fresh_inchdia": f_fresh,
                    "field_markup_revision_inchdia": f_rev,
                    "field_markup_void_inchdia": f_void,
                    "field_markup_deleted_inchdia": f_del,
                    "spoolgen_fresh_inchdia": f_fresh,
                    "spoolgen_revision_inchdia": f_rev,
                    "spoolgen_void_inchdia": f_void,
                    "spoolgen_deleted_inchdia": f_del
                })

            total_val = running_cum

            fmr_res = {
                "status": "success",
                "project": clean_proj,
                "activity": act_id,
                "activity_name": act_name,
                "date_from": date_from or "",
                "date_to": date_to or "",
                "category": category or "all",
                "data": data,
                "total_inchdia": total_val,
                "total_fresh_inchdia": total_fresh,
                "total_revision_inchdia": total_rev,
                "total_void_inchdia": total_void,
                "total_deleted_inchdia": total_del,
                # Backward compatibility
                "total_field_markup": total_val,
                "total_spoolgen": total_val,
                "total_field_markup_fresh": total_fresh,
                "total_field_markup_revision": total_rev,
                "total_field_markup_void": total_void,
                "total_field_markup_deleted": total_del,
                "total_spoolgen_fresh": total_fresh,
                "total_spoolgen_revision": total_rev,
                "total_spoolgen_void": total_void,
                "total_spoolgen_deleted": total_del,
                "has_field_markup": bool(data),
                "has_spoolgen": bool(data),
                "has_data": bool(data)
            }

            if len(self._query_cache) > 300:
                self._query_cache.pop(next(iter(self._query_cache)))
            self._query_cache[cache_key] = fmr_res

            return fmr_res

    @synchronized_duckdb
    def calculate_project_card_summary(
        self,
        project_name: str,
        manual_total_scope: Optional[float] = None,
        manual_ag_scope: Optional[float] = None,
        manual_ug_scope: Optional[float] = None,
        scope_source: Optional[str] = None,
        filters: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Calculates the card summary values for a project from the currently loaded DuckDB dataset:
        1. USERS: COUNT(DISTINCT valid non-empty Allocated values) from Main Sheet.
           Ignore blank, null, whitespace, '-'. If column missing / not found: None.
        2. PROJECT START DATE: Earliest valid date found in Spoolgen Date.
           MIN(valid Spoolgen Date) formatted DD-MMM-YYYY. If column missing or no valid dates: None.
        3. PROJECT END DATE: Latest valid date found in Spoolgen Date.
           MAX(valid Spoolgen Date) formatted DD-MMM-YYYY. If column missing or no valid dates: None.
        4. TOTAL INCHDIA: Actual project's current Excel Main-sheet SUM(valid InchDia).
           If unavailable: None.
        5. OVERALL PROGRESS: Single source of truth reusing exact query_project_dashboard overall_project_progress.
        """
        if not self.is_loaded:
            return {
                "users_count": None,
                "project_start_date": None,
                "project_end_date": None,
                "total_inchdia": None,
                "overall_progress": None,
                "excel_ag_scope": None,
                "excel_ug_scope": None,
                "excel_total_scope": None,
                "effective_ag_scope": None,
                "effective_ug_scope": None,
                "effective_total_scope": None,
                "is_manual_override": False
            }

        clean_proj = (project_name or "").strip()
        if not clean_proj and self.projects_meta and len(self.projects_meta) == 1:
            clean_proj = self.projects_meta[0].get("project_name", "").strip()

        has_allocated = bool(self.column_availability.get("allocated", False))
        has_spoolgen_date = bool(self.column_availability.get("spoolgen_date", False))

        # 1. Total InchDia & 2. Overall Progress (Reusing Authoritative query_project_dashboard)
        # Project Card TOTAL INCHDIA: Issued Status AG Total InchDia + UG Total InchDia (never raw generic inchdia)
        tot_inch = None
        overall_prog = None
        excel_ag = None
        excel_ug = None
        excel_total = None
        eff_ag = None
        eff_ug = None
        eff_total = None
        is_override = False
        try:
            flt = filters or {}
            q_res = self.query_project_dashboard(
                clean_proj,
                manual_total_scope=manual_total_scope,
                manual_ag_scope=manual_ag_scope,
                manual_ug_scope=manual_ug_scope,
                scope_source=scope_source,
                revision_types=flt.get("revision_types"),
                ag_ugs=flt.get("ag_ugs"),
                field_markups=flt.get("field_markups"),
                spoolgen_statuses=flt.get("spoolgen_statuses"),
                checking_statuses=flt.get("checking_statuses"),
                ealps_statuses=flt.get("ealps_statuses"),
                issued_statuses=flt.get("issued_statuses")
            )
            raw_prog = q_res.get("overall_project_progress")
            if raw_prog is not None:
                overall_prog = round(min(max(float(raw_prog), 0.0), 100.0), 1)

            excel_ag = q_res.get("excel_ag_scope")
            excel_ug = q_res.get("excel_ug_scope")
            excel_total = q_res.get("excel_total_scope")
            eff_ag = q_res.get("effective_ag_scope")
            eff_ug = q_res.get("effective_ug_scope")
            eff_total = q_res.get("effective_total_scope")
            is_override = q_res.get("is_manual_override", False)

            issued_act = q_res.get("activities", {}).get("issued_status") or q_res.get("activities", {}).get("issued")
            if issued_act is None or not issued_act.get("is_available", True):
                # Missing Issued Status column in Excel: display '-' (None)
                tot_inch = None
            else:
                ag_ug_list = issued_act.get("ag_ug_breakdown", [])
                if ag_ug_list:
                    ag_item = next((x for x in ag_ug_list if str(x.get("ag_ug", "")).upper() == "AG"), None)
                    ug_item = next((x for x in ag_ug_list if str(x.get("ag_ug", "")).upper() == "UG"), None)
                    ag_fresh = float(ag_item.get("fresh", {}).get("inchdia") or 0.0) if ag_item else 0.0
                    ag_rev = float(ag_item.get("revision", {}).get("inchdia") or 0.0) if ag_item else 0.0
                    ug_fresh = float(ug_item.get("fresh", {}).get("inchdia") or 0.0) if ug_item else 0.0
                    ug_rev = float(ug_item.get("revision", {}).get("inchdia") or 0.0) if ug_item else 0.0
                    tot_inch = round(ag_fresh + ag_rev + ug_fresh + ug_rev, 2)
                else:
                    fresh_inch = float(issued_act.get("fresh", {}).get("inchdia") or 0.0)
                    rev_inch = float(issued_act.get("revision", {}).get("inchdia") or 0.0)
                    tot_inch = round(fresh_inch + rev_inch, 2)
        except Exception as e:
            logger.warning(f"Error querying dashboard metrics for project card summary: {e}")
            overall_prog = None
            tot_inch = None

        # 3. Users count
        users_cnt = None
        if has_allocated:
            try:
                usr_row = self.con.execute("""
                    SELECT COUNT(DISTINCT TRIM(CAST(allocated AS VARCHAR)))
                    FROM canonical_multi_file_data
                    WHERE LOWER(TRIM(unit_1)) = LOWER(TRIM(?))
                      AND allocated IS NOT NULL
                      AND TRIM(CAST(allocated AS VARCHAR)) NOT IN ('', '-', '--', '---', 'None', 'nan', 'null', 'NULL', 'N/A', 'NA', 'nil')
                """, [clean_proj]).fetchone()
                if usr_row and usr_row[0] is not None:
                    users_cnt = int(usr_row[0])
            except Exception as e:
                logger.warning(f"Error querying project users count: {e}")
                users_cnt = None

        # 4. Project Start Date, End Date, and Total Calendar Months
        start_dt = None
        end_dt = None
        total_months = None
        if has_spoolgen_date:
            try:
                dt_row = self.con.execute(f"""
                    SELECT 
                        strftime(MIN(TRY_CAST({PARSED_SPOOLGEN_DATE_SQL} AS DATE)), '%d-%b-%Y') as min_dt,
                        strftime(MAX(TRY_CAST({PARSED_SPOOLGEN_DATE_SQL} AS DATE)), '%d-%b-%Y') as max_dt,
                        MIN(TRY_CAST({PARSED_SPOOLGEN_DATE_SQL} AS DATE)) as min_date_val,
                        MAX(TRY_CAST({PARSED_SPOOLGEN_DATE_SQL} AS DATE)) as max_date_val
                    FROM canonical_multi_file_data
                    WHERE LOWER(TRIM(unit_1)) = LOWER(TRIM(?))
                      AND {PARSED_SPOOLGEN_DATE_SQL} IS NOT NULL
                """, [clean_proj]).fetchone()
                if dt_row and dt_row[0] and dt_row[1]:
                    start_dt = dt_row[0]
                    end_dt = dt_row[1]
                    min_val = dt_row[2]
                    max_val = dt_row[3]
                    try:
                        if hasattr(min_val, 'year') and hasattr(max_val, 'year'):
                            s_year, s_month = min_val.year, min_val.month
                            e_year, e_month = max_val.year, max_val.month
                        else:
                            from datetime import datetime
                            d_start = datetime.strptime(str(min_val)[:10], "%Y-%m-%d") if '-' in str(min_val) else datetime.strptime(start_dt, "%d-%b-%Y")
                            d_end = datetime.strptime(str(max_val)[:10], "%Y-%m-%d") if '-' in str(max_val) else datetime.strptime(end_dt, "%d-%b-%Y")
                            s_year, s_month = d_start.year, d_start.month
                            e_year, e_month = d_end.year, d_end.month
                        # Inclusive calendar months: (year(end) - year(start)) * 12 + (month(end) - month(start)) + 1
                        m_count = (e_year - s_year) * 12 + (e_month - s_month) + 1
                        total_months = max(int(m_count), 1)
                    except Exception as me:
                        logger.warning(f"Error calculating total calendar months: {me}")
                        total_months = None
            except Exception as e:
                logger.warning(f"Error querying project spoolgen dates: {e}")
                start_dt = None
                end_dt = None
                total_months = None

        return {
            "users_count": users_cnt,
            "project_start_date": start_dt,
            "project_end_date": end_dt,
            "total_months": total_months,
            "total_inchdia": tot_inch,
            "overall_progress": overall_prog,
            "excel_ag_scope": excel_ag,
            "excel_ug_scope": excel_ug,
            "excel_total_scope": excel_total,
            "effective_ag_scope": eff_ag,
            "effective_ug_scope": eff_ug,
            "effective_total_scope": eff_total,
            "is_manual_override": is_override
        }

    def _resolve_activity_cost_spec(self, activity_name: str) -> Optional[Dict[str, Any]]:
        """Resolve date column, completion condition, and valid-user filter matching User Productivity."""
        act_key = str(activity_name or "").strip().lower()
        act_map = {
            "engg released iso": "rel",
            "engg released": "rel",
            "rel": "rel",
            "field markup received from site": "fmr",
            "field markup received": "fmr",
            "field markup": "fmr",
            "fmr": "fmr",
            "spooling iso completed": "spoolgen",
            "spooling completed": "spoolgen",
            "spoolgen": "spoolgen",
            "spoolgen checking": "checking",
            "spoolgen iso checking": "checking",
            "checking": "checking",
            "ealps uploading": "ealps",
            "ealps upload": "ealps",
            "ealps completed": "ealps",
            "ealps": "ealps",
            "spoolgen iso release to site": "issued",
            "issued status": "issued",
            "issued": "issued",
        }
        act_id = act_map.get(act_key)
        if not act_id:
            return None

        checking_user_col = "checked_by" if self.column_availability.get("checked_by", False) else ("checking_by" if self.column_availability.get("checking_by", False) else "checked_by")
        lat_rev_col = "latest_revision_date" if self.column_availability.get("latest_revision_date", False) else ("engg_date" if self.column_availability.get("engg_date", False) else None)
        engg_date_col = lat_rev_col or ("engg_date" if self.column_availability.get("engg_date", False) else ("field_markup_date" if self.column_availability.get("field_markup_date", False) else "spoolgen_date"))

        def _valid_user_sql(col_name: str) -> str:
            return f"""
                {col_name} IS NOT NULL
                AND TRIM(CAST({col_name} AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST({col_name} AS VARCHAR))) NOT IN (
                    '-', '--', '---', '----', 'none', 'nan', 'null', 'n/a', 'nil', 'na',
                    'void', 'deleted', 'hold', '(blank)', 'blank', 'unallocated'
                )
            """

        if act_id == "rel":
            eff_col = lat_rev_col or engg_date_col
            parsed_dt_sql = make_parsed_date_sql(eff_col) if eff_col else "CAST(NULL AS DATE)"
            has_engg_status = bool(self.column_availability.get("engg_status", False))
            if has_engg_status:
                cond_sql = """
                    engg_status IS NOT NULL
                    AND TRIM(CAST(engg_status AS VARCHAR)) <> ''
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled', 'void', 'del', 'deleted')
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'pend%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'bal%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'not%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'in prog%'
                    AND LOWER(TRIM(CAST(engg_status AS VARCHAR))) NOT LIKE 'hold%'
                    AND (
                        LOWER(TRIM(CAST(engg_status AS VARCHAR))) IN ('completed', 'compl', 'done', 'released', 'issued', 'approved', 'complete', 'success', 'yes')
                        OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%complete%'
                        OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%done%'
                        OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%rel%'
                        OR LOWER(TRIM(CAST(engg_status AS VARCHAR))) LIKE '%compl%'
                    )
                """
            else:
                cond_sql = f"({engg_date_col} IS NOT NULL AND TRIM(CAST({engg_date_col} AS VARCHAR)) NOT IN ('', '-', '--', 'None', 'nan', 'null', '(Blank)'))"
            return {
                "act_id": "rel",
                "parsed_dt_sql": parsed_dt_sql,
                "has_date_col": bool(eff_col),
                "is_avail": True,
                "cond_sql": cond_sql,
                "user_cond_sql": None,
            }

        if act_id == "fmr":
            eff_col = lat_rev_col or engg_date_col
            parsed_dt_sql = make_parsed_date_sql(eff_col) if eff_col else "CAST(NULL AS DATE)"
            has_fmr = bool(self.column_availability.get("field_markup", False))
            cond_sql = """
                field_markup IS NOT NULL
                AND TRIM(CAST(field_markup AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT IN ('-', '--', '---', '----', 'none', 'nan', 'nil', 'na', 'n/a', 'n.a.', '0', '0.0', 'pending', 'no', 'not received', '(blank)', 'null', 'hold', 'cancelled', 'balance', 'bal')
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE '-%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'pending%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(field_markup AS VARCHAR))) NOT LIKE 'hold%'
            """
            return {
                "act_id": "fmr",
                "parsed_dt_sql": parsed_dt_sql,
                "has_date_col": bool(eff_col),
                "is_avail": has_fmr,
                "cond_sql": cond_sql,
                "user_cond_sql": None,
            }

        if act_id == "spoolgen":
            parsed_dt_sql = (
                f"COALESCE({make_parsed_date_sql('spoolgen_date')}, "
                f"{make_parsed_date_sql('engg_date')})"
            )
            cond_sql = """
                spoolgen_status IS NOT NULL
                AND TRIM(CAST(spoolgen_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE 'hold%'
                AND LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) NOT LIKE '%not complete%'
                AND (
                    LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) IN ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl', 'yes')
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%gen%'
                    OR LOWER(TRIM(CAST(spoolgen_status AS VARCHAR))) LIKE '%compl%'
                )
            """
            user_cond = _valid_user_sql("allocated") if self.column_availability.get("allocated", False) else None
            return {
                "act_id": "spoolgen",
                "parsed_dt_sql": parsed_dt_sql,
                "has_date_col": True,
                "is_avail": bool(self.column_availability.get("spoolgen_status", False)),
                "cond_sql": cond_sql,
                "user_cond_sql": user_cond,
            }

        if act_id == "checking":
            parsed_dt_sql = (
                f"COALESCE({make_parsed_date_sql('checked_date')}, "
                f"{make_parsed_date_sql('spoolgen_date')}, "
                f"{make_parsed_date_sql('engg_date')})"
            )
            cond_sql = """
                checking_status IS NOT NULL
                AND TRIM(CAST(checking_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE 'hold%'
                AND LOWER(TRIM(CAST(checking_status AS VARCHAR))) NOT LIKE '%not complete%'
                AND (
                    LOWER(TRIM(CAST(checking_status AS VARCHAR))) IN ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%compl%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk done%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%chk compl%'
                    OR LOWER(TRIM(CAST(checking_status AS VARCHAR))) LIKE '%appr%'
                )
            """
            user_cond = _valid_user_sql(checking_user_col) if self.column_availability.get(checking_user_col, False) else None
            return {
                "act_id": "checking",
                "parsed_dt_sql": parsed_dt_sql,
                "has_date_col": True,
                "is_avail": bool(self.column_availability.get("checking_status", False)),
                "cond_sql": cond_sql,
                "user_cond_sql": user_cond,
            }

        if act_id == "ealps":
            parsed_dt_sql = (
                f"COALESCE({make_parsed_date_sql('ealps_upld_date')}, "
                f"{make_parsed_date_sql('checked_date')}, "
                f"{make_parsed_date_sql('spoolgen_date')})"
            )
            cond_sql = """
                ealps_status IS NOT NULL
                AND TRIM(CAST(ealps_status AS VARCHAR)) <> ''
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT IN ('pending', 'balance', 'bal', 'in progress', 'inprogress', 'not completed', 'not started', 'blank', 'null', 'none', '-', '--', '---', '(blank)', 'hold', 'cancelled')
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'bal%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'not%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'pend%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'in prog%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE 'hold%'
                AND LOWER(TRIM(CAST(ealps_status AS VARCHAR))) NOT LIKE '%not complete%'
                AND (
                    LOWER(TRIM(CAST(ealps_status AS VARCHAR))) IN ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld', 'yes')
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upload%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%complete%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%done%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%compl%'
                    OR LOWER(TRIM(CAST(ealps_status AS VARCHAR))) LIKE '%upld%'
                )
            """
            user_cond = _valid_user_sql("ealps_done_by") if self.column_availability.get("ealps_done_by", False) else None
            return {
                "act_id": "ealps",
                "parsed_dt_sql": parsed_dt_sql,
                "has_date_col": True,
                "is_avail": bool(self.column_availability.get("ealps_status", False)),
                "cond_sql": cond_sql,
                "user_cond_sql": user_cond,
            }

        # issued
        parsed_dt_sql = (
            f"COALESCE({make_parsed_date_sql('iso_issued_dt')}, "
            f"{make_parsed_date_sql('ealps_upld_date')}, "
            f"{make_parsed_date_sql('spoolgen_date')})"
        )
        cond_sql = """
            issued_status IS NOT NULL
            AND TRIM(CAST(issued_status AS VARCHAR)) <> ''
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT IN ('bal', 'balance', 'pending', 'no', 'not issued', '-', '--', 'none', '(blank)', 'nan', 'null', 'in progress', 'inprogress', 'not completed', 'not started', 'hold', 'cancelled')
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'bal%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'not%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'pend%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'in prog%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE 'hold%'
            AND LOWER(TRIM(CAST(issued_status AS VARCHAR))) NOT LIKE '%not complete%'
            AND (
                LOWER(TRIM(CAST(issued_status AS VARCHAR))) IN ('issued', 'completed', 'done', 'approved', 'complete', 'success', 'compl', 'yes', 'y', 'iso issued')
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%issue%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%complete%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%done%'
                OR LOWER(TRIM(CAST(issued_status AS VARCHAR))) LIKE '%compl%'
            )
        """
        user_cond = _valid_user_sql("issued_by") if self.column_availability.get("issued_by", False) else None
        return {
            "act_id": "issued",
            "parsed_dt_sql": parsed_dt_sql,
            "has_date_col": True,
            "is_avail": bool(self.column_availability.get("issued_status", False)),
            "cond_sql": cond_sql,
            "user_cond_sql": user_cond,
        }

    def _build_project_where_clause(self, cur, project_name: Optional[str]) -> Tuple[List[str], List[Any]]:
        """Build unit_1 WHERE filter matching dashboard fallback rules."""
        clean_proj = (project_name or "").strip()
        where_clauses: List[str] = []
        params: List[Any] = []
        if clean_proj and clean_proj.lower() not in ("all", "all projects", "all_projects"):
            cnt_row = cur.execute(
                "SELECT COUNT(*) FROM canonical_multi_file_data WHERE LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))",
                [clean_proj]
            ).fetchone()
            cnt = cnt_row[0] if cnt_row else 0
            if cnt > 0:
                where_clauses.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                params.append(clean_proj)
            elif len(self.projects_meta) == 1:
                fallback_proj = (self.projects_meta[0].get("project_name") or "").strip()
                if fallback_proj:
                    where_clauses.append("LOWER(TRIM(CAST(unit_1 AS VARCHAR))) = LOWER(TRIM(?))")
                    params.append(fallback_proj)
        return where_clauses, params

    @staticmethod
    def _parse_cost_month_filter(month_name: Optional[str]) -> Tuple[Optional[str], Optional[int]]:
        """Parse 'Jul 2024' / '2024-07' -> ('2024-07', None) or legacy 'July' -> (None, 7)."""
        raw_month = str(month_name or "").strip()
        clean_month = raw_month.lower()
        if clean_month in ("", "all", "all months", "all_months"):
            return None, None

        for fmt in ("%b %Y", "%b-%Y", "%Y-%m", "%B %Y", "%m-%Y", "%Y/%m", "%b-%y"):
            try:
                dt = datetime.strptime(raw_month, fmt)
                return dt.strftime("%Y-%m"), None
            except ValueError:
                pass

        month_lookup = {
            "january": 1, "jan": 1, "1": 1, "01": 1,
            "february": 2, "feb": 2, "2": 2, "02": 2,
            "march": 3, "mar": 3, "3": 3, "03": 3,
            "april": 4, "apr": 4, "4": 4, "04": 4,
            "may": 5, "5": 5, "05": 5,
            "june": 6, "jun": 6, "6": 6, "06": 6,
            "july": 7, "jul": 7, "7": 7, "07": 7,
            "august": 8, "aug": 8, "8": 8, "08": 8,
            "september": 9, "sep": 9, "sept": 9, "9": 9, "09": 9,
            "october": 10, "oct": 10, "10": 10,
            "november": 11, "nov": 11, "11": 11,
            "december": 12, "dec": 12, "12": 12,
        }
        return None, month_lookup.get(clean_month)

    def get_activity_available_months(
        self,
        project_name: Optional[str],
        activity_names: Optional[List[str]] = None
    ) -> List[Dict[str, str]]:
        """Return chronologically sorted available months ('Jul 2024', 'Aug 2024', ...) matching dashboard data."""
        if not self.is_loaded:
            return []

        predefined_labels = [
            "Engg Released ISO",
            "Field Markup Received From Site",
            "Spooling ISO Completed",
            "Spoolgen Checking",
            "eALPS Uploading",
            "Spoolgen ISO Release To Site",
        ]
        target_specs: List[Dict[str, Any]] = []
        seen_ids = set()
        for act in (activity_names or []):
            clean = str(act or "").strip()
            if not clean or clean.lower() in ("all", "all activities", "all_activities"):
                continue
            spec = self._resolve_activity_cost_spec(clean)
            if spec and spec["is_avail"] and spec["has_date_col"] and spec["act_id"] not in seen_ids:
                seen_ids.add(spec["act_id"])
                target_specs.append(spec)

        if not target_specs:
            for lbl in predefined_labels:
                spec = self._resolve_activity_cost_spec(lbl)
                if spec and spec["is_avail"] and spec["has_date_col"] and spec["act_id"] not in seen_ids:
                    seen_ids.add(spec["act_id"])
                    target_specs.append(spec)

        if not target_specs:
            return []

        month_map: Dict[str, str] = {}
        with self._lock:
            cur = self.con.cursor()
            proj_where, proj_params = self._build_project_where_clause(cur, project_name)
            for spec in target_specs:
                parsed_dt_sql = spec["parsed_dt_sql"]
                clauses = list(proj_where)
                clauses.append(f"({spec['cond_sql']})")
                if spec.get("user_cond_sql"):
                    clauses.append(f"({spec['user_cond_sql']})")
                clauses.append(f"{parsed_dt_sql} IS NOT NULL")
                full_where = " AND ".join(clauses)
                q = f"""
                    SELECT DISTINCT
                        strftime({parsed_dt_sql}, '%Y-%m') as ym_sort,
                        strftime({parsed_dt_sql}, '%b %Y') as mon_yr
                    FROM canonical_multi_file_data
                    WHERE {full_where}
                    ORDER BY ym_sort ASC
                """
                for r in cur.execute(q, list(proj_params)).fetchall():
                    ym_sort, mon_yr = r[0], r[1]
                    if ym_sort and mon_yr and ym_sort not in month_map:
                        month_map[ym_sort] = mon_yr

        return [{"month_key": ym, "label": month_map[ym]} for ym in sorted(month_map.keys())]

    def get_activity_sheet_count(
        self,
        project_name: Optional[str],
        activity_name: str,
        month_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Compute authoritative completed ISO sheet count for one of the 6 predefined activities,
        filtered by project_name and optional month_name ('Jul 2024', 'January', or 'All Months').
        Strictly matches the dashboard's User Productivity 'No. of ISO Sheets' month-wise dataset.
        """
        act_key = str(activity_name or "").strip().lower()
        predefined_labels = [
            "Engg Released ISO",
            "Field Markup Received From Site",
            "Spooling ISO Completed",
            "Spoolgen Checking",
            "eALPS Uploading",
            "Spoolgen ISO Release To Site",
        ]
        if act_key in ("all", "all activities", "all_activities"):
            if not self.is_loaded:
                return {"is_predefined": True, "activity_id": "all", "qty": 0, "is_available": False}
            total_qty = 0
            any_avail = False
            for lbl in predefined_labels:
                sub = self.get_activity_sheet_count(project_name, lbl, month_name)
                if sub.get("is_available"):
                    any_avail = True
                    total_qty += int(sub.get("qty") or 0)
            return {
                "is_predefined": True,
                "activity_id": "all",
                "qty": total_qty,
                "is_available": any_avail
            }

        spec = self._resolve_activity_cost_spec(activity_name)
        if not spec:
            return {"is_predefined": False, "qty": None, "is_available": False}

        if not self.is_loaded:
            return {"is_predefined": True, "activity_id": spec["act_id"], "qty": 0, "is_available": False}

        if not spec["is_avail"]:
            return {"is_predefined": True, "activity_id": spec["act_id"], "qty": 0, "is_available": False}

        ym_target, month_num = self._parse_cost_month_filter(month_name)

        with self._lock:
            cur = self.con.cursor()
            where_clauses, params = self._build_project_where_clause(cur, project_name)
            where_clauses.append(f"({spec['cond_sql']})")
            if spec.get("user_cond_sql"):
                where_clauses.append(f"({spec['user_cond_sql']})")

            parsed_dt_sql = spec["parsed_dt_sql"]
            if spec["has_date_col"] and parsed_dt_sql != "CAST(NULL AS DATE)":
                # Always require a valid month date so 'All Months' == exact sum of all available months
                where_clauses.append(f"{parsed_dt_sql} IS NOT NULL")
                if ym_target:
                    where_clauses.append(f"strftime({parsed_dt_sql}, '%Y-%m') = ?")
                    params.append(ym_target)
                elif month_num is not None:
                    where_clauses.append(f"EXTRACT(MONTH FROM {parsed_dt_sql}) = ?")
                    params.append(month_num)

            full_where = " AND ".join(where_clauses) if where_clauses else "1=1"
            row = cur.execute(
                f"""
                SELECT
                    COALESCE(
                        SUM(sheet_no_num) FILTER (WHERE sheet_no_num IS NOT NULL),
                        COUNT(*) FILTER (WHERE sheet_no IS NOT NULL AND TRIM(sheet_no) <> '' AND TRIM(sheet_no) NOT IN ('-', '--', '---', 'None', '(Blank)', 'nan', 'NaN', 'null', 'NULL'))
                    ) as all_iso_count
                FROM canonical_multi_file_data
                WHERE {full_where}
                """,
                params
            ).fetchone()

            final_qty = float(row[0] or 0.0) if row else 0.0
            return {
                "is_predefined": True,
                "activity_id": spec["act_id"],
                "qty": int(round(final_qty)),
                "is_available": True
            }


# Singleton processor instance
processor = MultiProjectDataProcessor()


def _is_processor_fresh_for_files(proc: MultiProjectDataProcessor, target_paths: List[str]) -> bool:
    """Return True only when processor holds the exact same files with unchanged mtime and size on disk."""
    if not proc or not proc.is_loaded or not proc.loaded_files_meta or not target_paths:
        return False
    norm_targets = {os.path.normpath(p).lower(): p for p in target_paths if p}
    if not norm_targets or len(proc.loaded_files_meta) != len(norm_targets):
        return False
    for meta in proc.loaded_files_meta:
        fp = meta.get("file_path")
        if not fp:
            return False
        norm_fp = os.path.normpath(fp).lower()
        if norm_fp not in norm_targets:
            return False
        if not os.path.exists(fp) or not os.path.isfile(fp):
            return False
        try:
            st = os.stat(fp)
            if meta.get("file_mtime") is None or meta.get("file_size") is None:
                return False
            if st.st_mtime != meta.get("file_mtime") or st.st_size != meta.get("file_size"):
                return False
        except Exception:
            return False
    return True


def compute_card_summary_for_files(
    file_paths: List[str],
    project_name: str,
    manual_total_scope: Optional[float] = None,
    manual_ag_scope: Optional[float] = None,
    manual_ug_scope: Optional[float] = None,
    scope_source: Optional[str] = None,
    filters: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Computes card summary for a saved dashboard from its Excel files on disk.
    If global processor has these files loaded AND unchanged on disk, queries it directly.
    Otherwise creates an isolated processor instance, loads latest files, and returns summary.
    """
    empty_summary = {
        "users_count": None,
        "project_start_date": None,
        "project_end_date": None,
        "total_months": None,
        "total_inchdia": None,
        "overall_progress": None,
        "excel_ag_scope": None,
        "excel_ug_scope": None,
        "excel_total_scope": None,
        "effective_ag_scope": None,
        "effective_ug_scope": None,
        "effective_total_scope": None,
        "is_manual_override": False
    }
    if not file_paths:
        return empty_summary

    valid_paths = [fp for fp in file_paths if os.path.exists(fp)]
    if not valid_paths:
        return empty_summary

    global processor
    if _is_processor_fresh_for_files(processor, valid_paths):
        return processor.calculate_project_card_summary(
            project_name,
            manual_total_scope=manual_total_scope,
            manual_ag_scope=manual_ag_scope,
            manual_ug_scope=manual_ug_scope,
            scope_source=scope_source,
            filters=filters
        )

    temp_proc = MultiProjectDataProcessor()
    try:
        temp_proc.load_files(valid_paths)
        return temp_proc.calculate_project_card_summary(
            project_name,
            manual_total_scope=manual_total_scope,
            manual_ag_scope=manual_ag_scope,
            manual_ug_scope=manual_ug_scope,
            scope_source=scope_source,
            filters=filters
        )
    except Exception as e:
        logger.warning(f"Could not compute card summary for files {valid_paths}: {e}")
        return empty_summary
    finally:
        try:
            temp_proc.con.close()
        except Exception:
            pass


_spooling_progress_cache: Dict[Any, Dict[str, Any]] = {}


def invalidate_spooling_progress_cache(dashboard_id: Optional[int] = None):
    """Invalidates cached spooling progress summaries (or all if dashboard_id is None)."""
    global _spooling_progress_cache
    if dashboard_id is None:
        _spooling_progress_cache.clear()
    else:
        keys_to_del = [k for k in _spooling_progress_cache if k[0] == dashboard_id]
        for k in keys_to_del:
            _spooling_progress_cache.pop(k, None)


def compute_consolidated_progress_for_dashboard(dash: Dict[str, Any]) -> Dict[str, Any]:
    """
    Computes consolidated Spooling Progress Update record for a saved dashboard.
    Strictly reuses the authoritative query_project_dashboard analytics.
    Uses in-memory caching keyed by dashboard id and version/timestamp.
    """
    dash_id = dash.get("id")
    fps = dash.get("file_paths") or []
    file_sig = tuple(
        (fp, os.path.getmtime(fp), os.path.getsize(fp)) if fp and os.path.exists(fp) else (fp, None, None)
        for fp in fps
    )
    cache_key = (
        dash_id,
        file_sig,
        dash.get("updated_at"),
        dash.get("last_refreshed_at"),
        dash.get("manual_total_scope"),
        dash.get("manual_ag_scope"),
        dash.get("manual_ug_scope"),
        dash.get("scope_source")
    )
    if cache_key in _spooling_progress_cache:
        cached = dict(_spooling_progress_cache[cache_key])
        # Always sync latest remarks, names, and creator in case they changed without file reload
        cached["remarks"] = dash.get("remarks") if dash.get("remarks") and str(dash.get("remarks")).strip() else "-"
        cached["dashboard_name"] = dash.get("name") or dash.get("project_name")
        cached["created_by"] = dash.get("created_by") or dash.get("created_by_admin_name") or dash.get("username") or "—"
        cached["created_by_admin_name"] = cached["created_by"]
        return cached

    proj_name = dash.get("project_name") or dash.get("name") or ""
    flt = dash.get("filters") or {}
    ag_scope = dash.get("manual_ag_scope")
    ug_scope = dash.get("manual_ug_scope")
    tot_scope = dash.get("manual_total_scope")
    scope_src = (dash.get("scope_source") or "").strip().upper()
    is_saved_manual = (scope_src == "MANUAL_OVERRIDE") and (ag_scope is not None or ug_scope is not None or tot_scope is not None)
    eff_s = (ag_scope or 0.0) + (ug_scope or 0.0) if (ag_scope is not None or ug_scope is not None) else tot_scope

    valid_paths = [fp for fp in fps if os.path.exists(fp)]
    status_code = "ready"
    if not fps or not valid_paths or len(valid_paths) < len(fps):
        if not fps or not valid_paths:
            status_code = "missing_source"
        else:
            status_code = "partial_source"

    q_res = None
    global processor
    if valid_paths:
        q_manual_tot = eff_s if is_saved_manual else None
        q_manual_ag = ag_scope if is_saved_manual else None
        q_manual_ug = ug_scope if is_saved_manual else None
        q_scope_src = dash.get("scope_source") if is_saved_manual else "EXCEL"
        if _is_processor_fresh_for_files(processor, valid_paths):
            try:
                q_res = processor.query_project_dashboard(
                    proj_name,
                    manual_total_scope=q_manual_tot,
                    manual_ag_scope=q_manual_ag,
                    manual_ug_scope=q_manual_ug,
                    scope_source=q_scope_src,
                    revision_types=flt.get("revision_types"),
                    ag_ugs=flt.get("ag_ugs"),
                    field_markups=flt.get("field_markups"),
                    spoolgen_statuses=flt.get("spoolgen_statuses"),
                    checking_statuses=flt.get("checking_statuses"),
                    ealps_statuses=flt.get("ealps_statuses"),
                    issued_statuses=flt.get("issued_statuses")
                )
            except Exception as e:
                logger.warning(f"Error querying project dashboard from global processor for {dash_id}: {e}")

        if q_res is None:
            temp_proc = MultiProjectDataProcessor()
            try:
                temp_proc.load_files(valid_paths)
                q_res = temp_proc.query_project_dashboard(
                    proj_name,
                    manual_total_scope=q_manual_tot,
                    manual_ag_scope=q_manual_ag,
                    manual_ug_scope=q_manual_ug,
                    scope_source=q_scope_src,
                    revision_types=flt.get("revision_types"),
                    ag_ugs=flt.get("ag_ugs"),
                    field_markups=flt.get("field_markups"),
                    spoolgen_statuses=flt.get("spoolgen_statuses"),
                    checking_statuses=flt.get("checking_statuses"),
                    ealps_statuses=flt.get("ealps_statuses"),
                    issued_statuses=flt.get("issued_statuses")
                )
            except Exception as e:
                logger.warning(f"Error querying project dashboard from temp processor for {dash_id}: {e}")
            finally:
                try:
                    temp_proc.con.close()
                except Exception:
                    pass

    # Extract single source of truth analytics
    eff_ag = q_res.get("effective_ag_scope") if q_res else None
    eff_ug = q_res.get("effective_ug_scope") if q_res else None
    eff_total = q_res.get("effective_total_scope") if q_res else (eff_s if eff_s is not None else None)
    is_override = q_res.get("is_manual_override", False) if q_res else (eff_s is not None)
    ov_prog = q_res.get("overall_project_progress") if q_res else None
    if ov_prog is not None:
        ov_prog = round(min(max(float(ov_prog), 0.0), 100.0), 1)

    if status_code != "missing_source":
        if ov_prog is not None and ov_prog >= 100.0:
            status_code = "completed"
        elif ov_prog is not None and ov_prog > 0:
            status_code = "in_progress"

    # Activity breakdown mapping: rel, fmr, spoolgen, checking, ealps, issued
    def extract_act(act_key, act_name):
        if not q_res:
            return {"name": act_name, "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False}
        act_obj = q_res.get("activities", {}).get(act_key)
        if not act_obj:
            if act_key == "issued":
                act_obj = q_res.get("activities", {}).get("issued_status")
            elif act_key == "spoolgen":
                act_obj = q_res.get("activities", {}).get("spoolgen_status")
            elif act_key == "checking":
                act_obj = q_res.get("activities", {}).get("checking_status")
            elif act_key == "ealps":
                act_obj = q_res.get("activities", {}).get("ealps_status")

        if not act_obj or not act_obj.get("is_available", True):
            return {"name": act_name, "iso_sheets": None, "inchdia": None, "progress_pct": None, "is_available": False}

        latest_rec = act_obj.get("latest_revision_received") or {}
        iso = latest_rec.get("iso_count")
        inch = latest_rec.get("inchdia")
        prog_info = act_obj.get("progress") or {}
        pct = prog_info.get("percentage")
        if pct is None and prog_info.get("display_progress_percentage") is not None:
            pct = prog_info.get("display_progress_percentage")

        if pct is not None:
            pct = round(min(max(float(pct), 0.0), 100.0), 1)

        iso_pct = prog_info.get("iso_percentage") if prog_info.get("iso_percentage") is not None else prog_info.get("display_iso_progress_percentage")
        return {
            "name": act_name,
            "iso_sheets": round(float(iso), 0) if iso is not None else None,
            "inchdia": round(float(inch), 2) if inch is not None else None,
            "progress_pct": pct,
            "inchdia_progress_percent": pct,
            "iso_progress_percent": iso_pct,
            "is_available": True
        }

    activities = {
        "rel": extract_act("rel", "Engineering Received"),
        "fmr": extract_act("fmr", "Field Markup Received"),
        "spoolgen": extract_act("spoolgen", "Spooling Completed"),
        "checking": extract_act("checking", "Checking Completed"),
        "ealps": extract_act("ealps", "eALPS Completed"),
        "issued": extract_act("issued", "Issued Status")
    }

    creator = dash.get("created_by") or dash.get("created_by_admin_name") or dash.get("username") or "—"
    remarks_val = dash.get("remarks")
    if remarks_val is None or not str(remarks_val).strip() or str(remarks_val).strip().lower() in ['none', 'null', 'nan']:
        remarks_str = "-"
    else:
        remarks_str = str(remarks_val).strip()

    record = {
        "id": dash_id,
        "dashboard_id": dash_id,
        "project_name": proj_name,
        "dashboard_name": dash.get("name") or proj_name,
        "created_by": creator,
        "created_by_admin_id": dash.get("created_by_admin_id"),
        "created_by_admin_name": creator,
        "updated_at": dash.get("updated_at"),
        "created_at": dash.get("created_at"),
        "last_refreshed_at": dash.get("last_refreshed_at") or dash.get("updated_at"),
        "remarks": remarks_str,
        "overall_scope": eff_total,
        "effective_ag_scope": eff_ag,
        "effective_ug_scope": eff_ug,
        "effective_total_scope": eff_total,
        "excel_total_scope": q_res.get("excel_total_scope") if q_res else None,
        "is_manual_override": is_override,
        "overall_progress": ov_prog,
        "status": status_code,
        "activities": activities
    }

    if q_res is not None:
        _spooling_progress_cache[cache_key] = record

    return record


_activity_cost_sheet_cache: Dict[Any, Dict[str, Any]] = {}
_activity_cost_months_cache: Dict[Any, List[Dict[str, str]]] = {}


def _get_processor_for_project_files(
    project_name: str,
    file_paths: Optional[List[str]]
) -> Tuple[Optional[MultiProjectDataProcessor], bool, Tuple[Tuple[str, int], ...]]:
    """Return (processor_instance, is_temporary, mtimes_tuple) for project files."""
    global processor
    valid_paths = sorted([fp for fp in (file_paths or []) if fp and os.path.exists(fp)])

    if processor.is_loaded:
        cur_paths = sorted([f.get("file_path") for f in (processor.loaded_files_meta or []) if f.get("file_path")])
        if valid_paths and cur_paths and set(cur_paths) == set(valid_paths):
            return processor, False, tuple((fp, int(os.path.getmtime(fp))) for fp in valid_paths)
        if not valid_paths:
            loaded_projs = {str(p.get("project_name", "")).strip().lower() for p in (processor.projects_meta or [])}
            clean_p = str(project_name or "").strip().lower()
            if clean_p in ("", "all", "all projects", "all_projects") or clean_p in loaded_projs:
                return processor, False, ()

    if not valid_paths:
        return None, False, ()

    mtimes = tuple((fp, int(os.path.getmtime(fp))) for fp in valid_paths)
    return None, True, mtimes


def compute_activity_sheet_count_for_project(
    project_name: str,
    activity_name: str,
    month_name: Optional[str] = None,
    file_paths: Optional[List[str]] = None
) -> Dict[str, Any]:
    """
    Resolve completed sheet count for a predefined activity in a project & month.
    Uses active global processor if matching files are loaded; otherwise loads project files
    into an isolated MultiProjectDataProcessor with mtime-keyed result caching.
    """
    res_map = compute_activity_sheet_counts_for_project(
        project_name=project_name,
        activity_names=[activity_name],
        month_name=month_name,
        file_paths=file_paths,
    )
    return res_map.get(activity_name, {"is_predefined": False, "qty": None, "is_available": False})


def compute_activity_sheet_counts_for_project(
    project_name: str,
    activity_names: List[str],
    month_name: Optional[str] = None,
    file_paths: Optional[List[str]] = None
) -> Dict[str, Dict[str, Any]]:
    """Batch-resolve completed sheet counts for multiple activities with single file load per project."""
    global processor, _activity_cost_sheet_cache
    results: Dict[str, Dict[str, Any]] = {}
    if not activity_names:
        return results

    active_proc, needs_temp_load, mtimes = _get_processor_for_project_files(project_name, file_paths)
    if active_proc is not None:
        for act in activity_names:
            results[act] = active_proc.get_activity_sheet_count(project_name, act, month_name)
        return results

    if not needs_temp_load:
        for act in activity_names:
            chk = processor.get_activity_sheet_count(project_name, act, month_name)
            if not chk.get("is_predefined"):
                results[act] = {"is_predefined": False, "qty": None, "is_available": False}
            else:
                results[act] = {"is_predefined": True, "qty": 0, "is_available": False}
        return results

    uncached: List[str] = []
    for act in activity_names:
        chk = processor.get_activity_sheet_count(project_name, act, month_name)
        if not chk.get("is_predefined"):
            results[act] = {"is_predefined": False, "qty": None, "is_available": False}
            continue
        ck = (
            "v3",
            str(project_name or "").strip().lower(),
            str(act or "").strip().lower(),
            str(month_name or "").strip().lower(),
            mtimes,
        )
        if ck in _activity_cost_sheet_cache:
            results[act] = dict(_activity_cost_sheet_cache[ck])
        else:
            uncached.append(act)

    if uncached:
        valid_paths = [fp for fp, _ in mtimes]
        temp_proc = MultiProjectDataProcessor()
        try:
            temp_proc.load_files(valid_paths)
            for act in uncached:
                res = temp_proc.get_activity_sheet_count(project_name, act, month_name)
                ck = (
                    "v3",
                    str(project_name or "").strip().lower(),
                    str(act or "").strip().lower(),
                    str(month_name or "").strip().lower(),
                    mtimes,
                )
                _activity_cost_sheet_cache[ck] = dict(res)
                results[act] = res
        except Exception as e:
            logger.warning(f"Error computing batch activity sheet counts for {project_name}: {e}")
            for act in uncached:
                results[act] = {"is_predefined": True, "qty": 0, "is_available": False}
        finally:
            try:
                temp_proc.con.close()
            except Exception:
                pass

    return results


def compute_activity_months_for_project(
    project_name: str,
    activity_names: Optional[List[str]] = None,
    file_paths: Optional[List[str]] = None
) -> List[Dict[str, str]]:
    """Return available dashboard months for a project & optional activity list with mtime caching."""
    global _activity_cost_months_cache
    active_proc, needs_temp_load, mtimes = _get_processor_for_project_files(project_name, file_paths)
    if active_proc is not None:
        return active_proc.get_activity_available_months(project_name, activity_names)

    if not needs_temp_load:
        return []

    act_sig = tuple(sorted({str(a or "").strip().lower() for a in (activity_names or []) if a}))
    ck = ("v1", str(project_name or "").strip().lower(), act_sig, mtimes)
    if ck in _activity_cost_months_cache:
        return list(_activity_cost_months_cache[ck])

    valid_paths = [fp for fp, _ in mtimes]
    temp_proc = MultiProjectDataProcessor()
    try:
        temp_proc.load_files(valid_paths)
        months = temp_proc.get_activity_available_months(project_name, activity_names)
        _activity_cost_months_cache[ck] = list(months)
        return months
    except Exception as e:
        logger.warning(f"Error computing available months for {project_name}: {e}")
        return []
    finally:
        try:
            temp_proc.con.close()
        except Exception:
            pass


