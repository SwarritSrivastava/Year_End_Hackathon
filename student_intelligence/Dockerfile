FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY sie ./sie
ENV SEED_DIR=/seed_data MASTERY_BANK_DIR=/seed_data/mastery SIE_STORE_DIR=/app/state
EXPOSE 8001
CMD ["uvicorn", "sie.api:app", "--host", "0.0.0.0", "--port", "8001"]
