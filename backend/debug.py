import os
from google import genai

key = "AQ.Ab8RN6J0XGnZP_VymOxO_yH8ZEdHPxPNLI0xkUUAZd444lLZwQ"
client = genai.Client(api_key=key)

models = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.0-flash-lite']

for m in models:
    try:
        response = client.models.generate_content(
            model=m,
            contents="hello"
        )
        print(f"SUCCESS: {m}")
    except Exception as e:
        print(f"FAILED {m}: {e}")
