import csv
import datetime
import io
import json
import os

import joblib
import numpy as np
from flask import Flask, request, jsonify
from PIL import Image
import torch
from transformers import CLIPProcessor, CLIPModel

app = Flask(__name__)

# ── Config ────────────────────────────────────────────────────────────────────
CONFIDENCE_THRESHOLD       = 0.50   # text model: below this → flag as uncertain
IMAGE_CONFIDENCE_THRESHOLD = 0.40   # CLIP softmax scores are generally lower
CLIP_UNKNOWN_THRESHOLD     = 0.20   # below this max score → image is "unknown"
CLIP_ENTROPY_RATIO         = 0.85   # if normalised entropy > this → scores too spread
TOP_N                      = 3      # ranked predictions to include in text response
LOG_PATH                   = os.path.join(os.path.dirname(__file__), "uncertain_log.csv")
MODEL_PATH                 = os.path.join(os.path.dirname(__file__), "issue_classifier.pkl")
METRICS_PATH               = os.path.join(os.path.dirname(__file__), "model_metrics.json")
CLIP_MODEL_NAME            = "openai/clip-vit-base-patch32"

# ── Load text classifier ──────────────────────────────────────────────────────
model = joblib.load(MODEL_PATH)

# ── Load CLIP image model (loaded once at startup) ────────────────────────────
# First run downloads ~600 MB to the HuggingFace cache; subsequent runs are instant.
print("[CLIP] Loading model…")
clip_processor = CLIPProcessor.from_pretrained(CLIP_MODEL_NAME)
clip_model     = CLIPModel.from_pretrained(CLIP_MODEL_NAME)
clip_model.eval()   # inference mode — disables dropout
print("[CLIP] Model ready.")

# Prompts sent to CLIP for zero-shot classification
CLIP_LABELS = [
    "road pothole",
    "water leakage",
    "traffic congestion",
    "garbage pile",
    "graffiti on wall",
    "street dog",
    "electricity damage",
    "damaged public facility",
]

# Map each CLIP label → the CATEGORY_SCORES key used by the Node.js priority scorer
CLIP_LABEL_TO_CATEGORY = {
    "road pothole":            "road",
    "water leakage":           "water",
    "traffic congestion":      "traffic",
    "garbage pile":            "garbage",
    "graffiti on wall":        "other",
    "street dog":              "other",
    "electricity damage":      "electricity",
    "damaged public facility": "public_facility",
}


# ── Helpers ───────────────────────────────────────────────────────────────────
def confidence_band(score: float) -> str:
    """Map a raw probability to a human-readable tier."""
    if score >= 0.80:
        return "high"
    if score >= 0.50:
        return "medium"
    return "low"


