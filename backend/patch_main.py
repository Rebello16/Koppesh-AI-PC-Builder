import re

with open('main.py', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace imports
content = content.replace('import google.generativeai as genai', 'from google import genai\nfrom google.genai import types\nimport re')

# Replace globals
content = content.replace(
'''if GEMINI_API_KEY and GEMINI_API_KEY != "your_api_key_here":
    genai.configure(api_key=GEMINI_API_KEY)''',
'''gemini_client = None
if GEMINI_API_KEY and GEMINI_API_KEY != "your_api_key_here":
    gemini_client = genai.Client(api_key=GEMINI_API_KEY)'''
)

# Replace chat_with_ai logic
old_chat = """    model = genai.GenerativeModel('gemini-2.5-flash', system_instruction=system_prompt)

    # Convert history into Gemini format
    contents = []
    for m in request.history:
        # Ignore our own initial hardcoded greeting if it's sent back as AI, just treat it as model context
        role = "user" if m.role == "user" else "model"
        
        # Don't add empty messages
        if not m.text: continue
            
        if len(contents) > 0 and contents[-1]["role"] == role:
            contents[-1]["parts"].append({"text": m.text})
        else:
            contents.append({"role": role, "parts": [{"text": m.text}]})
            
    # Add the current message
    if len(contents) > 0 and contents[-1]["role"] == "user":
        contents[-1]["parts"].append({"text": request.message})
    else:
        contents.append({"role": "user", "parts": [{"text": request.message}]})

    try:
        response = model.generate_content(
            contents,
            generation_config=genai.GenerationConfig(
                response_mime_type="application/json"
            )
        )
        
        result = json.loads(response.text)"""

new_chat = """    # Convert history into Gemini format
    contents = []
    for m in request.history:
        role = "user" if m.role == "user" else "model"
        if not m.text: continue
        if len(contents) > 0 and contents[-1]["role"] == role:
            contents[-1]["parts"].append({"text": m.text})
        else:
            contents.append({"role": role, "parts": [{"text": m.text}]})
            
    if len(contents) > 0 and contents[-1]["role"] == "user":
        contents[-1]["parts"].append({"text": request.message})
    else:
        contents.append({"role": "user", "parts": [{"text": request.message}]})

    try:
        response = gemini_client.models.generate_content(
            model='gemini-2.5-flash',
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                tools=[{"google_search": {}}],
                temperature=0.0
            )
        )
        
        text = response.text.strip()
        # Find JSON object or array within the text
        match = re.search(r'(\{.*\}|\[.*\])', text, re.DOTALL)
        if match:
            json_str = match.group(1)
        else:
            json_str = text
            
        # Clean up markdown
        json_str = json_str.strip()
        if json_str.startswith("```json"):
            json_str = json_str[7:]
        if json_str.startswith("```"):
            json_str = json_str[3:]
        if json_str.endswith("```"):
            json_str = json_str[:-3]
        json_str = json_str.strip()
            
        result = json.loads(json_str)"""

content = content.replace(old_chat, new_chat)

with open('main.py', 'w', encoding='utf-8') as f:
    f.write(content)

print("Patched main.py")
