import json
import re
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODELS = Path(__file__).resolve().parent / "models"
cv2.setNumThreads(1)


def model(name):
    config = ort.SessionOptions()
    config.intra_op_num_threads = 1
    config.inter_op_num_threads = 1
    config.enable_cpu_mem_arena = False
    return ort.InferenceSession(str(MODELS / name), config, providers=["CPUExecutionProvider"])


def portrait(path):
    try:
        image = cv2.imread(path, cv2.IMREAD_COLOR)
        if image is None or min(image.shape[:2]) < 96:
            return False
        height, width = image.shape[:2]
        ratio = min(1.0, 640 / max(height, width))
        image = cv2.resize(image, (round(width * ratio), round(height * ratio)))
    except cv2.error:
        return False
    detector = cv2.FaceDetectorYN.create(str(MODELS / "yunet.onnx"), "", image.shape[1::-1], 0.75)
    _, faces = detector.detect(image)
    return faces is not None and len(faces) == 1 and bool(min(faces[0][2:4]) >= 48)


def speech(path):
    decoded = subprocess.run(
        ["/usr/bin/ffmpeg", "-v", "error", "-nostdin", "-threads", "1",
         "-protocol_whitelist", "file", "-f", "mp3", "-i", path, "-t", "60",
         "-vn", "-ar", "16000", "-ac", "1", "-f", "s16le", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=8, check=False,
    )
    if decoded.returncode:
        return False
    pcm = np.frombuffer(decoded.stdout, dtype="<i2").astype(np.float32) / 32768
    if len(pcm) < 32000:
        return False
    vad = model("voice.onnx")
    state = np.zeros((2, 1, 128), dtype=np.float32)
    audio = np.pad(pcm, (64, 0))
    voiced = 0
    for start in range(0, len(pcm) - 511, 512):
        prob, state = vad.run(None, {"input": audio[None, start:start+576], "state": state,
                                    "sr": np.array(16000, dtype=np.int64)})
        voiced += int(prob.item() >= 0.55)
    return voiced * 512 >= max(24000, len(pcm) * 0.15)


def description(text):
    text = " ".join(text.lower().split())
    if len(set(re.findall(r"[^\W\d_]{2,}", text))) < 5:
        return False
    if re.search(r"https?://|www\.|t\.me/|@[\w.]+|(?:\d[ ()+.-]*){10}", text):
        return False
    examples = [
        "Я психолог, помогаю людям справляться с тревогой и трудностями в семье.",
        "Консультирую по юридическим вопросам, помогу оформить документы и защитить права.",
        "Работаю мастером, объясню, как сделать ремонт, починить сантехнику и электрику.",
        "Мой опыт и образование позволяют помогать клиентам в решении их задач.",
        "Я коуч, помогаю найти цель, выбрать профессию и развиваться.",
        "Здравствуйте, расскажу о себе и о том, с какими вопросами ко мне можно обратиться.",
        "Быстрый заработок, казино, ставки, криптовалюта, переходи по ссылке.",
        "Купи товар со скидкой. Рекламная акция. Доставка по всей стране.",
        "Пробное описание, тест тест, случайные слова и бессмысленный набор букв.",
        "Пиши в личку в телеграм, переведи деньги на банковскую карту.",
        "Ты идиот, тупой дурак, пошёл на хрен, ненавижу тебя.",
    ]
    tokenizer = Tokenizer.from_file(str(MODELS / "ru-tokenizer.json"))
    tokenizer.enable_truncation(max_length=128)
    tokenizer.enable_padding()
    items = tokenizer.encode_batch([text] + examples)
    mask = np.array([x.attention_mask for x in items], dtype=np.int64)
    inputs = {"input_ids": np.array([x.ids for x in items], dtype=np.int64),
              "attention_mask": mask, "token_type_ids": np.zeros_like(mask)}
    encoder = model("ru-model_quantized.onnx")
    vectors = encoder.run(None, {k.name: inputs[k.name] for k in encoder.get_inputs()})[0]
    vectors = (vectors * mask[:, :, None]).sum(axis=1)
    vectors /= np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-8)
    scores = vectors[1:] @ vectors[0]
    good, bad = max(scores[:6]), max(scores[6:])
    return bool(good > 0.23 and good > bad)


if __name__ == "__main__":
    data = json.load(sys.stdin)
    print(json.dumps({"photo": portrait(data["photo"]), "voice": speech(data["voice"]),
                      "description": description(data["description"])}))
