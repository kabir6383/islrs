import os, sys, json, math, random
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder

# ── Paths ──────────────────────────────────────────────────────────────────────
SCRIPT_DIR       = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR      = os.path.join(SCRIPT_DIR, "dataset")
OUTPUT_PATH      = os.path.join(SCRIPT_DIR, "assets", "model_weights.json")
CHROME_EXT_JSON  = os.path.join(SCRIPT_DIR, "chrome-extension", "model_weights.json")
CHROME_EXT_JS    = os.path.join(SCRIPT_DIR, "chrome-extension", "model_weights.js")

# ── Hyper-parameters ───────────────────────────────────────────────────────────
HIDDEN_LAYERS   = [256, 128]
EPOCHS          = 100
LR              = 0.005
LR_DECAY        = 0.99
BATCH_SIZE      = 256
DROPOUT         = 0.20
AUG_FACTOR      = 5
NONE_RATIO      = 0.15

# ══════════════════════════════════════════════════════════════════════════════
# 1. 80-D CANONICAL HAND FEATURE EXTRACTION
# ══════════════════════════════════════════════════════════════════════════════

def canonicalize_landmarks(raw_pts):
    coords = []
    for lm in raw_pts:
        if hasattr(lm, 'x'):
            coords.append((lm.x, lm.y))
        elif isinstance(lm, dict):
            coords.append((lm['x'], lm['y']))
        else:
            coords.append((lm[0], lm[1]))

    bx, by = coords[0]
    mx, my = coords[9][0] - bx, coords[9][1] - by
    scale = math.sqrt(mx*mx + my*my) or 1e-6

    angle = math.atan2(my, mx)
    rot_angle = -math.pi/2 - angle
    cos_a, sin_a = math.cos(rot_angle), math.sin(rot_angle)

    pts = []
    for x, y in coords:
        tx, ty = (x - bx) / scale, (y - by) / scale
        rx = tx * cos_a - ty * sin_a
        ry = tx * sin_a + ty * cos_a
        pts.append([rx, ry])

    # Flip X if Index MCP (5) is to the right of Pinky MCP (17)
    if pts[5][0] > pts[17][0]:
        for i in range(len(pts)):
            pts[i][0] = -pts[i][0]

    return pts, scale


def extract_features(raw_pts):
    if not raw_pts or len(raw_pts) < 21:
        return None

    coords, scale = canonicalize_landmarks(raw_pts)
    bx, by = 0.0, 0.0

    feats = []
    # 1. 42 Canonical relative coords
    for x, y in coords:
        feats += [x, y]

    # 2. 21 Wrist distances
    for x, y in coords:
        d = math.sqrt(x**2 + y**2)
        feats.append(d)

    # 3. 5 fingertip pair distances
    pairs = [(4,8), (8,12), (12,16), (16,20), (4,20)]
    for p1, p2 in pairs:
        d = math.sqrt((coords[p1][0]-coords[p2][0])**2 + (coords[p1][1]-coords[p2][1])**2)
        feats.append(d)

    # 4. 5 finger extension angles
    finger_indices = [(0, 2, 4), (0, 5, 8), (0, 9, 12), (0, 13, 16), (0, 17, 20)]
    for w, m, t in finger_indices:
        v1 = (coords[m][0] - coords[w][0], coords[m][1] - coords[w][1])
        v2 = (coords[t][0] - coords[m][0], coords[t][1] - coords[m][1])
        dot = v1[0]*v2[0] + v1[1]*v2[1]
        mag1 = math.sqrt(v1[0]**2 + v1[1]**2) or 1e-6
        mag2 = math.sqrt(v2[0]**2 + v2[1]**2) or 1e-6
        cos_theta = max(-1.0, min(1.0, dot / (mag1 * mag2)))
        feats.append(math.acos(cos_theta))

    # 5. 5 Finger Extension Ratios (tip_wrist_dist / mcp_wrist_dist)
    ext_pairs = [(4, 2), (8, 5), (12, 9), (16, 13), (20, 17)]
    for tip_idx, mcp_idx in ext_pairs:
        d_tip = math.sqrt(coords[tip_idx][0]**2 + coords[tip_idx][1]**2)
        d_mcp = math.sqrt(coords[mcp_idx][0]**2 + coords[mcp_idx][1]**2) or 1e-6
        feats.append(d_tip / d_mcp)

    # 6. 2 Hand Aspect / Geometry Ratios
    d_pinky_index_mcp = math.sqrt((coords[17][0]-coords[5][0])**2 + (coords[17][1]-coords[5][1])**2)
    d_middle_wrist = math.sqrt(coords[12][0]**2 + coords[12][1]**2)
    feats.append(d_pinky_index_mcp)
    feats.append(d_middle_wrist)

    return feats  # Length = 80


