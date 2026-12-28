#!/bin/sh
set -eu
dest="${MATERIAL_DIR:-/opt/onix/moderation}"
install -d -m755 "$dest/models"
install -m644 "$(dirname "$0")/review.py" "$dest/review.py"
python3 -m venv "$dest/runtime"
"$dest/runtime/bin/pip" install --only-binary=:all: --no-deps numpy==2.2.6 opencv-python-headless==4.12.0.88 onnxruntime==1.22.1 tokenizers==0.21.4 flatbuffers==26.12.11 packaging==26.4 protobuf==7.37.1
cd "$dest/models"
fetch() {
  if echo "$2  $1" | sha256sum --check --status 2>/dev/null; then return; fi
  curl -fsSL --retry 2 -o "$1.part" "$3"
  echo "$2  $1.part" | sha256sum --check
  chmod 644 "$1.part"
  mv "$1.part" "$1"
}
fetch yunet.onnx 8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4 https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
fetch voice.onnx f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31 https://raw.githubusercontent.com/snakers4/silero-vad/master/src/silero_vad/data/silero_vad.onnx
base=https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main
fetch ru-model_quantized.onnx 66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc "$base/onnx/model_quantized.onnx"
fetch ru-tokenizer.json b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441 "$base/tokenizer.json"
