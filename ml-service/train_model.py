"""
Mangrove Species Classifier — Training Script (v3 — Fine-Grained EfficientNet-B0)
==================================================================================
Trains an EfficientNet-B0 classifier on the iNaturalist mangrove dataset using:
  1. Observation-grouped stratified 80/20 split (groups photos by observation ID
     per species so all 13 classes are validated cleanly with zero data leakage).
  2. Aspect-preserving + random-resized-crop augmentation so the model learns both
     fine leaf/flower cues and whole-tree/root structure without aspect distortion.
  3. Phase 1: Fast multi-view head warmup so the dense classifier converges before
     unfreezing convolutional blocks (prevents Phase-2 gradient shock).
  4. Phase 2: Deep end-to-end fine-tuning of EfficientNet blocks 4–7 (keeping
     BatchNormalization layers frozen) with cosine-decayed learning rate.
  5. Honest 13-class evaluation (single-crop and 5-view TTA) + confusion matrix.

Usage:
    python train_model.py
"""

import json
import math
import random
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import seaborn as sns
from PIL import Image, ImageEnhance, ImageOps
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import GroupShuffleSplit
from sklearn.utils.class_weight import compute_class_weight
import tensorflow as tf
from tensorflow.keras import callbacks, layers, models, optimizers, regularizers
from tensorflow.keras.applications import EfficientNetB0

# ── Config ─────────────────────────────────────────────────────────────────────
BASE_DIR         = Path(__file__).parent
DATASET_DIR      = BASE_DIR / "dataset"
MODEL_PATH       = BASE_DIR / "mangrove_model.keras"
WEIGHTS_PATH     = BASE_DIR / "mangrove_model.weights.h5"
LABELS_PATH      = BASE_DIR / "class_labels.json"
IMG_SIZE         = (300, 300)
BATCH_SIZE       = 32
EPOCHS_HEAD      = 45
EPOCHS_FINETUNE  = 10
HEAD_LR          = 1.5e-3
FINETUNE_LR      = 1.8e-4
LABEL_SMOOTHING  = 0.02
VALIDATION_SPLIT = 0.2
SEED             = 42
UNFREEZE_FROM_IDX = 75   # block4a onward (~129 trainable conv layers, BN frozen)

random.seed(SEED)
np.random.seed(SEED)
tf.random.set_seed(SEED)


def build_grouped_split():
    """Create an observation-grouped stratified 80/20 split across all species."""
    class_names = sorted([p.name for p in DATASET_DIR.iterdir() if p.is_dir()])
    train_paths, train_labels = [], []
    val_paths, val_labels = [], []

    print("  Per-species observation-grouped split:")
    for idx, name in enumerate(class_names):
        files = sorted((DATASET_DIR / name).glob("*.jpg"))
        # Filenames follow <Species>_<obs_id>_<photo_id>.jpg
        groups = [f.stem.rsplit("_", 2)[-2] if f.stem.count("_") >= 2 else f.stem for f in files]
        gss = GroupShuffleSplit(n_splits=1, test_size=VALIDATION_SPLIT, random_state=SEED)
        tr_i, va_i = next(gss.split(files, groups=groups))
        for i in tr_i:
            train_paths.append(files[i])
            train_labels.append(idx)
        for i in va_i:
            val_paths.append(files[i])
            val_labels.append(idx)
        print(f"    {name:<26} total={len(files):>3}  train={len(tr_i):>3}  val={len(va_i):>3}")

    return (
        train_paths, np.array(train_labels, dtype=np.int32),
        val_paths, np.array(val_labels, dtype=np.int32),
        class_names,
    )


def _load_rgb(path: Path) -> Image.Image:
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert("RGB")


def augment_pil(path: Path) -> np.ndarray:
    """Produce a varied, aspect-aware 300x300 training sample in [0, 255]."""
    im = _load_rgb(path)
    w, h = im.size
    r = random.random()

    if r < 0.55:
        # Random resized crop (focuses on leaves, flowers, propagules, stilt roots)
        scale = random.uniform(0.60, 0.98)
        aspect = random.uniform(0.82, 1.22)
        target_area = w * h * scale
        cw = min(w, max(64, int(round(math.sqrt(target_area * aspect)))))
        ch = min(h, max(64, int(round(math.sqrt(target_area / aspect)))))
        left = random.randint(0, max(0, w - cw))
        top = random.randint(0, max(0, h - ch))
        im = im.crop((left, top, left + cw, top + ch)).resize(IMG_SIZE, Image.BILINEAR)
    elif r < 0.80:
        # Aspect-preserving center square crop
        im = ImageOps.fit(im, IMG_SIZE, method=Image.BILINEAR)
    else:
        # Aspect-preserving padded view (preserves full tree & mudflat proportions)
        im = ImageOps.pad(im, IMG_SIZE, method=Image.BILINEAR, color=(128, 128, 128))

    if random.random() < 0.5:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if random.random() < 0.35:
        angle = random.uniform(-14.0, 14.0)
        im = im.rotate(angle, resample=Image.BILINEAR, fillcolor=(128, 128, 128))
    if random.random() < 0.6:
        im = ImageEnhance.Brightness(im).enhance(random.uniform(0.85, 1.15))
        im = ImageEnhance.Contrast(im).enhance(random.uniform(0.85, 1.15))
        im = ImageEnhance.Color(im).enhance(random.uniform(0.85, 1.18))

    return np.array(im, dtype=np.float32)