def load_dataset():
    X, y = [], []
    raw_dirs = sorted(os.listdir(DATASET_DIR))

    print(f"\n  Dataset root : {DATASET_DIR}", flush=True)
    print(f"  Directories  : {raw_dirs}\n", flush=True)

    for raw_cls in raw_dirs:
        cls_dir = os.path.join(DATASET_DIR, raw_cls)
        if not os.path.isdir(cls_dir) or " " in raw_cls:
            continue

        cls = raw_cls.replace(" ", "_")
        files = os.listdir(cls_dir)
        sample_count = 0

        for fname in files:
            fpath = os.path.join(cls_dir, fname)
            if fname.endswith(".json"):
                try:
                    with open(fpath, "r") as f:
                        data = json.load(f)
                    vec = extract_features(data)
                    if vec:
                        X.append(vec)
                        y.append(cls)
                        sample_count += 1
                except Exception:
                    pass

        if sample_count > 0:
            print(f"  [{cls:<15s}] -> {sample_count} landmark samples loaded", flush=True)

    return np.array(X, dtype=np.float32), np.array(y)


def augment(X, y, factor=AUG_FACTOR):
    Xa, ya = list(X), list(y)
    for _ in range(factor - 1):
        for feat, label in zip(X, y):
            feat = np.array(feat, dtype=np.float32)
            feat += np.random.normal(0, 0.005, feat.shape)
            scale_j = np.random.uniform(0.95, 1.05)
            feat[:68] *= scale_j
            Xa.append(feat.tolist())
            ya.append(label)
    return np.array(Xa, dtype=np.float32), np.array(ya)


def add_none_class(X, y, ratio=NONE_RATIO):
    n_none = max(20, int(len(X) * ratio))
    none_X = np.random.uniform(-0.05, 0.05, (n_none, X.shape[1])).astype(np.float32)
    none_y = np.array(["None"] * n_none)
    return np.vstack([X, none_X]), np.concatenate([y, none_y])


