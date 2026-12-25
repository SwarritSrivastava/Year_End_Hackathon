#!/bin/sh
set -e

: "${SARVAM_CHAT_MODEL:=sarvam-105b}"
: "${SARVAM_EMBEDDING_MODEL:=embeddinggemma-2}"
: "${SARVAM_API_BASE:=https://api.sarvam.ai/v2}"

CONFIG=/tmp/litellm_config.yaml

cat > "$CONFIG" <<EOF
model_list:
  - model_name: buddy-chat
    litellm_params:
      model: openai/${SARVAM_CHAT_MODEL}
      api_key: os.environ/SARVAM_API_KEY
      api_base: ${SARVAM_API_BASE}
      timeout: 120
      allowed_openai_params: ["reasoning_effort", "response_format"]
  - model_name: buddy-embed
    litellm_params:
      model: openai/${SARVAM_EMBEDDING_MODEL}
      api_key: os.environ/SARVAM_API_KEY
      api_base: ${SARVAM_API_BASE}
    model_info:
      mode: embedding

litellm_settings:
  telemetry: False
  drop_params: True
  num_retries: 2
  request_timeout: 120

general_settings:
  master_key: os.environ/LITELLM_MASTER_KEY
  disable_spend_logs: True
EOF

exec litellm --config "$CONFIG" --host 0.0.0.0 --port 4000 --num_workers 1
