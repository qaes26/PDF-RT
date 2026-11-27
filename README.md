# PDF Master

**PDF Master** is a privacy-first, bilingual (**Arabic RTL** default & **English LTR**) web platform for converting, editing, compressing, signing, OCR-extracting, and organizing **PDF documents and images** locally with zero third-party file uploads.

- **38 UI Tool Cards** across 4 categories (**37 unique backend tool engines** + `images-to-pdf` surfaced in both *Convert to PDF* and *Image Tools*)
- **Local-First Privacy**: Every file stays on your server inside an isolated per-job directory (`backend/tmp_jobs/<job_id>`) and is automatically deleted after the configured TTL (`15` minutes by default).
- **Modern UI**: Next.js 15 App Router, TypeScript, Tailwind CSS (Dark & Light themes), Glassmorphism, Framer Motion micro-interactions, real XHR upload/processing progress bars, cooperative job cancellation, interactive page reordering, canvas/typed/image PDF signing, visual PDF/image cropping, and instant ZIP bundling.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [All 38 Tools](#all-38-tools)
3. [Capabilities & Optional External Tools](#capabilities--optional-external-tools)
4. [Quick Start (Local Windows / Linux / macOS)](#quick-start-local-windows--linux--macos)
5. [Docker Production Deployment & HTTPS](#docker-production-deployment--https)
6. [Environment Variables](#environment-variables)
7. [Security, Privacy & Auto-Cleanup Design](#security-privacy--auto-cleanup-design)
8. [Verification & Testing](#verification--testing)

---

## Architecture Overview

```text
                ┌──────────────────────────────────────┐
                │     Nginx Reverse Proxy (:80 / :443) │
                │  • 150M max body size                │
                │  • TLS / HSTS / CSP / Sec Headers    │
                └──────────┬──────────────────┬────────┘
                           │ /                │ /api/*
                           ▼                  ▼
           ┌───────────────────────┐  ┌────────────────────────────────┐
           │  Next.js 15 Frontend  │  │     FastAPI Backend (:8000)    │
           │  (Standalone :3000)   │  │     uvicorn --workers 1        │
           │  • AR RTL / EN LTR    │  │  • Security magic-byte checks  │
           │  • Interactive Editors│  │  • ThreadPoolExecutor Jobs     │
           │  • XHR Progress Bar   │  │  • Auto-Cleanup TTL Loop (60s) │
           └───────────────────────┘  │  • SQLite Local Telemetry      │
                                      └────────────────┬───────────────┘
                                                       │
                          ┌────────────────────────────┼────────────────────────────┐
                          ▼                            ▼                            ▼
               Python Native Engines      Optional Host Binaries         Local Storage
         (PyMuPDF, pypdf, ReportLab,     (LibreOffice soffice,          (tmp_jobs/<id>/,
          Pillow, pdf2docx, pdfplumber,   Tesseract OCR ara+eng,         data/telemetry.db,
          RapidOCR, rembg, xhtml2pdf)     Edge/Chromium headless)        ~/.u2net weights)
```

### Repository Layout

| Path | Purpose |
| :--- | :--- |
| `backend/app/main.py` | FastAPI entrypoint (`app.main:app`), lifespan startup/shutdown, CORS, security headers |
| `backend/app/core/` | `config.py`, `security.py`, `storage.py`, `jobs.py`, `rate_limit.py`, `telemetry.py` |
| `backend/app/models/` | Pydantic request/response schemas (`schemas.py`) and tool catalog (`tools.py`) |
| `backend/app/api/` | Endpoints for `/api/health`, `/api/capabilities`, `/api/tools`, `/api/pdf/inspect`, `/api/image/inspect`, `/api/jobs/*`, `/api/admin/*`, `/api/contact` |
| `backend/app/services/` | Processing engines: `to_pdf.py`, `from_pdf.py`, `pdf_edit.py`, `image_tools.py`, `capabilities.py`, `dispatcher.py`, `utils.py` |
| `backend/tests/` | Automated `pytest` suite covering all 37 backend tools and API security checks |
| `backend/Dockerfile` | Python 3.11-slim image with LibreOffice, Tesseract (`ara`+`eng`), Poppler, Noto & DejaVu fonts |
| `frontend/src/lib/` | Typed API client (`api.ts`), bilingual dictionary (`i18n.ts`), all 38 tool definitions (`tools.ts`), TS models (`types.ts`) |
| `frontend/src/components/` | `UploadWorkspace`, `PageReorderGrid`, `SignatureCanvas`, `InteractivePdfEditor`, `ImageEditorPanel`, `ResultsPanel`, `FilePreviewPanel`, `Navbar`, `Footer` |
| `frontend/src/app/` | Routes: `/` (Home + smart dropzone), `/tools`, `/tools/[slug]`, `/about`, `/privacy`, `/terms`, `/contact`, `/admin` |
| `frontend/Dockerfile` | Multi-stage Node 22 Alpine build producing Next.js standalone server |
| `deploy/nginx.conf` | Reverse proxy config with HTTP `:80`, HTTPS/TLS `:443` template, security headers, and `150M` upload cap |
| `docker-compose.yml` | Orchestrates `backend`, `frontend`, and `nginx` with persistent volumes and health checks |
| `start.ps1` / `start.sh` | One-command local launchers for Windows PowerShell and Linux/macOS |

> **Why single-worker Uvicorn (`--workers 1`)?**  
> `JobManager` stores live job progress, cancellation events, and metadata in process memory while dispatching CPU/IO conversion work across `MAX_WORKERS` threads in a `ThreadPoolExecutor`. Running a single Uvicorn process guarantees that job submission, polling, cancellation, and downloads share consistent state.

---

## All 38 Tools

### 1. Convert to PDF (`to-pdf` — 8 tools)

| # | Tool ID | Name (EN / AR) | Accepted Formats |
| :-: | :--- | :--- | :--- |
| 1 | `word-to-pdf` | Word to PDF / تحويل Word إلى PDF | `.doc`, `.docx` |
| 2 | `jpg-to-pdf` | JPG to PDF / تحويل JPG إلى PDF | `.jpg`, `.jpeg` |
| 3 | `png-to-pdf` | PNG to PDF / تحويل PNG إلى PDF | `.png` |
| 4 | `images-to-pdf` | Images to PDF / تحويل الصور إلى PDF | `.jpg`, `.jpeg`, `.png`, `.webp`, `.bmp`, `.tiff`, `.tif` |
| 5 | `powerpoint-to-pdf` | PowerPoint to PDF / تحويل PowerPoint إلى PDF | `.ppt`, `.pptx` |
| 6 | `excel-to-pdf` | Excel to PDF / تحويل Excel إلى PDF | `.xls`, `.xlsx` |
| 7 | `html-to-pdf` | HTML to PDF / تحويل HTML إلى PDF | `.html`, `.htm` |
| 8 | `txt-to-pdf` | TXT to PDF / تحويل نص TXT إلى PDF | `.txt` |

### 2. Convert from PDF (`from-pdf` — 7 tools)

| # | Tool ID | Name (EN / AR) | Output |
| :-: | :--- | :--- | :--- |
| 9 | `pdf-to-word` | PDF to Word / تحويل PDF إلى Word | `.docx` |
| 10 | `pdf-to-jpg` | PDF to JPG / تحويل PDF إلى JPG | `.jpg` per page (+ ZIP) |
| 11 | `pdf-to-png` | PDF to PNG / تحويل PDF إلى PNG | `.png` per page (+ ZIP) |
| 12 | `pdf-to-powerpoint` | PDF to PowerPoint / تحويل PDF إلى PowerPoint | `.pptx` |
| 13 | `pdf-to-excel` | PDF to Excel / تحويل PDF إلى Excel | `.xlsx` |
| 14 | `pdf-to-text` | PDF to Text (with OCR) / استخراج النص من PDF (مع OCR) | `.txt` + preview |
| 15 | `extract-pdf-images` | Extract Images from PDF / استخراج الصور من PDF | `.png` / `.jpg` (+ ZIP) |

### 3. Edit & Organize PDF (`pdf-edit` — 15 tools)

| # | Tool ID | Name (EN / AR) | Key Capabilities |
| :-: | :--- | :--- | :--- |
| 16 | `merge-pdf` | Merge PDF / دمج ملفات PDF | Multi-file ordered merge |
| 17 | `split-pdf` | Split PDF / تقسيم PDF | Ranges, every-N pages, or single pages (+ ZIP) |
| 18 | `compress-pdf` | Compress PDF / ضغط PDF | `low`/`medium`/`high` optimization & savings stats |
| 19 | `rotate-pdf` | Rotate PDF / تدوير صفحات PDF | 90° / 180° / 270° on all or selected pages |
| 20 | `delete-pdf-pages` | Delete PDF Pages / حذف صفحات PDF | Visual page selection removal |
| 21 | `reorder-pdf-pages` | Reorder PDF Pages / إعادة ترتيب صفحات PDF | Drag-and-drop 1-based page ordering |
| 22 | `extract-pdf-pages` | Extract PDF Pages / استخراج صفحات PDF | Save selected pages as standalone PDF |
| 23 | `add-page-numbers` | Add Page Numbers / إضافة أرقام الصفحات | Position, start #, format, Arabic/Latin digits, color |
| 24 | `add-watermark` | Add Watermark / إضافة علامة مائية | Arabic-shaped text or image overlay, opacity, angle, tile |
| 25 | `protect-pdf` | Protect PDF / حماية PDF بكلمة مرور | AES-256 encryption, user/owner password, permissions |
| 26 | `unlock-pdf` | Unlock PDF / فك قفل PDF | Password verification & decryption |
| 27 | `sign-pdf` | Sign PDF / توقيع PDF إلكترونياً | Draw, type, or upload PNG signature at normalized coordinates |
| 28 | `edit-pdf` | Edit PDF / تعديل PDF | Interactive text annotations & image overlays per page |
| 29 | `crop-pdf` | Crop PDF / قص صفحات PDF | Normalized rectangular crop area across pages |
| 30 | `compare-pdf` | Compare PDF / مقارنة ملفات PDF | Text diff JSON, highlighted visual diffs & PDF report |

### 4. Image Tools (`image-tools` — 7 dedicated tools + `images-to-pdf` card = 8 UI cards)

| # | Tool ID | Name (EN / AR) | Key Capabilities |
| :-: | :--- | :--- | :--- |
| 31 | `convert-image` | Convert Image Format / تحويل صيغة الصور | Batch JPG / PNG / WEBP conversion |
| 32 | `compress-image` | Compress Image / ضغط الصور | Quality tuning, PNG quantization & savings stats |
| 33 | `resize-image` | Resize Image / تغيير أبعاد الصور | Exact pixels or percentage with aspect lock |
| 34 | `crop-image` | Crop Image / قص الصور | Interactive normalized/pixel rectangular crop |
| 35 | `rotate-image` | Rotate & Flip Image / تدوير وعكس الصور | Any rotation angle + horizontal/vertical flip |
| 36 | `enhance-image` | Enhance Image Quality / تحسين جودة الصور | Sharpness, contrast, brightness, autocontrast, 2x upscale |
| 37 | `remove-background` | Remove Background / إزالة خلفية الصور | AI foreground segmentation to transparent PNG (`rembg`) |
| 38 | `images-to-pdf` *(card)* | Images to PDF / تحويل الصور إلى PDF | Surfaced in both *To PDF* and *Image Tools* |

---

## Capabilities & Optional External Tools

PDF Master inspects host binaries and Python packages dynamically via `GET /api/capabilities` (displayed live on `/admin` and tool pages). The table below explicitly explains what works natively out-of-the-box vs. where external binaries or model weights enhance or are required for specific conversions:

| Capability / Tool Group | Native Out-of-the-Box (Python Wheels Only) | Enhanced / Required External Dependency | Notes & Automatic Fallback Behavior |
| :--- | :--- | :--- | :--- |
| **Image-to-PDF, PDF-to-JPG/PNG, Extract PDF Images, Merge, Split, Compress, Rotate, Delete, Reorder, Extract Pages, Crop, Compare, Page Numbers, Watermark, Sign, Edit, Protect, Unlock** | **100% Native** (`PyMuPDF`, `pypdf`, `ReportLab`, `Pillow`, `img2pdf`, `cryptography`, `arabic-reshaper`, `python-bidi`) | None | Requires only a system Unicode TTF font (Windows system fonts or `fonts-noto-core`/`fonts-dejavu` in Linux/Docker) for Arabic glyphs. |
| **TXT to PDF** (`txt-to-pdf`) | **100% Native** (`ReportLab` + `arabic-reshaper` + `python-bidi`) | System Arabic-capable TTF font | Automatically detects RTL Arabic lines and renders crisp Unicode text. |
| **Image Format Convert, Compress, Resize, Crop, Rotate, Enhance** | **100% Native** (`Pillow`) | None | Automatically handles EXIF orientation and alpha channels. |
| **PDF to Word / Excel / PowerPoint** (`pdf-to-word`, `pdf-to-excel`, `pdf-to-powerpoint`) | **100% Native** (`pdf2docx`, `pdfplumber`, `openpyxl`, `python-pptx`, `PyMuPDF`) | None | `pdf-to-word` automatically falls back to `PyMuPDF` + `python-docx` if `pdf2docx` hits an unusual PDF structure. |
| **Word / Excel / PowerPoint to PDF** (`word-to-pdf`, `excel-to-pdf`, `powerpoint-to-pdf`) | Modern `.docx`, `.xlsx`, `.pptx` work via native Python fallbacks (`ReportLab` / `PyMuPDF`) | **LibreOffice (`soffice`)** *(included in `backend/Dockerfile`)*; optional **Edge/Chrome headless** | **Legacy binary formats (`.doc`, `.xls`, `.ppt`) require LibreOffice (`soffice`).** For `.docx`/`.xlsx`/`.pptx`, PDF Master tries LibreOffice first (highest fidelity), then Edge/Chrome `--print-to-pdf`, then native Python (`ReportLab` / `PyMuPDF`). |
| **HTML to PDF** (`html-to-pdf`) | Sanitized HTML rendering via `xhtml2pdf` / `PyMuPDF` | **Microsoft Edge / Google Chrome / Chromium headless** | Uses headless browser `--print-to-pdf` when available for modern CSS/RTL layout fidelity; falls back cleanly to `xhtml2pdf` (or `PyMuPDF` text layout). |
| **PDF to Text with OCR** (`pdf-to-text`) | Embedded digital PDF text via `PyMuPDF`; scanned pages via bundled **`rapidocr-onnxruntime`** | **Tesseract OCR (`tesseract`) + `ara` & `eng` traineddata** *(included in `backend/Dockerfile`)* | Scanned pages (<10 extracted chars) trigger OCR automatically: tries Tesseract (`ara+eng`) first if installed, otherwise uses bundled `rapidocr-onnxruntime`. **Arabic OCR on scanned pages requires Tesseract with `ara` traineddata** for accurate results. |
| **Remove Background** (`remove-background`) | `rembg` & `onnxruntime` Python packages are in `requirements.txt` | **ONNX model weights (`u2netp.onnx` / `u2net.onnx`)** | Model weights (~4.7 MB for `u2netp`, ~176 MB for `u2net`) are **not** bundled in the pip wheel and download automatically to `~/.u2net` (`$U2NET_HOME`) on first online run. For offline/air-gapped hosts, pre-place `u2netp.onnx` in `$U2NET_HOME`. |

---

## Quick Start (Local Windows / Linux / macOS)

### Prerequisites
- **Python 3.11+**
- **Node.js 20+ / 22+** and `npm`
- *(Optional for local host)*: LibreOffice (`soffice`), Tesseract OCR (`tesseract` with `ara` + `eng`), Microsoft Edge or Chrome

### Option A: One-Command Launchers

**Windows (PowerShell):**
```powershell
# Development mode (FastAPI --reload on :8000 + Next.js dev on :3000)
.\start.ps1

# Production mode (builds Next.js and starts next start + uvicorn)
.\start.ps1 -Mode prod
```

**Linux / macOS (Bash):**
```bash
chmod +x start.sh

# Development mode
./start.sh

# Production mode
./start.sh --mode prod
```

Both launchers automatically create `backend/.venv` if missing, install `backend/requirements.txt` and `frontend/node_modules`, wait for `GET /api/health`, and cleanly shut down both servers on `Ctrl+C`.

### Option B: Manual Setup

1. **Backend**:
   ```bash
   cd backend
   py -3.11 -m venv .venv          # Linux/macOS: python3.11 -m venv .venv
   # Activate: .\.venv\Scripts\Activate.ps1  (Linux/macOS: source .venv/bin/activate)
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
   ```
2. **Frontend** (in a second terminal):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://127.0.0.1:3000` (API interactive docs at `http://127.0.0.1:8000/docs`).

---

## Docker Production Deployment & HTTPS

The Docker Compose stack runs **three services**:
1. **`backend`** (`python:3.11-slim` + LibreOffice + Tesseract `ara`/`eng` + Poppler + Noto/DejaVu fonts + Python packages)
2. **`frontend`** (`node:22-alpine` multi-stage standalone Next.js server)
3. **`nginx`** (`nginx:1.27-alpine` reverse proxy with security headers and `150M` upload limit)

### 1. Configure Environment & Start

```bash
cp .env.example .env
# Edit .env as needed (e.g., MAX_FILE_SIZE_MB, FILE_TTL_MINUTES, CORS_ORIGINS)

docker compose up -d --build
```

Verify all services are healthy:
```bash
docker compose ps
curl http://localhost/api/health
curl http://localhost/api/capabilities
```

Named Docker volumes persist across restarts:
- `backend_tmp`: `/app/backend/tmp_jobs` (auto-purged every 60s after `FILE_TTL_MINUTES`)
- `backend_data`: `/app/backend/data` (SQLite telemetry & contact submissions)
- `rembg_models`: `/home/appuser/.u2net` (cached `rembg` ONNX weights)

### 2. Enable HTTPS / TLS in Production

1. Obtain TLS certificates for your domain (e.g., via Let's Encrypt / Certbot) and place `fullchain.pem` and `privkey.pem` in `./deploy/certs/`.
2. Update `.env`:
   ```env
   CORS_ORIGINS=https://your-domain.com,https://www.your-domain.com
   NEXT_PUBLIC_API_URL=/api
   ```
3. In `docker-compose.yml`, uncomment the certificate volume mount under `nginx`:
   ```yaml
   - ./deploy/certs:/etc/nginx/certs:ro
   ```
4. In `deploy/nginx.conf`:
   - Uncomment the `server { listen 443 ssl; ... }` template block and set `server_name your-domain.com www.your-domain.com;`.
   - In the `listen 80` block, redirect all non-ACME traffic to HTTPS (`return 301 https://$host$request_uri;`).
5. Reload Nginx:
   ```bash
   docker compose up -d nginx
   docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload
   ```

---

## Environment Variables

Defined in [`.env.example`](.env.example) and read by [`backend/app/core/config.py`](backend/app/core/config.py), [`frontend/next.config.mjs`](frontend/next.config.mjs), and [`docker-compose.yml`](docker-compose.yml):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `APP_ENV` | `production` | Application environment label |
| `DEBUG` | `false` | FastAPI debug mode flag |
| `MAX_FILE_SIZE_MB` | `100` | Maximum allowed size per uploaded file in MB (Nginx allows up to `150M`) |
| `FILE_TTL_MINUTES` | `15` | Auto-deletion lifetime for completed/idle job temp directories |
| `CLEANUP_INTERVAL_SECONDS` | `60` | Background storage sweep interval |
| `MAX_FILES_PER_JOB` | `50` | Maximum uploaded files per single job |
| `MAX_PDF_PAGES` | `500` | Maximum allowed pages per PDF |
| `MAX_WORKERS` | `4` | ThreadPoolExecutor worker threads inside backend |
| `RATE_LIMIT_PER_MINUTE` | `120` | Sliding-window per-IP request cap (`X-Forwarded-For` aware) |
| `CORS_ORIGINS` | `http://localhost,...` | Comma-separated or JSON array of allowed browser origins |
| `NEXT_PUBLIC_API_URL` | `/api` | Browser API base (`/api` behind Nginx; `http://localhost:8000` for direct local uploads) |
| `BACKEND_INTERNAL_URL` | `http://127.0.0.1:8000` | Server-side Next.js rewrite target (`http://backend:8000` inside Compose) |

---

## Security, Privacy & Auto-Cleanup Design

1. **Upload Validation (`backend/app/core/security.py`)**:
   - Blocks dangerous extensions (`.exe`, `.dll`, `.bat`, `.cmd`, `.ps1`, `.sh`, `.msi`, `.vbs`, `.js`, `.jar`, `.elf`, `.so`, `.apk`, etc.).
   - Enforces per-tool extension allowlists and `MAX_FILE_SIZE_MB` / `MAX_PDF_PAGES` / `MAX_FILES_PER_JOB` bounds.
   - Verifies magic-byte signatures (`%PDF-`, `PK\x03\x04` + internal `word/`/`xl/`/`ppt/` OOXML entries, OLE2 signatures, PNG/JPEG/WEBP/BMP/TIFF headers, UTF text control-char checks) and rejects executable headers (`MZ`, `\x7fELF`, Mach-O) even if renamed.
   - Sanitizes uploaded filenames to strip path traversal (`..`, `/`, `\`) and unsafe characters.
2. **HTML Sanitization (`backend/app/services/to_pdf.py`)**:
   - Strips `<script>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<base>`, `<meta http-equiv="refresh">`, `on*` event attributes, and `javascript:`/`vbscript:` URIs before rendering `html-to-pdf`.
3. **Abuse Protection (`backend/app/core/rate_limit.py`)**:
   - Thread-safe per-IP sliding-window rate limiter returning HTTP `429` with `Retry-After` header.
4. **Isolated Ephemeral Storage & Auto-Purge (`backend/app/core/storage.py`)**:
   - Every job writes exclusively inside `backend/tmp_jobs/<job_id>/input` and `output`.
   - A background asyncio loop sweeps expired job folders every `CLEANUP_INTERVAL_SECONDS` (default `60s`) once older than `FILE_TTL_MINUTES` (default `15m`) and purges expired job metadata from memory.
   - Administrators can inspect live temp directory counts/bytes and force immediate cleanup from `/admin` (`POST /api/admin/cleanup`).
5. **Local Telemetry & Reverse Proxy Hardening**:
   - Job execution metrics (counts, duration, status, errors) and `/contact` inquiries are stored strictly locally in SQLite (`backend/data/telemetry.db`) with zero external network calls.
   - `deploy/nginx.conf` configures `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, and `Strict-Transport-Security` (in the HTTPS template).

---

## Verification & Testing

### Backend Test Suite
```bash
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
# Linux / macOS:
# backend/.venv/bin/python -m pytest backend/tests -v
```

### Frontend Typecheck & Production Build
```bash
cd frontend
npx tsc --noEmit
npm run build
```
