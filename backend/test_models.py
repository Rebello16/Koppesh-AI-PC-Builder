import os
from dotenv import load_dotenv
from google import genai

load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

client = genai.Client(api_key=GEMINI_API_KEY)

models_to_try = [
    'gemini-2.0-flash-lite',
    'gemini-2.0-flash',
    'gemini-1.5-flash',
    'gemini-1.5-flash-8b',
    'gemini-2.5-flash-preview-04-17',
    'gemini-2.5-pro-preview-03-25',
]

for m in models_to_try:
    try:
        response = client.models.generate_content(
            model=m,
            contents="test"
        )
        print(f"{m}: SUCCESS")
    except Exception as e:
        print(f"{m}: FAILED - {e}")
