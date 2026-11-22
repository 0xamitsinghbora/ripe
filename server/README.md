# Flow Server

FastAPI backend for the Flow app. Uses Ollama with Gemma 3 for food identification, diet planning, workout generation, and health recommendations.

## Prerequisites

- Python 3.11+
- [Ollama](https://ollama.ai/) installed and running

## Setup

### 1. Install Ollama and pull the model

```bash
# Install Ollama (see https://ollama.ai/download)
# Then pull the Gemma 3 4B model:
ollama pull gemma3:4b
```

### 2. Install Python dependencies

```bash
cd server
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Configure environment

```bash
cp .env.example .env
# Edit .env and set your API_KEY
```

### 4. Start the server

```bash
python main.py
```

Server runs at `http://localhost:8000`. API docs at `http://localhost:8000/docs`.

## Expose via Cloudflare Tunnel

To make the server accessible from your mobile app:

```bash
# Install cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
cloudflared tunnel --url http://localhost:8000
```

This gives you a public `https://*.trycloudflare.com` URL. Set this as `baseUrl` in the app's `lib/server/config.ts`.

For a persistent tunnel with a custom domain:

```bash
cloudflared tunnel create flow
cloudflared tunnel route dns flow api.yourdomain.com
cloudflared tunnel run flow
```

## API Endpoints

All endpoints require `X-API-Key` header (when `API_KEY` env var is set).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/food/identify` | Identify food from photo (multipart form, `photo` field) |
| POST | `/api/food/nutrients` | Look up nutrients by food name |
| POST | `/api/plans/diet` | Generate personalized diet plan |
| POST | `/api/plans/workout` | Generate workout plan |
| POST | `/api/health/recommendations` | Get health recommendations |
| GET | `/health` | Health check (no auth required) |

## FDC Database

The server reads the bundled FDC nutrition database from `../assets/food/`. These binary files are shared with the React Native app and contain USDA FoodData Central data for ~8000 foods with 37 nutrients each.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `API_KEY` | (none) | API key for authentication. If unset, auth is disabled. |
| `OLLAMA_HOST` | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_MODEL` | `gemma3:4b` | Model name for text and vision inference |
| `FDC_ASSETS_DIR` | `../assets/food` | Path to FDC binary database files |
