# PDF Master Backend — Production Python 3.11 Image
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DEBIAN_FRONTEND=noninteractive \
    HOME=/home/appuser \
    U2NET_HOME=/home/appuser/.u2net

# System conversion, OCR, PDF rendering, and Arabic/Latin font packages
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice \
    tesseract-ocr \
    tesseract-ocr-ara \
    tesseract-ocr-eng \
    poppler-utils \
    fonts-noto-core \
    fonts-dejavu \
    libglib2.0-0 \
    libgomp1 \
    libgl1 \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY requirements.txt ./requirements.txt
RUN pip install --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Non-root execution with writable temp, telemetry DB, LibreOffice profile, and u2net cache dirs
RUN groupadd --system --gid 1001 appuser \
    && useradd --system --uid 1001 --gid 1001 --create-home --home-dir /home/appuser appuser \
    && mkdir -p /app/backend/tmp_jobs /app/backend/data /home/appuser/.u2net /home/appuser/.config/libreoffice \
    && chown -R appuser:appuser /app /home/appuser

COPY --chown=appuser:appuser app ./app
COPY --chown=appuser:appuser pytest.ini ./pytest.ini

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=25s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=5)" || exit 1

# Single Uvicorn worker preserves in-memory JobManager state while MAX_WORKERS drives ThreadPoolExecutor concurrency
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips", "*"]