def eval_views(path: Path) -> list[np.ndarray]:
    """Deterministic 5-view TTA crops matching main.py inference."""
    im = _load_rgb(path)
    w, h = im.size
    v1 = ImageOps.fit(im, IMG_SIZE, method=Image.LANCZOS)
    v2 = ImageOps.pad(im, IMG_SIZE, method=Image.LANCZOS, color=(128, 128, 128))
    v3 = v1.transpose(Image.FLIP_LEFT_RIGHT)
    cw, ch = max(32, int(w * 0.80)), max(32, int(h * 0.80))
    l, t = (w - cw) // 2, (h - ch) // 2
    v4 = im.crop((l, t, l + cw, t + ch)).resize(IMG_SIZE, Image.LANCZOS)
    v5 = im.resize(IMG_SIZE, Image.LANCZOS)
    return [np.array(v, dtype=np.float32) for v in (v1, v2, v3, v4, v5)]


class MangroveSequence(tf.keras.utils.Sequence):
    """Thread-pooled on-the-fly batch loader with aspect-aware augmentations."""

    def __init__(self, paths, labels, num_classes, batch_size=32, shuffle=True, **kwargs):
        super().__init__(**kwargs)
        self.paths = list(paths)
        self.labels = np.array(labels, dtype=np.int32)
        self.num_classes = num_classes
        self.batch_size = batch_size
        self.shuffle = shuffle
        self.indices = np.arange(len(self.paths))
        self.pool = ThreadPoolExecutor(max_workers=8)
        self.on_epoch_end()

    def __len__(self):
        return math.ceil(len(self.paths) / self.batch_size)

    def on_epoch_end(self):
        if self.shuffle:
            np.random.shuffle(self.indices)

    def __getitem__(self, idx):
        batch_idx = self.indices[idx * self.batch_size:(idx + 1) * self.batch_size]
        batch_paths = [self.paths[i] for i in batch_idx]
        batch_y = self.labels[batch_idx]
        if self.shuffle:
            imgs = list(self.pool.map(augment_pil, batch_paths))
        else:
            imgs = list(self.pool.map(lambda p: eval_views(p)[0], batch_paths))
        X = np.stack(imgs, axis=0)
        y = tf.keras.utils.to_categorical(batch_y, num_classes=self.num_classes)
        return X, y


def load_efficientnet_backbone():
    """Load EfficientNetB0 ImageNet backbone, falling back to local model if offline."""
    try:
        base = EfficientNetB0(input_shape=(*IMG_SIZE, 3), include_top=False, weights="imagenet")
        print("  Loaded EfficientNetB0 (ImageNet weights).")
        return base
    except Exception as e:
        print(f"  ImageNet download unavailable ({e}); extracting backbone from local model…")
        if MODEL_PATH.exists():
            old = tf.keras.models.load_model(MODEL_PATH)
            for layer in old.layers:
                if "efficientnet" in layer.name.lower():
                    print(f"  Reusing local backbone '{layer.name}'.")
                    return layer
        raise RuntimeError("Could not obtain EfficientNetB0 backbone online or from local model.")


def build_classifier(base, num_classes: int):
    """Attach a regularized classification head to the EfficientNet backbone."""
    inputs = layers.Input(shape=(*IMG_SIZE, 3), name="image_input")
    x = base(inputs, training=False)
    x = layers.GlobalAveragePooling2D(name="gap")(x)
    x = layers.BatchNormalization(name="head_bn1")(x)
    x = layers.Dropout(0.35, name="head_drop1")(x)
    x = layers.Dense(
        512,
        activation="swish",
        kernel_regularizer=regularizers.l2(1e-4),
        name="head_dense",
    )(x)
    x = layers.BatchNormalization(name="head_bn2")(x)
    x = layers.Dropout(0.25, name="head_drop2")(x)
    outputs = layers.Dense(num_classes, activation="softmax", name="species_probs")(x)
    return models.Model(inputs, outputs, name="bakawatch_efficientnet_v3")


