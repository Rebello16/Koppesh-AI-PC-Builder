import asyncio
from database import components_collection

async def run():
    doc = await components_collection.find_one()
    if doc:
        print("Keys:", list(doc.keys()))
        print("Sample:", doc.get("price"), doc.get("wattage"))
    else:
        print("No documents found.")

if __name__ == "__main__":
    asyncio.run(run())
