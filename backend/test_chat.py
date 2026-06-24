import asyncio
from groq import AsyncGroq
import os
from dotenv import load_dotenv
load_dotenv()
key = os.getenv('GROQ_API_KEY')

async def test():
    client = AsyncGroq(api_key=key)
    messages = [
        {"role": "system", "content": 'You are Koppesh, an AI PC Building Assistant. Return ONLY raw JSON: {"reply":"...","recommended_build":null,"total_price":null,"total_wattage":null}'},
        {"role": "user", "content": "Build me a gaming PC for 1000 USD"}
    ]
    try:
        print("Sending request...")
        r = await client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=messages,
            max_tokens=1024,
            temperature=0.0
        )
        text = r.choices[0].message.content
        print("RESPONSE LENGTH:", len(text))
        print("FIRST 300 CHARS:", text[:300])
    except Exception as e:
        print("ERROR:", type(e).__name__, str(e))

asyncio.run(test())