def log_uncertain(description: str, predicted: str, confidence: float, corrected: str = ""):
    """Append one row to the uncertain predictions log."""
    write_header = not os.path.exists(LOG_PATH)
    with open(LOG_PATH, "a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        if write_header:
            writer.writerow(["timestamp", "description", "predicted", "confidence", "corrected"])
        writer.writerow([
            datetime.datetime.utcnow().isoformat(),
            description, predicted,
            round(confidence, 4), corrected,
        ])


def is_clip_unknown(probs_tensor) -> bool:
    """
    Return True if CLIP scores are too weak / too spread to trust any label.

    Two-part check:
      1. Max softmax score < CLIP_UNKNOWN_THRESHOLD (0.20)
      2. Normalised entropy > CLIP_ENTROPY_RATIO (0.85 of max entropy)

    Both conditions must be true. This prevents false "unknown" when one
    category is modestly dominant but below the threshold.
    """
    probs = probs_tensor.numpy()
    max_score = float(probs.max())

    if max_score >= CLIP_UNKNOWN_THRESHOLD:
        return False

    # Normalised entropy: H(p) / H(uniform).  H(uniform) for N classes = log(N).
    n = len(probs)
    eps = 1e-10
    entropy = -np.sum(probs * np.log(probs + eps))
    max_entropy = np.log(n)
    normalised_entropy = entropy / max_entropy

    return normalised_entropy > CLIP_ENTROPY_RATIO


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/predict", methods=["POST"])
def predict():
    """Text classification using TF-IDF + LogisticRegression."""
    data = request.get_json(silent=True)

    if not data or "description" not in data:
        return jsonify({"error": "Request body must include a 'description' field."}), 400

    description = str(data["description"]).strip()
    if not description:
        return jsonify({"error": "'description' must not be empty."}), 400

    # ── Predict ───────────────────────────────────────────────────────────────
    try:
        classes = model.classes_
        proba   = model.predict_proba([description])[0]
    except Exception as e:
        return jsonify({"error": "Model prediction failed.", "detail": str(e)}), 500

    # Top-N ranked predictions
    top_idx         = np.argsort(proba)[::-1][:TOP_N]
    top_predictions = [
        {"category": classes[i], "confidence": round(float(proba[i]), 4)}
        for i in top_idx
    ]

    category   = top_predictions[0]["category"]
    confidence = top_predictions[0]["confidence"]
    uncertain  = confidence < CONFIDENCE_THRESHOLD

    response = {
        "category":        category,
        "confidence":      confidence,
        "confidence_band": confidence_band(confidence),
        "uncertain":       uncertain,
        "top_predictions": top_predictions,
    }

    if uncertain:
        response["category"] = "other"
        response["message"]  = "Low confidence — defaulting to 'other'. Please select a category manually."
        try:
            log_uncertain(description, category, confidence)
        except Exception as e:
            print(f"[WARN] Could not write to uncertain log: {e}")

    return jsonify(response)


@app.route("/predict-image", methods=["POST"])
def predict_image():
    """
    Zero-shot image classification using CLIP.

    Accepts multipart/form-data with an 'image' field.
    Returns:
        {
          "category":   "<CATEGORY_SCORES key>",
          "confidence": <float 0-1>,
          "label":      "<raw CLIP label that matched>",
          "uncertain":  <bool>
        }
    """
    if "image" not in request.files:
        return jsonify({"error": "Multipart field 'image' is required."}), 400

    file = request.files["image"]
    if file.filename == "":
        return jsonify({"error": "Empty filename."}), 400

    # Decode image
    try:
        image_bytes = file.read()
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as e:
        return jsonify({"error": "Could not decode image.", "detail": str(e)}), 400

    # Run CLIP inference
    try:
        inputs = clip_processor(
            text=CLIP_LABELS,
            images=image,
            return_tensors="pt",
            padding=True,
        )
        with torch.no_grad():
            outputs = clip_model(**inputs)

        # Softmax over the image-text similarity logits
        probs      = outputs.logits_per_image.softmax(dim=1)[0]
        best_idx   = int(probs.argmax())
        best_label = CLIP_LABELS[best_idx]
        confidence = round(float(probs[best_idx]), 4)
    except Exception as e:
        return jsonify({"error": "CLIP inference failed.", "detail": str(e)}), 500

    # If the image doesn't meaningfully match any known category, return "unknown"
    if is_clip_unknown(probs):
        return jsonify({
            "category":   "unknown",
            "confidence": confidence,
            "label":      "unknown",
            "uncertain":  True,
            "message":    "Image does not clearly match any known issue type.",
        })

    category = CLIP_LABEL_TO_CATEGORY[best_label]
    uncertain = confidence < IMAGE_CONFIDENCE_THRESHOLD

    return jsonify({
        "category":   category,
        "confidence": confidence,
        "label":      best_label,
        "uncertain":  uncertain,
    })


@app.route("/correct", methods=["POST"])
def correct():
    """Accept a user correction for a previous low-confidence prediction."""
    data = request.get_json(silent=True)

    required = {"description", "predicted_category", "confidence", "corrected_category"}
    if not data or not required.issubset(data):
        return jsonify({"error": f"Required fields: {sorted(required)}"}), 400

    log_uncertain(
        description=str(data["description"]).strip(),
        predicted=str(data["predicted_category"]).strip(),
        confidence=float(data["confidence"]),
        corrected=str(data["corrected_category"]).strip(),
    )
    return jsonify({"status": "correction recorded"})


@app.route("/transcribe", methods=["POST"])
def transcribe():
    """
    Speech-to-text transcription via Google Speech Recognition.

    Accepts multipart/form-data with an 'audio' file field.
    Supported formats: WAV (natively), MP3/WebM/OGG (requires pydub + ffmpeg).

    Install deps:  pip install SpeechRecognition pydub
    Install tool:  ffmpeg must be on PATH for non-WAV formats.

    Returns:
        { "transcript": "<text>", "success": true }
        { "transcript": "", "success": false, "error": "<reason>" }
    """
    try:
        import speech_recognition as sr
    except ImportError:
        return jsonify({
            "transcript": "",
            "success": False,
            "error": "SpeechRecognition is not installed. Run: pip install SpeechRecognition",
        }), 503

    if "audio" not in request.files:
        return jsonify({"error": "Multipart field 'audio' is required."}), 400

    file = request.files["audio"]
    if not file or file.filename == "":
        return jsonify({"error": "Empty audio file."}), 400

    import tempfile

    audio_bytes = file.read()
    # Determine extension from filename or default to .webm (browser MediaRecorder default)
    suffix = os.path.splitext(file.filename or "audio.webm")[1] or ".webm"

    tmp_path     = None
    wav_tmp_path = None
    try:
        # Write upload to a temp file
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        # Convert non-WAV formats to WAV using pydub (requires ffmpeg on PATH)
        recognizer = sr.Recognizer()
        if suffix.lower() != ".wav":
            try:
                from pydub import AudioSegment
                audio_seg = AudioSegment.from_file(tmp_path)
                with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as wav_tmp:
                    wav_tmp_path = wav_tmp.name
                audio_seg.export(wav_tmp_path, format="wav")
                sr_source_path = wav_tmp_path
            except Exception as conv_err:
                return jsonify({
                    "transcript": "",
                    "success": False,
                    "error": f"Audio conversion failed (is ffmpeg installed?): {conv_err}",
                }), 500
        else:
            sr_source_path = tmp_path

        with sr.AudioFile(sr_source_path) as source:
            audio_data = recognizer.record(source)

        transcript = recognizer.recognize_google(audio_data, language="en-IN")
        return jsonify({"transcript": transcript, "success": True})

    except sr.UnknownValueError:
        return jsonify({
            "transcript": "",
            "success": False,
            "error": "Could not understand audio — please speak clearly.",
        }), 200
    except sr.RequestError as e:
        return jsonify({
            "transcript": "",
            "success": False,
            "error": f"Google Speech Recognition service error: {e}",
        }), 503
    except Exception as e:
        return jsonify({"transcript": "", "success": False, "error": str(e)}), 500
    finally:
        for p in [tmp_path, wav_tmp_path]:
            try:
                if p and os.path.exists(p):
                    os.unlink(p)
            except Exception:
                pass


@app.route("/retrain", methods=["POST"])
def retrain():
    """
    Trigger retraining of the text classifier, merging any user corrections
    from uncertain_log.csv, and hot-reload the new model into memory.

    Note: In a multi-worker production setup (e.g. gunicorn --workers N),
    only the worker handling this request will get the new model. For the
    single-process dev server this is fine.
    """
    global model

    try:
        from train_classifier import train_model
        result = train_model()
    except Exception as e:
        return jsonify({"error": "Retraining failed.", "detail": str(e)}), 500

    # Hot-reload the freshly saved .pkl
    try:
        model = joblib.load(MODEL_PATH)
    except Exception as e:
        return jsonify({
            "error": "Model was retrained but hot-reload failed.",
            "detail": str(e),
        }), 500

    return jsonify({
        "status": "retrained",
        "accuracy": result.get("accuracy"),
        "dataset_size": result.get("dataset_size"),
        "corrections_merged": result.get("corrections_merged", 0),
    })


@app.route("/metrics", methods=["GET"])
def metrics():
    """Return the saved training metrics (accuracy, per-class P/R/F1, confusion matrix)."""
    if not os.path.exists(METRICS_PATH):
        return jsonify({
            "error": "No metrics file found. Run training first.",
        }), 404

    try:
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            metrics_data = json.load(f)
        return jsonify(metrics_data)
    except Exception as e:
        return jsonify({"error": "Failed to read metrics.", "detail": str(e)}), 500


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(debug=True, port=5001)
