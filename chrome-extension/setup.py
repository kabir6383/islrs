import os
import shutil
import urllib.request

print("Starting SignBridge Chrome Extension Environment Setup...")

# Define paths
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
EXTENSION_DIR = SCRIPT_DIR

LIBS_DIR = os.path.join(EXTENSION_DIR, "libs")
EXT_ASSETS_DIR = os.path.join(EXTENSION_DIR, "assets")
SRC_ASSETS_DIR = os.path.join(PROJECT_ROOT, "assets")

# Ensure target directories exist
os.makedirs(LIBS_DIR, exist_ok=True)
os.makedirs(EXT_ASSETS_DIR, exist_ok=True)

# List of MediaPipe libraries to download
libs_to_download = {
    "hands.js": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands.js",
    "camera_utils.js": "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@0.3.1640029074/camera_utils.js",
    "hands_solution_packed_assets_loader.js": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_packed_assets_loader.js",
    "hands_solution_packed_assets.data": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_packed_assets.data",
    "hands_solution_simd_wasm_bin.js": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_simd_wasm_bin.js",
    "hands_solution_simd_wasm_bin.wasm": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_simd_wasm_bin.wasm",
    "hands_solution_wasm_bin.js": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_wasm_bin.js",
    "hands_solution_wasm_bin.wasm": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands_solution_wasm_bin.wasm",
    "hands.binarypb": "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands.binarypb"
}

print("\nDownloading MediaPipe tracking libraries...")
for filename, url in libs_to_download.items():
    dest_path = os.path.join(LIBS_DIR, filename)
    if not os.path.exists(dest_path):
        try:
            print(f"  Downloading {filename} from {url}...")
            urllib.request.urlretrieve(url, dest_path)
            print(f"  [OK] {filename} downloaded successfully.")
        except Exception as e:
            print(f"  [ERROR] Error downloading {filename}: {e}")
    else:
        print(f"  [OK] {filename} already exists.")

# List of asset media files to copy from React Native project
assets_to_copy = [
    "sign_good.mp4",
    "sign_morning.mp4",
    "sign_how_are_you.png",
    "sign_agree.jpg",
    "sign_from.jpg",
    "sign_specific.jpg",
    "sign_you.jpg"
]

print("\nCopying sign language media assets...")
for asset in assets_to_copy:
    src_path = os.path.join(SRC_ASSETS_DIR, asset)
    dest_path = os.path.join(EXT_ASSETS_DIR, asset)
    if os.path.exists(src_path):
        try:
            shutil.copy2(src_path, dest_path)
            print(f"  [OK] Copied {asset} to extension assets.")
        except Exception as e:
            print(f"  [ERROR] Error copying {asset}: {e}")
    else:
        print(f"  [WARN] Source asset '{asset}' not found at {src_path}")

# Copy model weights & create JS wrapper
print("\nCopying custom model weights...")
weights_src = os.path.join(SRC_ASSETS_DIR, "model_weights.json")
weights_dest = os.path.join(EXTENSION_DIR, "model_weights.json")
weights_js = os.path.join(EXTENSION_DIR, "model_weights.js")
if os.path.exists(weights_src):
    try:
        shutil.copy2(weights_src, weights_dest)
        print("  [OK] Copied model_weights.json to extension root.")
        
        # Read JSON and write as JS script variable
        print("  Generating model_weights.js script file...")
        with open(weights_src, 'r') as f_in:
            json_data = f_in.read()
        with open(weights_js, 'w') as f_out:
            f_out.write("window.SIGNBRIDGE_MODEL_WEIGHTS = " + json_data + ";")
        print("  [OK] Generated model_weights.js successfully.")
    except Exception as e:
        print(f"  [ERROR] Error copying or generating weights: {e}")
else:
    print(f"  [ERROR] Source model weights not found at {weights_src}")

print("\nSetup complete! All libraries and assets are prepared for SignBridge Extension.")