def extract_features_multiview(feat_model, paths, is_train: bool) -> np.ndarray:
    """Extract GAP feature embeddings across multiple crops for fast head warmup."""
    @tf.function(reduce_retracing=True)
    def forward(batch):
        return feat_model(batch, training=False)

    n_views = 3 if is_train else 5

    def _load(p):
        views = eval_views(p)
        return np.stack(views[:3] if is_train else views, axis=0)

    all_feats = []
    chunk = 64
    with ThreadPoolExecutor(max_workers=8) as ex:
        for start in range(0, len(paths), chunk):
            sub = paths[start:start + chunk]
            arr = np.concatenate(list(ex.map(_load, sub)), axis=0)
            for b in range(0, len(arr), 64):
                all_feats.append(forward(tf.constant(arr[b:b + 64])).numpy())
    return np.concatenate(all_feats, axis=0).reshape(len(paths), n_views, -1)


def plot_history(h1, h2, path: Path):
    acc  = list(h1.history["accuracy"]) + list(h2.history["accuracy"])
    val  = list(h1.history["val_accuracy"]) + list(h2.history["val_accuracy"])
    loss = list(h1.history["loss"]) + list(h2.history["loss"])
    vl   = list(h1.history["val_loss"]) + list(h2.history["val_loss"])
    ep = range(1, len(acc) + 1)
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(14, 5))
    a1.plot(ep, acc, "b-o", label="train", markersize=3)
    a1.plot(ep, val, "r-o", label="val", markersize=3)
    a1.axvline(len(h1.history["accuracy"]), color="gray", ls="--")
    a1.set_title("Accuracy"); a1.legend(); a1.set_xlabel("epoch")
    a2.plot(ep, loss, "b-o", label="train", markersize=3)
    a2.plot(ep, vl, "r-o", label="val", markersize=3)
    a2.axvline(len(h1.history["loss"]), color="gray", ls="--")
    a2.set_title("Loss"); a2.legend(); a2.set_xlabel("epoch")
    plt.tight_layout()
    plt.savefig(path, dpi=150)
    print(f"  Curves saved to {path}")


