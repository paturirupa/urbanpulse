import json
import datetime
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.pipeline import Pipeline
import joblib
import os

# ── Config ────────────────────────────────────────────────────────────────────
RANDOM_STATE = 42
TEST_SIZE    = 0.2

VALID_LABELS = {"road", "electricity", "garbage", "water",
                "drainage", "traffic", "public_facility", "other"}

# ~20 diverse examples of complaints that don't fit any specific category,
# so the model learns to output "other" instead of forcing a wrong class.
OTHER_EXAMPLES = [
    "The park benches are uncomfortable and need replacement",
    "Animals are wandering on the road near the market",
    "The community notice board is missing near the colony",
    "The park trees need to be trimmed urgently",
    "The bus stop does not have a proper shelter",
    "The playground equipment is damaged and unsafe for children",
    "The auto stand is blocking pedestrian movement on the footpath",
    "Stray dogs are aggressive near the market area",
    "The public library has been closed for weeks",
    "The road divider plants are dried and dead",
    "There is no proper signage on the side roads",
    "Municipality office is not responding to complaints",
    "Public benches are missing near the bus stop",
    "The neighborhood park has no maintenance being done",
    "The footpath tiles are uneven and people are tripping",
    "No drinking water facility available in the public park",
    "The public toilet is locked and not accessible",
    "There is no speed bump near the school zone",
    "Stray cattle are blocking traffic near the town",
    "The storm drain cover is loose and could injure someone",
]


