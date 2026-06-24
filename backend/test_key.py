import os
import json
from dotenv import load_dotenv
import google.generativeai as genai

load_dotenv()
key = os.getenv("GEMINI_API_KEY", "")
out = {"key_len": len(key)}
try:
    genai.configure(api_key=key)
    model = genai.GenerativeModel('gemini-2.5-flash')
    response = model.generate_content("hello")
    out["status"] = "Success"
except Exception as e:
    out["status"] = type(e).__name__
    out["error"] = str(e)
with open("test_key_result.json", "w") as f:
    json.dump(out, f, indent=2)