def main():
    print("=" * 68)
    print("  BAKAWATCH Mangrove Classifier — v3 Training (EfficientNet-B0)")
    print("=" * 68)

    print("\n[1/6] Building observation-grouped stratified split…")
    train_paths, train_y, val_paths, val_y, class_names = build_grouped_split()
    num_classes = len(class_names)
    LABELS_PATH.write_text(json.dumps(class_names, indent=2))
    print(f"  Total: train={len(train_paths)}, val={len(val_paths)}, classes={num_classes}")

    cw_vals = compute_class_weight("balanced", classes=np.arange(num_classes), y=train_y)
    cw = {i: float(w) for i, w in enumerate(cw_vals)}

    print("\n[2/6] Loading EfficientNet-B0 backbone…")
    base = load_efficientnet_backbone()
    base.trainable = False

    # Phase 1: fast multi-view head warmup using precomputed GAP features
    print("\n[3/6] Phase 1 — multi-view feature warmup…")
    feat_inp = layers.Input(shape=(*IMG_SIZE, 3))
    feat_out = layers.GlobalAveragePooling2D()(base(feat_inp, training=False))
    feat_model = models.Model(feat_inp, feat_out)

    F_tr = extract_features_multiview(feat_model, train_paths, is_train=True)
    F_va = extract_features_multiview(feat_model, val_paths, is_train=False)

    head = models.Sequential([
        layers.Input(shape=(F_tr.shape[-1],)),
        layers.BatchNormalization(name="head_bn1"),
        layers.Dropout(0.35, name="head_drop1"),
        layers.Dense(512, activation="swish", kernel_regularizer=regularizers.l2(1e-4), name="head_dense"),
        layers.BatchNormalization(name="head_bn2"),
        layers.Dropout(0.25, name="head_drop2"),
        layers.Dense(num_classes, activation="softmax", name="species_probs"),
    ])
    steps_p1 = max(1, (len(train_paths) * 3) // 64)
    head_lr = optimizers.schedules.CosineDecay(HEAD_LR, decay_steps=EPOCHS_HEAD * steps_p1, alpha=0.01)
    head.compile(
        optimizer=optimizers.AdamW(learning_rate=head_lr, weight_decay=1e-4),
        loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=LABEL_SMOOTHING),
        metrics=["accuracy"],
    )
    h1 = head.fit(
        F_tr.reshape(-1, F_tr.shape[-1]),
        tf.keras.utils.to_categorical(np.repeat(train_y, 3), num_classes),
        validation_data=(F_va[:, 0, :], tf.keras.utils.to_categorical(val_y, num_classes)),
        epochs=EPOCHS_HEAD,
        batch_size=64,
        class_weight=cw,
        verbose=2,
    )

    # Assemble full model and transfer converged head weights
    model = build_classifier(base, num_classes)
    for lname in ("head_bn1", "head_dense", "head_bn2", "species_probs"):
        model.get_layer(lname).set_weights(head.get_layer(lname).get_weights())

    # Phase 2: fine-tune blocks 4–7 with BatchNorm frozen
    print(f"\n[4/6] Phase 2 — fine-tuning layers [{UNFREEZE_FROM_IDX}:] ({EPOCHS_FINETUNE} epochs)…")
    base.trainable = True
    for i, layer in enumerate(base.layers):
        if i < UNFREEZE_FROM_IDX or isinstance(layer, layers.BatchNormalization):
            layer.trainable = False
        else:
            layer.trainable = True

    train_seq = MangroveSequence(train_paths, train_y, num_classes, batch_size=BATCH_SIZE, shuffle=True)
    val_seq   = MangroveSequence(val_paths, val_y, num_classes, batch_size=BATCH_SIZE, shuffle=False)

    ft_steps = EPOCHS_FINETUNE * len(train_seq)
    ft_lr = optimizers.schedules.CosineDecay(FINETUNE_LR, decay_steps=ft_steps, alpha=0.02)
    model.compile(
        optimizer=optimizers.AdamW(learning_rate=ft_lr, weight_decay=1e-4),
        loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=LABEL_SMOOTHING),
        metrics=["accuracy"],
    )

    ckpt = callbacks.ModelCheckpoint(
        filepath=str(MODEL_PATH),
        monitor="val_accuracy",
        save_best_only=True,
        mode="max",
        verbose=1,
    )
    early = callbacks.EarlyStopping(
        monitor="val_accuracy",
        patience=4,
        restore_best_weights=True,
        mode="max",
    )

    h2 = model.fit(
        train_seq,
        validation_data=val_seq,
        epochs=EPOCHS_FINETUNE,
        class_weight=cw,
        callbacks=[ckpt, early],
        verbose=1,
    )

    # Load best saved checkpoint for evaluation
    best_model = tf.keras.models.load_model(MODEL_PATH)
    try:
        best_model.save_weights(WEIGHTS_PATH)
        print(f"  Weights saved to {WEIGHTS_PATH}")
    except Exception as e:
        print(f"  Could not save weights: {e}")

    print("\n[5/6] Evaluating best model on unseen observations (Single-Crop & 5-View TTA)…")
    y_prob_single, y_prob_tta = [], []

    @tf.function(reduce_retracing=True)
    def predict_batch(batch):
        return best_model(batch, training=False)

    with ThreadPoolExecutor(max_workers=8) as ex:
        for start in range(0, len(val_paths), 32):
            sub = val_paths[start:start + 32]
            views_list = list(ex.map(eval_views, sub))
            arr = np.concatenate([np.stack(v, axis=0) for v in views_list], axis=0)
            preds = []
            for b in range(0, len(arr), 64):
                preds.append(predict_batch(tf.constant(arr[b:b + 64])).numpy())
            probs = np.concatenate(preds, axis=0).reshape(len(sub), 5, num_classes)
            y_prob_single.append(probs[:, 0, :])
            y_prob_tta.append(probs.mean(axis=1))

    y_prob_single = np.concatenate(y_prob_single, axis=0)
    y_prob_tta    = np.concatenate(y_prob_tta, axis=0)
    y_pred_single = np.argmax(y_prob_single, axis=1)
    y_pred_tta    = np.argmax(y_prob_tta, axis=1)

    print(f"  Single-Crop Val Top-1 Accuracy: {(y_pred_single == val_y).mean() * 100:.2f}%")
    print(f"  5-View TTA  Val Top-1 Accuracy: {(y_pred_tta == val_y).mean() * 100:.2f}%")
    top3 = np.mean([val_y[i] in np.argsort(-y_prob_tta[i])[:3] for i in range(len(val_y))]) * 100
    print(f"  5-View TTA  Val Top-3 Accuracy: {top3:.2f}%")
    print("\n" + classification_report(val_y, y_pred_tta, target_names=class_names, zero_division=0))

    print("[6/6] Saving confusion matrix and training curves…")
    cm = confusion_matrix(val_y, y_pred_tta)
    plt.figure(figsize=(11, 9))
    sns.heatmap(cm, annot=True, fmt="d", xticklabels=class_names, yticklabels=class_names, cmap="Greens")
    plt.title("Confusion Matrix (5-View TTA, Clean Observation-Grouped Val)")
    plt.ylabel("True"); plt.xlabel("Predicted")
    plt.xticks(rotation=45, ha="right"); plt.tight_layout()
    plt.savefig(BASE_DIR / "confusion_matrix.png", dpi=150)

    plot_history(h1, h2, BASE_DIR / "training_history.png")
    print("=" * 68)


if __name__ == "__main__":
    main()
