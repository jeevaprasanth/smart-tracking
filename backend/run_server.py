import os
import sys
import argparse
import multiprocessing

# Add backend directory to sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

if __name__ == "__main__":
    multiprocessing.freeze_support()

    parser = argparse.ArgumentParser(description="Smart Tracking Desktop Backend Engine")
    parser.add_argument("--port", type=int, default=None, help="Server port")
    parser.add_argument("--host", type=str, default=os.environ.get("DIATRACK_HOST", "0.0.0.0"), help="Server host (0.0.0.0 for LAN multi-PC access)")
    parser.add_argument("--data-dir", type=str, default=None, help="AppData directory")
    args = parser.parse_args()

    print("[Startup][Backend] Resolving Python/FastAPI runtime...", flush=True)
    if args.data_dir:
        os.environ["DIATRACK_DATA_DIR"] = args.data_dir
        os.environ["SMART_TRACKING_DATA_DIR"] = args.data_dir

    from main import app, get_available_port, logger
    import auth
    import uvicorn
    import json
    import socket
    import urllib.request
    import atexit
    import time

    logger.info(f"[Startup][Backend] FastAPI initialized. Data dir: {auth.DATA_DIR}")
    db_check = auth.check_db_health()
    if db_check.get("ok"):
        logger.info(f"[Startup][Database] Connected to SQLite: {db_check.get('db_path')}")
    else:
        logger.error(f"[Startup][Database] SQLite connection failed: {db_check.get('error')}")

    def check_instance_healthy(check_port: int, check_host: str = "127.0.0.1") -> bool:
        probe_host = "127.0.0.1" if check_host in ("0.0.0.0", "") else check_host
        try:
            req = urllib.request.Request(
                f"http://{probe_host}:{check_port}/api/health",
                headers={"User-Agent": "DiaTrack-Probe"}
            )
            with urllib.request.urlopen(req, timeout=1.2) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    return bool(data and (data.get("status") in ("healthy", "degraded") or "app" in data))
        except Exception:
            pass
        return False

    def can_bind_port(check_port: int, check_host: str = "0.0.0.0") -> bool:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((check_host, check_port))
                return True
            except OSError:
                return False

    def write_port_file(active_port: int, active_host: str, active_pid: int, status: str = "ready"):
        appdata = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), "AppData", "Roaming")
        for dir_name in ["Smart Tracking", "Smart Spooling", "DiaTrack"]:
            try:
                target_dir = os.path.join(appdata, dir_name)
                os.makedirs(target_dir, exist_ok=True)
                port_file = os.path.join(target_dir, "backend_port.json")
                with open(port_file, "w", encoding="utf-8") as pf:
                    json.dump({"port": active_port, "host": active_host, "pid": active_pid, "status": status}, pf)
            except Exception:
                pass
        try:
            port_file = os.path.join(auth.DATA_DIR, "backend_port.json")
            with open(port_file, "w", encoding="utf-8") as pf:
                json.dump({"port": active_port, "host": active_host, "pid": active_pid, "status": status}, pf)
        except Exception as e:
            logger.warning(f"Could not write port file: {e}")

    # Determine desired port
    target_port = args.port or 8001
    bind_host = args.host

    # 1. If target port is free to bind, bind and start immediately!
    if can_bind_port(target_port, bind_host):
        chosen_port = target_port
    elif bind_host == "0.0.0.0" and can_bind_port(target_port, "127.0.0.1"):
        logger.warning(f"[Startup][Backend] Cannot bind 0.0.0.0:{target_port}; falling back to 127.0.0.1:{target_port}")
        bind_host = "127.0.0.1"
        chosen_port = target_port
    # 2. If target port is already occupied, check if it's a healthy backend
    elif check_instance_healthy(target_port, bind_host):
        print(f"SMART_TRACKING_SERVER_READY_PORT={target_port}", flush=True)
        print(f"SMART_SPOOLING_SERVER_READY_PORT={target_port}", flush=True)
        print(f"DIATRACK_SERVER_READY_PORT={target_port}", flush=True)
        logger.info(f"Smart Tracking backend engine is already healthy on http://{bind_host}:{target_port}. Reusing running engine.")
        write_port_file(target_port, bind_host, os.getpid(), "ready")
        try:
            while check_instance_healthy(target_port, bind_host):
                time.sleep(2)
        except (KeyboardInterrupt, SystemExit):
            pass
        # When previous instance closes, take over the port
        if can_bind_port(target_port, bind_host):
            chosen_port = target_port
        else:
            chosen_port = get_available_port(start_port=target_port + 1)
    else:
        logger.warning(f"[Startup][Backend] Port {target_port} is already in use; selecting next available port...")
        chosen_port = get_available_port(start_port=target_port + 1)

    print(f"SMART_TRACKING_SERVER_READY_PORT={chosen_port}", flush=True)
    print(f"SMART_SPOOLING_SERVER_READY_PORT={chosen_port}", flush=True)
    print(f"DIATRACK_SERVER_READY_PORT={chosen_port}", flush=True)
    logger.info(f"[Startup][Backend] Starting Smart Tracking Desktop Backend Engine on http://{bind_host}:{chosen_port}")

    # Write port file for Electron and Vite dynamic discovery
    write_port_file(chosen_port, bind_host, os.getpid(), "ready")

    # Cleanup handler when exiting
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

    # Run uvicorn with reload=False for desktop production stability
    try:
        uvicorn.run(app, host=bind_host, port=chosen_port, reload=False, access_log=False)
    except OSError as port_err:
        logger.error(f"[Startup][Backend] Failed to bind port {chosen_port} on {bind_host}: {port_err}")
        sys.exit(2)
    except Exception as run_err:
        logger.error(f"[Startup][Backend] Fatal uvicorn startup error: {run_err}", exc_info=True)
        sys.exit(1)
    finally:
        cleanup_on_exit()