def relu(x): return np.maximum(0, x)
def softmax(x):
    e = np.exp(x - np.max(x, axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)

class MLP:
    def __init__(self, layer_sizes, dropout=DROPOUT):
        self.weights = []
        self.biases = []
        self.dropout = dropout
        for i in range(len(layer_sizes)-1):
            n_in, n_out = layer_sizes[i], layer_sizes[i+1]
            w = np.random.randn(n_in, n_out).astype(np.float32) * math.sqrt(2/n_in)
            b = np.zeros(n_out, dtype=np.float32)
            self.weights.append(w)
            self.biases.append(b)

    def forward(self, X, training=True):
        self.acts = [X]
        cur = X
        for i, (w, b) in enumerate(zip(self.weights, self.biases)):
            cur = cur @ w + b
            if i < len(self.weights) - 1:
                cur = relu(cur)
                if training and self.dropout > 0:
                    mask = (np.random.rand(*cur.shape) > self.dropout) / (1 - self.dropout)
                    cur = cur * mask
            self.acts.append(cur)
        return softmax(cur)

    def loss_and_grad(self, X, y_onehot, class_weights_vec):
        probs = self.forward(X, training=True)
        log_probs = np.log(probs + 1e-9)
        sample_w = class_weights_vec[np.argmax(y_onehot, axis=1)]
        loss = -np.mean(sample_w * np.sum(y_onehot * log_probs, axis=1))
        delta = (probs - y_onehot) / X.shape[0]
        grads_w, grads_b = [], []
        for i in reversed(range(len(self.weights))):
            gw = self.acts[i].T @ delta
            gb = delta.sum(axis=0)
            grads_w.insert(0, gw)
            grads_b.insert(0, gb)
            if i > 0:
                delta = delta @ self.weights[i].T
                delta[self.acts[i] <= 0] = 0
        return loss, grads_w, grads_b

    def train(self, X_tr, y_tr, X_val, y_val, le, class_weights):
        n_classes = len(le.classes_)
        y_onehot = np.eye(n_classes, dtype=np.float32)[y_tr]
        cw_vec = class_weights
        lr = LR
        m_w = [np.zeros_like(w) for w in self.weights]
        v_w = [np.zeros_like(w) for w in self.weights]
        m_b = [np.zeros_like(b) for b in self.biases]
        v_b = [np.zeros_like(b) for b in self.biases]
        beta1, beta2, eps = 0.9, 0.999, 1e-8
        t = 0

        best_val_acc = 0
        best_weights = [w.copy() for w in self.weights]
        best_biases = [b.copy() for b in self.biases]

        n = X_tr.shape[0]
        for epoch in range(1, EPOCHS+1):
            idx = np.random.permutation(n)
            X_s, y_s, yoh_s = X_tr[idx], y_tr[idx], y_onehot[idx]

            for start in range(0, n, BATCH_SIZE):
                xb = X_s[start:start+BATCH_SIZE]
                yb = yoh_s[start:start+BATCH_SIZE]
                cw = cw_vec[y_s[start:start+BATCH_SIZE]]
                _, gw, gb = self.loss_and_grad(xb, yb, cw)
                t += 1
                for i in range(len(self.weights)):
                    m_w[i] = beta1*m_w[i] + (1-beta1)*gw[i]
                    v_w[i] = beta2*v_w[i] + (1-beta2)*gw[i]**2
                    m_b[i] = beta1*m_b[i] + (1-beta1)*gb[i]
                    v_b[i] = beta2*v_b[i] + (1-beta2)*gb[i]**2
                    mw_hat = m_w[i] / (1 - beta1**t)
                    vw_hat = v_w[i] / (1 - beta2**t)
                    mb_hat = m_b[i] / (1 - beta1**t)
                    vb_hat = v_b[i] / (1 - beta2**t)
                    self.weights[i] -= lr * mw_hat / (np.sqrt(vw_hat) + eps)
                    self.biases[i]  -= lr * mb_hat / (np.sqrt(vb_hat) + eps)

            lr *= LR_DECAY

            if epoch % 20 == 0 or epoch == EPOCHS:
                val_pred = np.argmax(self.forward(X_val, training=False), axis=1)
                val_acc = np.mean(val_pred == y_val)
                tr_pred = np.argmax(self.forward(X_tr, training=False), axis=1)
                tr_acc = np.mean(tr_pred == y_tr)
                print(f"  Epoch {epoch:4d}/{EPOCHS} lr={lr:.5f} train_acc={tr_acc:.3f} val_acc={val_acc:.3f}", flush=True)
                if val_acc >= best_val_acc:
                    best_val_acc = val_acc
                    best_weights = [w.copy() for w in self.weights]
                    best_biases  = [b.copy() for b in self.biases]

        print(f"\n[OK] Best validation accuracy: {best_val_acc*100:.2f}%", flush=True)
        self.weights = best_weights
        self.biases  = best_biases


def export_model(model, classes, mean, std):
    layers = []
    for w, b in zip(model.weights, model.biases):
        layers.append({
            "w": w.tolist(),
            "b": b.tolist()
        })
    payload = {
        "classes": list(classes),
        "mean": mean.tolist(),
        "std": std.tolist(),
        "layers": layers
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(payload, f)
    print(f"[SAVED] {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)/1e3:.1f} KB)", flush=True)

    os.makedirs(os.path.dirname(CHROME_EXT_JSON), exist_ok=True)
    with open(CHROME_EXT_JSON, "w") as f:
        json.dump(payload, f)
    print(f"[SAVED] {CHROME_EXT_JSON} ({os.path.getsize(CHROME_EXT_JSON)/1e3:.1f} KB)", flush=True)

    with open(CHROME_EXT_JS, "w") as f:
        f.write("window.MODEL_WEIGHTS = " + json.dumps(payload) + ";\n")
    print(f"[SAVED] {CHROME_EXT_JS} ({os.path.getsize(CHROME_EXT_JS)/1e3:.1f} KB)", flush=True)


if __name__ == "__main__":
    random.seed(42); np.random.seed(42)

    print("=" * 60, flush=True)
    print("  STEP 1 / 4 — Extracting landmarks", flush=True)
    print("=" * 60, flush=True)
    X_raw, y_raw = load_dataset()
    if len(X_raw) == 0:
        sys.exit("❌ No landmark samples loaded. Run generate_dataset.py first.")
    print(f"\n  Raw samples: {len(X_raw)} | Feature dim: {X_raw.shape[1]}", flush=True)

    print("\n" + "=" * 60, flush=True)
    print("  STEP 2 / 4 — Data augmentation & Feature Standardization", flush=True)
    print("=" * 60, flush=True)
    X_aug, y_aug = augment(X_raw, y_raw, factor=AUG_FACTOR)
    X_aug, y_aug = add_none_class(X_aug, y_aug)
    print(f"  Augmented total samples: {len(X_aug)}", flush=True)

    le = LabelEncoder()
    y_enc = le.fit_transform(y_aug)
    n_classes = len(le.classes_)
    print(f"  Classes ({n_classes}): {list(le.classes_)}", flush=True)

    classes_present, counts = np.unique(y_enc, return_counts=True)
    cw = np.ones(n_classes, dtype=np.float32)
    total_samples = len(y_enc)
    for cls_idx, count in zip(classes_present, counts):
        cw[cls_idx] = total_samples / (len(classes_present) * count)

    X_tr, X_val, y_tr, y_val = train_test_split(
        X_aug, y_enc, test_size=0.15, random_state=42, stratify=y_enc)

    mean = np.mean(X_tr, axis=0)
    std = np.std(X_tr, axis=0) + 1e-6

    X_tr = (X_tr - mean) / std
    X_val = (X_val - mean) / std

    print(f"  Train samples: {len(X_tr)} | Validation samples: {len(X_val)}", flush=True)

    print("\n" + "=" * 60, flush=True)
    print("  STEP 3 / 4 — Training MLP Neural Network", flush=True)
    print("=" * 60, flush=True)
    n_feat = X_tr.shape[1]
    layer_sizes = [n_feat] + HIDDEN_LAYERS + [n_classes]
    print(f"  Network Architecture: {layer_sizes}", flush=True)

    model = MLP(layer_sizes)
    model.train(X_tr, y_tr, X_val, y_val, le, cw)

    print("\n" + "=" * 60, flush=True)
    print("  STEP 4 / 4 — Final Evaluation & Weight Export", flush=True)
    print("=" * 60, flush=True)
    preds = np.argmax(model.forward(X_val, training=False), axis=1)
    final_acc = np.mean(preds == y_val)
    print(f"  Overall Validation Accuracy: {final_acc*100:.2f}%", flush=True)

    for idx, cls in enumerate(le.classes_):
        mask = y_val == idx
        if mask.sum() == 0: continue
        cls_acc = np.mean(preds[mask] == idx)
        print(f"    {cls:<20s} {cls_acc*100:.1f}% ({mask.sum()} samples)", flush=True)

    export_model(model, le.classes_, mean, std)
    print("\n[DONE] Retraining complete! All assets & extension model files updated.\n", flush=True)
