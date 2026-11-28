# Hugging Face Docker Space for the extension's scoring server (D-104).
# Build context is a staging folder made by .github/workflows/deploy-space.yml:
# this file, requirements.txt, README.md, and the repo's app/, common/, nlp/, config/.
FROM python:3.11-slim

RUN useradd -m -u 1000 user
WORKDIR /home/user/app

COPY requirements.txt .
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

COPY --chown=user app/ app/
COPY --chown=user common/ common/
COPY --chown=user nlp/ nlp/
COPY --chown=user config/ config/

USER user
ENV PYTHONUNBUFFERED=1
EXPOSE 7860
CMD ["python", "-m", "app.score_server", "--host", "0.0.0.0", "--port", "7860"]
