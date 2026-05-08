# AI Interview System

A 100% local, AI-powered interview platform designed to help candidates practice and refine their interview skills. This system uses local LLMs for intelligence, ensuring privacy and offline capability.

## 🚀 Key Features

- **Local AI Intelligence**: Powered by Ollama (Phi-3 Mini by default).
- **Speech-to-Text & Text-to-Speech**: Integrated voice interactions.
- **Interview Intelligence**: Analysis of resumes and dynamic question generation.
- **Privacy First**: Everything runs on your machine; no data leaves your local environment.

---

## 🛠️ Prerequisites

Before you begin, ensure you have the following installed on your system:

1.  **Python 3.10+**: [Download Python](https://www.python.org/downloads/)
2.  **Node.js (v18+)**: [Download Node.js](https://nodejs.org/)
3.  **Ollama**: [Download Ollama](https://ollama.com/)
4.  **FFmpeg**: Required for audio processing.
    - **Windows**: `winget install ffmpeg`
    - **macOS**: `brew install ffmpeg`
    - **Linux**: `sudo apt install ffmpeg`
5.  **NVIDIA GPU (Optional)**: For faster audio transcription (Whisper) and LLM inference. Ensure CUDA drivers are installed if you have a compatible GPU.

---

## 📦 Setup & Installation

### 1. Backend Setup

Open a terminal in the root directory and follow these steps:

```bash
# Navigate to backend directory
cd backend

# Create a virtual environment (optional but recommended)
python -m venv venv
# Activate it (Windows)
.\venv\Scripts\activate
# Activate it (macOS/Linux)
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Ollama Configuration

Ensure Ollama is running and pull the required model:

```bash
ollama pull phi3:mini
```

### 3. Frontend Setup

Open a new terminal in the root directory:

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install
```

---

## 🏃 Running the Application

To run the full system, you need to start both the backend and the frontend.

### Start the Backend

From the `backend` directory:

```bash
python main.py
```
The backend will start at `http://localhost:8000`.

### Start the Frontend

From the `frontend` directory:

```bash
npm run dev
```
The frontend will start at `http://localhost:5173` (or the port shown in your terminal).

---

## ⚙️ Configuration

You can override default settings by creating a `.env` file in the `backend` directory:

```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=phi3:mini
```

---

## 📄 License

This project is licensed under the MIT License.
