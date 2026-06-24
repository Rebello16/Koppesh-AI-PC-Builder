import os
from dotenv import load_dotenv

load_dotenv()
print("KEY FROM ENV:", os.getenv("GROQ_API_KEY"))
