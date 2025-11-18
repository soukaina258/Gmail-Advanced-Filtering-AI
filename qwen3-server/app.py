# app.py (updated to use non-thinking prompt format)
import os
from fastapi import FastAPI
from pydantic import BaseModel
from huggingface_hub import hf_hub_download
from llama_cpp import Llama

app = FastAPI()

# Hugging Face token from environment variable (required for downloads without rate limits)
HF_TOKEN = os.getenv('HF_TOKEN')

# Model configuration
MODEL_REPO = "enacimie/Qwen3-0.6B-Q4_K_M-GGUF"
MODEL_FILE = "qwen3-0.6b-q4_k_m.gguf"
MODEL_DIR = "/app/models"
MODEL_PATH = os.path.join(MODEL_DIR, MODEL_FILE)

# Download model if not present
if not os.path.exists(MODEL_PATH):
    os.makedirs(MODEL_DIR, exist_ok=True)
    hf_hub_download(
        repo_id=MODEL_REPO,
        filename=MODEL_FILE,
        local_dir=MODEL_DIR,
        token=HF_TOKEN  # Pass token to avoid rate limits
    )

# Load the model (CPU-only, with BLAS/OpenMP for better performance)
llm = Llama(
    MODEL_PATH,
    n_ctx=2048,       # Context length
    n_threads=4,      # Number of CPU threads (adjust based on Cloud Run CPU allocation)
    verbose=False     # Suppress verbose output
)

class PredictRequest(BaseModel):
    prompt: str
    max_tokens: int = 200
    temperature: float = 0.7

@app.post("/predict")
def predict(request: PredictRequest):
    # Format the prompt in Qwen's ChatML style for non-thinking mode (hard switch equivalent)
    formatted_prompt = (
        f"<|im_start|>user\n{request.prompt}<|im_end|>\n"
        f"<|im_start|>assistant\n"
        f"<think>\n\n</think>\n\n"  # Empty think block to disable thinking mode
    )

    # Generate response
    output = llm(
        formatted_prompt,
        max_tokens=request.max_tokens,
        temperature=request.temperature,
        stop=["<|im_end|>"],
        echo=False
    )

    generated_text = output["choices"][0]["text"].strip()

    # Post-process to remove any residual <think>...</think> if present (fallback)
    if '<think>' in generated_text and '</think>' in generated_text:
        generated_text = generated_text.split('</think>', 1)[-1].strip()

    return {"generated_text": generated_text}