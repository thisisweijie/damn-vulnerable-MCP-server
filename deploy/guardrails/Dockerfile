FROM python:3.11-slim

WORKDIR /app

# nemoguardrails pulls a fair bit (langchain, openai client). This image is the
# guardrail demo only; it is separate from the lab image so the lab stays lean.
RUN pip install --no-cache-dir \
    "nemoguardrails>=0.25.0" \
    "fastapi>=0.111.0" \
    "uvicorn>=0.30.0" \
    "httpx>=0.27.0"

COPY guard.py guard_service.py ./

EXPOSE 8090

CMD ["uvicorn", "guard_service:app", "--host", "0.0.0.0", "--port", "8090"]
