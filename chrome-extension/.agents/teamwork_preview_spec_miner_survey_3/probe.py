import subprocess
import time
import urllib.request
import json
import websocket

chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
ext_dir = r"C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension"
user_data = r"C:\Users\muthu\AppData\Local\Temp\chrome_cdp_probe4"

cmd = [
    chrome_path,
    "--headless=new",
    "--remote-debugging-port=9223",
    "--remote-debugging-address=127.0.0.1",
    f"--user-data-dir={user_data}",
    f"--load-extension={ext_dir}",
    "about:blank"
]

proc = subprocess.Popen(cmd)
time.sleep(3)
try:
    req = urllib.request.urlopen("http://127.0.0.1:9223/json/version")
    ver = json.loads(req.read().decode())
    ws_url = ver.get("webSocketDebuggerUrl")
    print("Browser WebSocket URL:", ws_url)
    
    # Connect to browser target
    ws = websocket.create_connection(ws_url)
    msg_id = 1
    
    # Target.getTargets
    ws.send(json.dumps({"id": msg_id, "method": "Target.getTargets"}))
    resp = json.loads(ws.recv())
    print("\nAll Targets:")
    for t in resp.get("result", {}).get("targetInfos", []):
        print("TargetInfo:", t.get("type"), t.get("title"), t.get("url"))
        
    ws.close()
except Exception as e:
    print("CDP WS error:", e)
finally:
    proc.terminate()
