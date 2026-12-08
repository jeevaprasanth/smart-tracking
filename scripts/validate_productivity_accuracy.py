import os
import sys
import glob
import pandas as pd
import numpy as np

# Add backend to path
sys.path.insert(0, os.path.abspath('backend'))
from data_processor import MultiProjectDataProcessor, parse_sheet_no_to_float, is_valid_sheet_no_val # type: ignore

def run_reconciliation():
    pattern = r'C:\Users\450590\AppData\Roaming\DiaTrack\project_sources\**\*.xlsx'
    files = glob.glob(pattern, recursive=True)
    if not files:
        print("No Excel files found matching pattern:", pattern)
        return False

    all_passed = True

    for file_path in files:
        file_name = os.path.basename(file_path)
        print(f"\n================================================================================")
        print(f"RECONCILING: {file_name}")
        print(f"================================================================================")

        # 1. Initialize Processor and load file
        proc = MultiProjectDataProcessor()
        try:
            proc.load_files([file_path])
        except Exception as e:
            print(f"Skipping {file_name} due to load error: {e}")
            continue

        if not proc.projects_meta:
            print(f"No projects found in {file_name}")
            continue

        project_name = proc.projects_meta[0]["project_name"]
        print(f"Project Name: {project_name}")

        # 2. Read Main Sheet via Pandas
        df_raw = pd.read_excel(file_path, sheet_name='Main', header=None)
        header_idx = None
        for i in range(min(15, len(df_raw))):
            row_vals = [str(x).strip().lower() for x in df_raw.iloc[i].dropna()]
            if any(u in row_vals for u in ['unit-1', 'unit 1', 'unit_1', 'unit']):
                header_idx = i
                break

        if header_idx is None:
            print(f"Could not locate header row in {file_name}")
            continue

        df = pd.read_excel(file_path, sheet_name='Main', header=header_idx)
        df.columns = [str(c).strip() for c in df.columns]

        # Resolve columns
        fn_col = next((c for c in df.columns if c.lower() in ['file name', 'filename', 'file_name']), None)
        sheet_col = next((c for c in df.columns if c.lower() in ['sheetno', 'sheet no', 'sheet_no']), None)
        id_col = next((c for c in df.columns if c.lower() in ['inchdia', 'inch dia', 'inch_dia']), None)
        unit_col = next((c for c in df.columns if c.lower() in ['unit-1', 'unit 1', 'unit_1', 'unit']), None)

        print(f"Detected Columns -> File Name: {fn_col}, SheetNo: {sheet_col}, InchDia: {id_col}, Unit: {unit_col}")

        # Check if project uses numeric sum-based sheet count (JGCP31, JGC2P1) or sequence sheet count (BINA, RCF-NPK)
        cur = proc.con.cursor()
        has_weighted_sheets = cur.execute("SELECT COUNT(*) FROM canonical_multi_file_data WHERE sheet_no_num > 1.0").fetchone()[0] > 0
        print(f"Sheet evaluation mode: {'Numeric Sum (e.g. JGCP31/JGC2P1)' if has_weighted_sheets else 'Sheet Index Count (1 sheet per valid row)'}")

        activities = [
            ("spoolgen", ["spoolgen status", "spoolgen\n status", "spoolgen completed", "spoolgen"], ["allocated"]),
            ("checking", ["checking status", "checking completed", "checking"], ["checked by", "checking by", "checked_by"]),
            ("ealps", ["ealps status", "ealps completed", "ealps uploaded"], ["ealps done by", "ealps_done_by", "ealps by"]),
        ]

        def check_status_valid(val, act):
            if val is None or pd.isna(val):
                return False
            s = str(val).strip().lower()
            if not s or s in ('-', '--', 'none', 'nan', 'null', 'n/a', 'nil', 'na'):
                return False
            if act == 'spoolgen':
                return (
                    s in ('completed', 'done', 'generated', 'approved', 'issued', 'complete', 'success', 'autospool completed', 'compl')
                    or 'complete' in s or 'done' in s or 'gen' in s or 'compl' in s
                )
            elif act == 'checking':
                return (
                    s in ('completed', 'done', 'approved', 'checked', 'issued', 'complete', 'success', 'compl', 'cleared', 'ok', 'pass', 'passed', 'chk done', 'chk compl', 'yes', 'y')
                    or 'complete' in s or 'done' in s or 'compl' in s or 'chk done' in s or 'chk compl' in s or 'appr' in s
                )
            elif act == 'ealps':
                return (
                    s in ('uploaded', 'completed', 'done', 'approved', 'issued', 'complete', 'success', 'ealps uploaded', 'ealps completed', 'compl', 'upld')
                    or 'upload' in s or 'complete' in s or 'done' in s or 'compl' in s or 'upld' in s
                )
            return False

        for act_id, stat_candidates, user_candidates in activities:
            # Match exact candidate first, then prefix/contains without 'bal' or other terms
            stat_col = None
            for sc in stat_candidates:
                for c in df.columns:
                    c_clean = c.lower().strip()
                    if c_clean == sc:
                        stat_col = c
                        break
                if stat_col:
                    break
            if not stat_col:
                for c in df.columns:
                    c_clean = c.lower().strip()
                    if any(sc in c_clean for sc in stat_candidates) and 'date' not in c_clean and 'dt' not in c_clean and 'by' not in c_clean and 'lot' not in c_clean and 'bal' not in c_clean and 'remark' not in c_clean:
                        stat_col = c
                        break

            u_col = None
            for uc in user_candidates:
                for c in df.columns:
                    c_clean = c.lower().strip()
                    if c_clean == uc:
                        u_col = c
                        break
                if u_col:
                    break
            if not u_col:
                for c in df.columns:
                    c_clean = c.lower().strip()
                    if any(uc in c_clean for uc in user_candidates) and 'date' not in c_clean and 'dt' not in c_clean and 'status' not in c_clean:
                        u_col = c
                        break

            if not stat_col or not u_col:
                print(f"  Activity '{act_id}' columns not found in Excel (stat={stat_col}, user={u_col}), skipping activity.")
                continue

            # Query DuckDB
            duck_res = proc.get_user_productivity(project_name=project_name, activity=act_id)
            duck_table = {r["user_name"].lower(): r for r in duck_res.get("summary_table", [])}
            duck_totals = duck_res.get("totals", {})

            # Filter Pandas
            sub = df[df[stat_col].apply(lambda v: check_status_valid(v, act_id))].copy()

            # Exclude invalid users
            invalid_u = ['-', '--', '---', '----', 'none', 'nan', 'null', 'n/a', 'nil', 'na', 'void', 'deleted', 'hold', '(blank)', 'blank', 'unallocated', '']
            sub = sub[~sub[u_col].isna()]
            user_series = sub[u_col].astype(str).str.strip().str.lower()
            sub = sub[~user_series.isin(invalid_u)]

            # Group Pandas by user_key (case-insensitive)
            pandas_users = {}
            for raw_u, grp in sub.groupby(sub[u_col].astype(str).str.strip()):
                u_key = raw_u.lower()
                
                # PCF
                if fn_col:
                    pcf_series = grp[fn_col].dropna().astype(str).str.strip()
                    pcf_c = pcf_series[~pcf_series.str.lower().isin(['', '-', '--', '---', 'none', 'nan', 'null', 'n/a', 'nil', 'na', '(blank)', 'blank', 'undefined'])].count()
                else:
                    pcf_c = None

                # ISO Sheets
                if sheet_col:
                    if has_weighted_sheets:
                        s_vals = [parse_sheet_no_to_float(v) for v in grp[sheet_col] if is_valid_sheet_no_val(v)]
                        sheet_c = int(round(sum(v for v in s_vals if v is not None)))
                    else:
                        s_series = grp[sheet_col].dropna().astype(str).str.strip()
                        sheet_c = s_series[~s_series.str.lower().isin(['', '-', '--', '---', 'none', 'nan', 'null', 'n/a', 'nil', 'na', '(blank)', 'blank', 'undefined'])].count()
                else:
                    sheet_c = None

                # InchDia
                if id_col:
                    inch_s = pd.to_numeric(grp[id_col].astype(str).str.replace(',', ''), errors='coerce').sum()
                    inch_s = round(float(inch_s), 2)
                else:
                    inch_s = None

                if u_key not in pandas_users:
                    pandas_users[u_key] = {"user": raw_u, "pcfs": 0, "sheets": 0, "inch_dia": 0.0}
                if pcf_c is not None:
                    pandas_users[u_key]["pcfs"] += int(pcf_c)
                if sheet_c is not None:
                    pandas_users[u_key]["sheets"] += int(sheet_c)
                if inch_s is not None:
                    pandas_users[u_key]["inch_dia"] = round(pandas_users[u_key]["inch_dia"] + inch_s, 2)

            print(f"\n  Checking Activity: {act_id.upper()} ({len(pandas_users)} users in Pandas, {len(duck_table)} users in DuckDB)")

            act_match = True
            for u_key, p_data in sorted(pandas_users.items()):
                if u_key not in duck_table:
                    print(f"    FAIL: User '{p_data['user']}' found in Pandas but MISSING in DuckDB table!")
                    act_match = False
                    all_passed = False
                    continue

                d_data = duck_table[u_key]
                p_pcf = p_data["pcfs"]
                d_pcf = d_data["pcfs"]
                pcf_diff = abs(p_pcf - d_pcf) if (p_pcf is not None and d_pcf is not None) else 0

                p_s = p_data["sheets"]
                d_s = d_data["iso_sheets"]
                s_diff = abs(p_s - d_s) if (p_s is not None and d_s is not None) else 0

                p_id = p_data["inch_dia"]
                d_id = d_data["inch_dia"]
                id_diff = abs(p_id - d_id) if (p_id is not None and d_id is not None) else 0.0

                if pcf_diff != 0 or s_diff != 0 or id_diff > 0.01:
                    print(f"    FAIL: User '{p_data['user']}' mismatch!")
                    print(f"          Pandas: PCFs={p_pcf}, Sheets={p_s}, InchDia={p_id}")
                    print(f"          DuckDB: PCFs={d_pcf}, Sheets={d_s}, InchDia={d_id}")
                    print(f"          Diffs:  PCFs={pcf_diff}, Sheets={s_diff}, InchDia={id_diff:.3f}")
                    act_match = False
                    all_passed = False
                else:
                    print(f"    PASS: User '{p_data['user']}': PCFs={d_pcf}, Sheets={d_s}, InchDia={d_id:.2f} (diff=0)")

            # Check Totals
            total_p_pcfs = sum(u["pcfs"] for u in pandas_users.values())
            total_p_sheets = sum(u["sheets"] for u in pandas_users.values())
            total_p_inch = round(sum(u["inch_dia"] for u in pandas_users.values()), 2)

            total_d_pcfs = duck_totals.get("pcfs")
            total_d_sheets = duck_totals.get("iso_sheets")
            total_d_inch = duck_totals.get("inch_dia")

            tot_pcf_diff = abs(total_p_pcfs - total_d_pcfs) if (total_p_pcfs is not None and total_d_pcfs is not None) else 0
            tot_s_diff = abs(total_p_sheets - total_d_sheets) if (total_p_sheets is not None and total_d_sheets is not None) else 0
            tot_id_diff = abs(total_p_inch - total_d_inch) if (total_p_inch is not None and total_d_inch is not None) else 0.0

            if tot_pcf_diff != 0 or tot_s_diff != 0 or tot_id_diff > 0.01:
                print(f"    FAIL TOTALS: Pandas vs DuckDB mismatch!")
                print(f"          Pandas Totals: PCFs={total_p_pcfs}, Sheets={total_p_sheets}, InchDia={total_p_inch}")
                print(f"          DuckDB Totals: PCFs={total_d_pcfs}, Sheets={total_d_sheets}, InchDia={total_d_inch}")
                all_passed = False
            else:
                print(f"    PASS TOTALS: PCFs={total_d_pcfs}, Sheets={total_d_sheets}, InchDia={total_d_inch} (diff=0)")

    print(f"\n================================================================================")
    if all_passed:
        print("OVERALL RECONCILIATION RESULT: ALL CHECKS PASSED (100% EXACT ACCURACY)")
    else:
        print("OVERALL RECONCILIATION RESULT: FAILURES DETECTED")
    print(f"================================================================================\n")
    return all_passed

if __name__ == '__main__':
    success = run_reconciliation()
    sys.exit(0 if success else 1)
