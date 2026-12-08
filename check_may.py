import sys, os, glob
sys.path.insert(0, os.path.abspath('backend'))
from data_processor import MultiProjectDataProcessor

for folder in [r'D:\sample', r'D:\simple']:
    files = glob.glob(os.path.join(folder, '*.xlsx'))
    for f in files:
        if os.path.basename(f).startswith('~$'): continue
        try:
            dp = MultiProjectDataProcessor()
            dp.load_files([f], sheet_name='Main')
            for p in dp.projects_meta:
                pname = p.get('project_name')
                prod = dp.get_user_productivity(project_name=pname, activity='fmr')
                m_sum = prod.get('monthly_productivity_summary') or prod.get('monthly_summary') or []
                for m in m_sum:
                    mon = str(m.get('month') or m.get('label'))
                    if 'May' in mon:
                        print(f"FILE: {os.path.basename(f)} | PROJ: {pname} | MONTH: {mon} | inch_dia: {m.get('inch_dia')} | sheets: {m.get('sheets')} | pcfs: {m.get('pcfs')}")
        except Exception as e:
            print(f"Error loading {os.path.basename(f)}: {e}")
