# ISLRS - Indian Sign Language Recognition & Communication System

ISLRS (Indian Sign Language Recognition System) is a cross-platform React Native and Web application designed for real-time sign language recognition, text-to-speech synthesis, and bidirectional communication. The app processes live video feeds using MediaPipe Holistic hand landmark tracking and classifies gestures using an onboard neural network model.

---

## Features

- **Real-Time Sign Recognition**: Captures live video, tracks 21 hand landmarks per hand, extracts spatial geometry features, and classifies gestures.
- **Text-to-Speech Output**: Automatically converts recognized sign gestures into spoken audio using `expo-speech`.
- **Bidirectional Communication**: Supports speech-to-text input via the Web Speech API and renders corresponding sign gestures in a visual sign dictionary.
- **Sign Dictionary Media Grid**: Displays animated `.mp4` video clips and static reference images for recognized signs (`good`, `morning`, `how are you`, etc.).
- **Translation History**: Persists past translations to a Node.js/Express backend and MongoDB database.
- **Emergency SOS Alarm**: Built-in visual and audible emergency alert button with looped alarm audio.

---

## Technical Architecture

```
[ Camera / Web Feed ] 
       │
       ▼
[ MediaPipe Holistic (Iframe/WebView) ] ── (Extracts 21 Hand Landmarks)
       │
       ▼
[ Feature Extraction Pipeline ] ── (Computes 68-Element Spatial Vector)
       │
       ▼
[ Forward-Pass Neural Classifier ] ── (Loaded from model_weights.json)
       │
       ▼
[ Dashboard UI & Speech Engine ] ── (Text-to-Speech + History Sync)
       │
       ▼
[ Express & MongoDB Backend ] ── (Stores History & User Auth)
```

---

## AI Model Specifications

The gesture classification model runs directly on the client side using pre-computed layer weights stored in `assets/model_weights.json`.

- **Input Dimension**: 68 normalized features:
  - 42 features: Rotated and scaled $(x, y)$ positions of 21 hand landmarks relative to the wrist origin.
  - 21 features: Euclidean distances from each landmark to the wrist landmark.
  - 5 features: Inter-finger tip distances (Thumb-Index, Index-Middle, Middle-Ring, Ring-Pinky, Thumb-Pinky).
- **Network Architecture**: 5-layer dense feed-forward neural network:
  - Layer 0: $68 \rightarrow 1024$ (ReLU)
  - Layer 1: $1024 \rightarrow 1024$ (ReLU)
  - Layer 2: $1024 \rightarrow 1024$ (ReLU)
  - Layer 3: $1024 \rightarrow 1024$ (ReLU)
  - Layer 4: $1024 \rightarrow 4$ (Linear + Softmax)
- **Target Classes**:
  1. `None` (Idle/No sign)
  2. `good`
  3. `how are you`
  4. `morning`

---

## Project Structure

```
isl-main/
├── App.js                      # Application entry point & root state provider
├── app.json                    # Expo configuration manifest
├── package.json                # Frontend dependencies & scripts
├── assets/
│   ├── model_weights.json      # Trained 5-layer neural network parameters
│   ├── sign_good.mp4           # Visual sign resource for "good"
│   ├── sign_morning.mp4        # Visual sign resource for "morning"
│   └── sign_*.jpg / *.png      # Additional sign reference images
├── components/
│   ├── DetectionEngine.jsx     # MediaPipe Holistic wrapper & Neural Net Inference
│   ├── VideoPlayerGrid.jsx     # Sign dictionary video/image visual grid
│   └── SOSButton.jsx           # Emergency alarm trigger button
├── screens/
│   ├── Dashboard.jsx           # Main dual-panel operating dashboard
│   ├── RecognitionScreen.jsx   # Dedicated full-screen camera recognition view
│   ├── Login.jsx               # Authentication login view
│   └── Signup.jsx              # User registration view
├── constants/
│   └── Theme.js                # Design system token definitions (colors, spacing)
└── server/
    ├── server.js               # Node.js Express server entry point
    ├── models/
    │   ├── User.js             # Mongoose schema for user accounts
    │   └── History.js          # Mongoose schema for translation logs
    └── routes/
        ├── auth.js             # Authentication endpoints (login/signup)
        └── history.js          # History API endpoints (GET/POST)
```

---

## Prerequisites

- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- **MongoDB**: Local MongoDB instance running on `mongodb://localhost:27017/islrs` or a remote MongoDB URI.

---

## Installation & Setup

### 1. Frontend Application Setup

Clone the repository and install dependencies:

```bash
npm install
```

Start the Expo development server:

```bash
npm start
```

Or run directly on specific platforms:

```bash
# Start Web environment
npm run web

# Start Android environment
npm run android

# Start iOS environment (macOS required)
npm run ios
```

### 2. Backend Server Setup

Navigate to the `server` directory and install dependencies:

```bash
cd server
npm install
```

Create a `.env` file in the `server/` directory:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/islrs
JWT_SECRET=your_jwt_secret_key
```

Start the Express backend server:

```bash
npm start
```

The server will run on `http://localhost:5000`.

---

## Backend API Endpoints

### Auth Routes (`/api/auth`)

| Method | Endpoint | Description | Body Parameters |
|--------|----------|-------------|-----------------|
| `POST` | `/signup` | Register a new user | `{ username, email, password }` |
| `POST` | `/login` | Authenticate existing user | `{ email, password }` |

### History Routes (`/api/history`)

| Method | Endpoint | Description | Body Parameters |
|--------|----------|-------------|-----------------|
| `GET` | `/` | Retrieve latest 50 translation entries | None |
| `POST` | `/` | Save a new sign or voice translation log | `{ text, sender }` |

---

## Troubleshooting

1. **Camera Not Loading**: Ensure browser camera permissions are set to Allow. When running on Web browsers, secure origin (`https://` or `http://localhost`) is required for camera streaming.
2. **Model Loading Warning**: If the engine displays `WAITING_FOR_MODEL...`, verify `assets/model_weights.json` exists in the assets directory.
3. **MongoDB Connection Failed**: Verify the MongoDB daemon is active on port `27017` or update `MONGO_URI` in `server/.env`.
