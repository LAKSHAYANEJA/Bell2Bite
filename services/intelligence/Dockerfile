# Build context: repository root (.)
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app:/app/contracts_py

RUN pip install --no-cache-dir "fastapi>=0.115.0" "pydantic>=2.9.0" "uvicorn>=0.32.0"

COPY packages/contracts/python /app/contracts_py
COPY services/intelligence/app /app/app

RUN python -c "import uvicorn; from app.main import app; assert app is not None"

RUN addgroup --system bell2bite && adduser --system --ingroup bell2bite bell2bite
USER bell2bite

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=2).read()" || exit 1

CMD ["sh", "-c", "exec python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
