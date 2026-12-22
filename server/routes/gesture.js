const express = require('express');
const router = express.Router();

const ROBOFLOW_API_KEY = process.env.ROBOFLOW_API_KEY;
const ROBOFLOW_MODEL_ID = process.env.ROBOFLOW_MODEL_ID || 'indian-sign-language/1';

const KNOWN_SIGNS = [
  "hello", "good", "morning", "namaste", "thank_you", "help", 
  "yes", "no", "i_love_you", "how_are_you", "agree", "you", "please", "sorry"
];

/**
 * POST /api/gesture/predict
 * Receives live camera frame base64 image or landmark data from frontend client,
 * processes it via Roboflow / landmark engine, and returns prediction.
 * If unmatched, returns 'None' to stay silent.
 */
router.post('/predict', async (req, res) => {
  try {
    const { image, landmarks, frame } = req.body;
    const base64Data = image || frame;

    if (!base64Data && !landmarks) {
      return res.status(400).json({
        success: false,
        error: 'Missing image or landmarks in request body'
      });
    }

    // Attempt Roboflow Hosted Inference if image base64 payload is present
    if (ROBOFLOW_API_KEY && base64Data && typeof base64Data === 'string') {
      const cleanBase64 = base64Data.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

      try {
        const roboflowUrl = `https://detect.roboflow.com/${ROBOFLOW_MODEL_ID}?api_key=${ROBOFLOW_API_KEY}`;
        
        const response = await fetch(roboflowUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: cleanBase64
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.predictions && data.predictions.length > 0) {
            const sorted = data.predictions.sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
            const top = sorted[0];

            if (top.confidence >= 0.88 && KNOWN_SIGNS.includes((top.class || top.label || '').toLowerCase())) {
              return res.json({
                success: true,
                gesture: (top.class || top.label).toLowerCase(),
                confidence: top.confidence || 0.9,
                predictions: sorted,
                source: 'roboflow'
              });
            }
          }
        }
      } catch (rfErr) {
        console.warn('Roboflow API call notice:', rfErr.message);
      }
    }

    // Fallback: Landmark heuristic evaluation
    if (landmarks && Array.isArray(landmarks) && landmarks.length >= 21) {
      const wrist = landmarks[0];
      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];
      const pinkyTip = landmarks[20];
      
      let gesture = 'None';
      let confidence = 0.0;

      if (wrist && indexTip && thumbTip) {
        const dx = indexTip.x - thumbTip.x;
        const dy = indexTip.y - thumbTip.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 0.08) {
          gesture = 'agree';
          confidence = 0.92;
        } else if (thumbTip.y < indexTip.y - 0.15 && thumbTip.y < wrist.y - 0.2) {
          gesture = 'good';
          confidence = 0.94;
        } else if (indexTip.y < wrist.y - 0.25 && pinkyTip.y < wrist.y - 0.25 && thumbTip.x < wrist.x - 0.15) {
          gesture = 'i_love_you';
          confidence = 0.91;
        } else if (indexTip.y < wrist.y - 0.2) {
          gesture = 'you';
          confidence = 0.90;
        }
      }

      return res.json({
        success: true,
        gesture: gesture,
        confidence: confidence,
        predictions: [{ class: gesture, confidence }],
        source: 'backend_landmark_engine'
      });
    }

    // If frame is unclassified or unmatched, stay silent (gesture: 'None')
    return res.json({
      success: true,
      gesture: 'None',
      confidence: 0.0,
      predictions: [],
      source: 'backend_api'
    });

  } catch (err) {
    console.error('Error in /api/gesture/predict:', err);
    return res.status(500).json({
      success: false,
      error: 'Server error processing camera frame REST API request'
    });
  }
});

module.exports = router;
