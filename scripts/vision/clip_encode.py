"""
Encodes text prompts into CLIP embeddings.

Reads a JSON array of strings from stdin, outputs raw little-endian Float32
vectors (one per prompt, 512 floats each) to stdout.

Requires: transformers, torch (CPU is fine).
"""

import json
import sys

import torch
from transformers import CLIPTokenizer, CLIPTextModel

MODEL_ID = "openai/clip-vit-base-patch32"
DIM = 512


def main() -> None:
    prompts: list[str] = json.loads(sys.stdin.buffer.read())
    if not prompts:
        sys.exit("No prompts provided")

    sys.stderr.write(f"Loading {MODEL_ID}...\n")
    tokenizer = CLIPTokenizer.from_pretrained(MODEL_ID)
    model = CLIPTextModel.from_pretrained(MODEL_ID)
    model.eval()

    sys.stderr.write(f"Encoding {len(prompts)} prompts...\n")
    batch_size = 64
    all_embeddings: list[torch.Tensor] = []

    for i in range(0, len(prompts), batch_size):
        batch = prompts[i : i + batch_size]
        inputs = tokenizer(batch, padding=True, truncation=True, return_tensors="pt")
        with torch.no_grad():
            outputs = model(**inputs)
        embeddings = outputs.pooler_output
        embeddings = embeddings / embeddings.norm(dim=-1, keepdim=True)
        all_embeddings.append(embeddings)

    matrix = torch.cat(all_embeddings, dim=0)
    assert matrix.shape == (len(prompts), DIM), f"Expected ({len(prompts)}, {DIM}), got {matrix.shape}"

    sys.stdout.buffer.write(matrix.numpy().astype("<f4").tobytes())
    sys.stderr.write(f"Done: {matrix.shape[0]} x {matrix.shape[1]} embeddings\n")


if __name__ == "__main__":
    main()
