import os, sys, json, math, random
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(SCRIPT_DIR, "dataset")

os.makedirs(DATASET_DIR, exist_ok=True)

def build_hand_pose(thumb_state, index_state, middle_state, ring_state, pinky_state):
    """
    Constructs 21 3D landmarks (x, y, z) centered at wrist (0.5, 0.8, 0.0)
    finger_state: 1.0 (fully extended), 0.0 (fully curled/folded into palm)
    """
    wrist = [0.5, 0.8, 0.0]
    pts = [wrist]

    def make_finger(base_x, base_y, length, angle_deg, is_extended):
        rad = math.radians(angle_deg)
        dx, dy = math.sin(rad), -math.cos(rad)
        
        mcp = [base_x, base_y, 0.0]
        
        if is_extended > 0.5:
            pip = [base_x + dx * length * 0.35, base_y + dy * length * 0.35, 0.0]
            dip = [base_x + dx * length * 0.70, base_y + dy * length * 0.70, 0.0]
            tip = [base_x + dx * length * 1.00, base_y + dy * length * 1.00, 0.0]
        else:
            pip = [base_x + dx * length * 0.25, base_y + dy * length * 0.20, -0.05]
            dip = [base_x + dx * length * 0.15, base_y + dy * length * 0.35, -0.08]
            tip = [base_x + dx * length * 0.05, base_y + dy * length * 0.45, -0.05]
        return [mcp, pip, dip, tip]

    # 1. Thumb (1, 2, 3, 4)
    if thumb_state > 0.5:
        pts.extend([[0.42, 0.74, 0.0], [0.36, 0.65, 0.0], [0.30, 0.55, 0.0], [0.24, 0.45, 0.0]])
    else:
        pts.extend([[0.45, 0.75, 0.0], [0.46, 0.68, 0.0], [0.48, 0.64, 0.0], [0.52, 0.62, 0.0]])

    # 2. Index (5, 6, 7, 8)
    pts.extend(make_finger(0.44, 0.60, 0.40, -10, index_state))

    # 3. Middle (9, 10, 11, 12)
    pts.extend(make_finger(0.50, 0.58, 0.44, 0, middle_state))

    # 4. Ring (13, 14, 15, 16)
    pts.extend(make_finger(0.56, 0.60, 0.40, 10, ring_state))

    # 5. Pinky (17, 18, 19, 20)
    pts.extend(make_finger(0.62, 0.63, 0.34, 20, pinky_state))

    return np.array(pts, dtype=np.float32)