def train_model():
    """
    Train the issue classifier and return a metrics summary dict.
    Can be called from CLI (python train_classifier.py) or from Flask /retrain.
    """
    base_dir = os.path.dirname(__file__)

    # ── 1. Load dataset ───────────────────────────────────────────────────────
    csv_path = os.path.join(base_dir, "urbanpulse_dataset_500.csv")
    df = pd.read_csv(csv_path)

    df = df.loc[:, ~df.columns.str.startswith("Unnamed")]
    df.columns = df.columns.str.strip()
    df.dropna(subset=["description", "label"], inplace=True)
    df = df[df["description"].str.strip().ne("") & df["label"].str.strip().ne("")]

    # ── 2. Clean data ─────────────────────────────────────────────────────────
    df["label"] = df["label"].str.strip()
    malformed = ~df["label"].isin(VALID_LABELS)
    if malformed.any():
        print(f"[INFO] Dropping {malformed.sum()} malformed row(s): {df[malformed]['label'].tolist()}")
        df = df[~malformed]

    df["description"] = df["description"].str.strip()
    df.reset_index(drop=True, inplace=True)

    # ── 3. Augment with "other" examples ──────────────────────────────────────
    other_df = pd.DataFrame({
        "description": OTHER_EXAMPLES,
        "label":       ["other"] * len(OTHER_EXAMPLES),
    })
    df = pd.concat([df, other_df], ignore_index=True)

    # ── 3b. Merge user corrections from uncertain_log.csv ─────────────────────
    corrections_merged = 0
    corrections_path = os.path.join(base_dir, "uncertain_log.csv")
    if os.path.exists(corrections_path):
        corrections_df = pd.read_csv(corrections_path)
        # Only use rows where the user actually provided a correction
        corrections_df = corrections_df[
            corrections_df["corrected"].notna() &
            corrections_df["corrected"].str.strip().ne("")
        ]
        if not corrections_df.empty:
            correction_rows = pd.DataFrame({
                "description": corrections_df["description"].str.strip(),
                "label": corrections_df["corrected"].str.strip(),
            })
            # Validate corrected labels
            valid_mask = correction_rows["label"].isin(VALID_LABELS)
            if (~valid_mask).any():
                print(f"[INFO] Dropping {(~valid_mask).sum()} correction(s) with invalid labels")
                correction_rows = correction_rows[valid_mask]

            corrections_merged = len(correction_rows)
            df = pd.concat([df, correction_rows], ignore_index=True)
            print(f"[INFO] Merged {corrections_merged} correction(s) from uncertain_log.csv")
        else:
            print("[INFO] No usable corrections in uncertain_log.csv")
    else:
        print("[INFO] No uncertain_log.csv found — skipping correction merge")

    print(f"[INFO] Dataset size after cleaning + augmentation: {len(df)} rows")
    print(f"[INFO] Label distribution:\n{df['label'].value_counts()}\n")

    # ── 4. Train / test split ─────────────────────────────────────────────────
    X = df["description"]
    y = df["label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    print(f"[INFO] Train samples: {len(X_train)}  |  Test samples: {len(X_test)}\n")

    # ── 5. Build pipeline: TF-IDF bigrams + calibrated LogisticRegression ─────
    #
    #  Why LogisticRegression?
    #   - Linear models generalise better than RF on small text datasets
    #   - Native probability estimates via softmax / multinomial
    #   - Faster training and prediction
    #
    #  TF-IDF settings:
    #   - ngram_range=(1,2) : unigrams + bigrams for phrase context
    #   - max_features=8000 : LR handles high-dim features well
    #   - sublinear_tf=True : log(1+tf) dampens high-frequency terms
    #   - min_df=2          : ignore hapax legomena (appears only once)
    #
    #  CalibratedClassifierCV:
    #   - method='sigmoid'  : Platt scaling — better suited to LR than isotonic
    #   - cv=5              : 5-fold cross-val calibration for reliability

    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(
            ngram_range=(1, 2),
            max_features=8000,
            sublinear_tf=True,
            min_df=2,
        )),
        ("clf", CalibratedClassifierCV(
            LogisticRegression(
                C=5.0,
                max_iter=2000,
                solver="lbfgs",
                class_weight="balanced",
                random_state=RANDOM_STATE,
            ),
            method="sigmoid",
            cv=5,
        )),
    ])

    pipeline.fit(X_train, y_train)

    # ── 6. Evaluate and save metrics ──────────────────────────────────────────
    y_pred = pipeline.predict(X_test)

    accuracy = accuracy_score(y_test, y_pred)
    report = classification_report(y_test, y_pred, zero_division=0, output_dict=True)
    cm = confusion_matrix(y_test, y_pred, labels=sorted(VALID_LABELS))

    print(f"Accuracy: {accuracy:.4f} ({accuracy * 100:.2f}%)\n")
    print("Classification Report:")
    print(classification_report(y_test, y_pred, zero_division=0))

    # Build metrics dict
    metrics_dict = {
        "trained_at": datetime.datetime.utcnow().isoformat() + "Z",
        "dataset_size": len(df),
        "train_size": len(X_train),
        "test_size": len(X_test),
        "corrections_merged": corrections_merged,
        "accuracy": round(accuracy, 4),
        "per_class": {},
        "confusion_matrix": {
            "labels": sorted(VALID_LABELS),
            "matrix": cm.tolist(),
        },
    }

    for label in sorted(VALID_LABELS):
        if label in report:
            metrics_dict["per_class"][label] = {
                "precision": round(report[label]["precision"], 4),
                "recall":    round(report[label]["recall"], 4),
                "f1_score":  round(report[label]["f1-score"], 4),
                "support":   report[label]["support"],
            }

    # Save metrics to JSON
    metrics_path = os.path.join(base_dir, "model_metrics.json")
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_dict, f, indent=2)
    print(f"\n[INFO] Metrics saved to: {metrics_path}")

    # ── 7. Save model ─────────────────────────────────────────────────────────
    model_path = os.path.join(base_dir, "issue_classifier.pkl")
    joblib.dump(pipeline, model_path)
    print(f"[INFO] Model saved to: {model_path}")

    return metrics_dict


if __name__ == "__main__":
    result = train_model()
    print("\n[INFO] Summary:")
    print(json.dumps(result, indent=2))
