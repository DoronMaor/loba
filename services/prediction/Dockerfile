FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:0.5.14 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
COPY src ./src

RUN uv sync --frozen --no-dev --no-editable \
    && useradd --create-home --uid 10001 appuser

USER appuser

EXPOSE 8090

CMD ["/app/.venv/bin/uvicorn", "loba_prediction.app:app", "--host", "0.0.0.0", "--port", "8090"]