def get_base_landmarks(gesture_name):
    if gesture_name == "good":
        # Thumbs UP ONLY (Thumb=1, Index=0, Middle=0, Ring=0, Pinky=0)
        pts = build_hand_pose(1.0, 0.0, 0.0, 0.0, 0.0)
        pts[4] = [0.45, 0.20, 0.0]
        pts[3] = [0.44, 0.35, 0.0]
        pts[2] = [0.43, 0.50, 0.0]

    elif gesture_name == "you":
        # Index Pointing ONLY (Thumb=0, Index=1, Middle=0, Ring=0, Pinky=0)
        pts = build_hand_pose(0.0, 1.0, 0.0, 0.0, 0.0)

    elif gesture_name == "no":
        # Index AND Middle Extended together (Thumb=0, Index=1, Middle=1, Ring=0, Pinky=0)
        pts = build_hand_pose(0.0, 1.0, 1.0, 0.0, 0.0)

    elif gesture_name == "i_love_you":
        # ILY: Thumb, Index, AND Pinky Extended (Thumb=1, Index=1, Middle=0, Ring=0, Pinky=1)
        pts = build_hand_pose(1.0, 1.0, 0.0, 0.0, 1.0)

    elif gesture_name == "hello":
        # ALL 5 fingers Open & Wide Spread (Thumb=1, Index=1, Middle=1, Ring=1, Pinky=1)
        pts = build_hand_pose(1.0, 1.0, 1.0, 1.0, 1.0)

    elif gesture_name == "yes":
        # Closed Fist (Thumb=0, Index=0, Middle=0, Ring=0, Pinky=0)
        pts = build_hand_pose(0.0, 0.0, 0.0, 0.0, 0.0)

    elif gesture_name == "namaste":
        # All 4 fingers Together Extended Upwards, Thumb pressed close
        pts = build_hand_pose(0.0, 1.0, 1.0, 1.0, 1.0)
        pts[4] = [0.44, 0.40, 0.0]

    elif gesture_name == "thank_you":
        pts = build_hand_pose(0.0, 1.0, 1.0, 1.0, 1.0)
        pts[8][1] += 0.10; pts[12][1] += 0.10; pts[16][1] += 0.10; pts[20][1] += 0.10

    elif gesture_name == "help":
        pts = build_hand_pose(1.0, 1.0, 1.0, 1.0, 1.0)
        pts[4] = [0.42, 0.28, 0.0]
        pts[8][1] = 0.50; pts[12][1] = 0.50; pts[16][1] = 0.50; pts[20][1] = 0.50

    elif gesture_name == "how_are_you":
        pts = build_hand_pose(0.5, 0.8, 0.8, 0.8, 0.8)

    elif gesture_name == "agree":
        pts = build_hand_pose(1.0, 1.0, 0.0, 0.0, 0.0)

    elif gesture_name == "please":
        pts = build_hand_pose(0.8, 1.0, 1.0, 1.0, 0.8)
        pts[:, 0] -= 0.05

    elif gesture_name == "sorry":
        pts = build_hand_pose(0.0, 0.0, 0.0, 0.0, 0.0)
        pts[:, 0] -= 0.05

    elif gesture_name == "morning":
        pts = build_hand_pose(0.3, 1.0, 1.0, 1.0, 1.0)

    elif gesture_name == "None":
        # Random non-gestures / relaxed hand positions
        pts = build_hand_pose(
            random.choice([0.0, 0.5, 1.0]),
            random.choice([0.0, 0.5]),
            random.choice([0.0, 0.5, 1.0]),
            random.choice([0.0, 0.5, 1.0]),
            random.choice([0.0, 0.5, 1.0])
        )
    else:
        pts = build_hand_pose(0.5, 0.5, 0.5, 0.5, 0.5)

    return pts


GESTURES = [
    "hello", "good", "morning", "namaste", "thank_you", "help", 
    "yes", "no", "i_love_you", "how_are_you", "agree", "you", "please", "sorry", "None"
]

SAMPLES_PER_GESTURE = 300

print("Generating high-precision canonical ISL landmark dataset...")

for gesture in GESTURES:
    g_dir = os.path.join(DATASET_DIR, gesture)
    os.makedirs(g_dir, exist_ok=True)

    for i in range(SAMPLES_PER_GESTURE):
        base_lms = get_base_landmarks(gesture).copy()
        
        # 1. Left/Right hand mirroring (50% chance to flip horizontal)
        if random.random() < 0.5:
            base_lms[:, 0] = 1.0 - base_lms[:, 0]
        
        # 2. Controlled 2D/3D rotation jitter (-25 to +25 degrees)
        angle = math.radians(random.uniform(-25, 25))
        cos_a, sin_a = math.cos(angle), math.sin(angle)
        
        wrist = base_lms[0].copy()
        base_lms -= wrist
        
        xy = base_lms[:, :2]
        new_x = xy[:, 0] * cos_a - xy[:, 1] * sin_a
        new_y = xy[:, 0] * sin_a + xy[:, 1] * cos_a
        base_lms[:, 0] = new_x
        base_lms[:, 1] = new_y
        
        # 3. Scale variation (0.80 to 1.20)
        scale = random.uniform(0.80, 1.20)
        base_lms *= scale
        
        # 4. Translation shift
        base_lms += wrist + np.random.uniform(-0.03, 0.03, (1, 3))
        
        # 5. Gaussian landmark jitter
        base_lms += np.random.normal(0, 0.003, base_lms.shape)
        
        sample_file = os.path.join(g_dir, f"sample_{i:04d}.json")
        data = [{"x": float(p[0]), "y": float(p[1]), "z": float(p[2])} for p in base_lms]
        with open(sample_file, "w") as f:
            json.dump(data, f)

print(f"[OK] Successfully generated {len(GESTURES)} gesture classes with {SAMPLES_PER_GESTURE} samples each!")
