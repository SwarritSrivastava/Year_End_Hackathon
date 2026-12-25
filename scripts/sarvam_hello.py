import os
import sys

from sarvamai import SarvamAI

api_key = os.environ.get("SARVAM_API_KEY", "").strip()
if not api_key:
    sys.exit("SARVAM_API_KEY is empty. Add it to .env first.")

client = SarvamAI(api_subscription_key=api_key)
response = client.chat.completions_v2(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Explain recursion to a beginner in two sentences."}],
    max_tokens=200,
)
print(response.choices[0].message.content)
