import os
import json
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY)

def search_local_pc_parts(category: str, query: str) -> str:
    """Search the local database for PC parts with exact specs."""
    print(f"[TOOL CALLED] category={category}, query={query}")
    return json.dumps([{"name": f"Fake {query} 9000", "price": 500, "specs": {"cores": 12}}])

chat = client.chats.create(
    model="gemini-2.5-flash",
    config=types.GenerateContentConfig(
        tools=[search_local_pc_parts],
        temperature=0.0
    )
)

print("Sending message...")
response = chat.send_message("Please recommend a CPU for gaming. Use search_local_pc_parts for 'AMD Ryzen'.")
print("Response text:", response.text)
