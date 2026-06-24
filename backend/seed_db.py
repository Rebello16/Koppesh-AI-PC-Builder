import os
import json
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv()

MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
BASE_DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "buildcores-open-db-main", "buildcores-open-db-main", "open-db")

client = AsyncIOMotorClient(MONGO_URL)
db = client.pc_builder
components_collection = db.get_collection("components")

async def seed_database():
    if not os.path.exists(BASE_DATA_DIR):
        print(f"Data directory not found at {BASE_DATA_DIR}")
        return

    print("Dropping existing components collection to start fresh...")
    await components_collection.drop()

    categories = ["CPU", "CPUCooler", "Accessory"]
    total_inserted = 0

    for category in categories:
        category_dir = os.path.join(BASE_DATA_DIR, category)
        if not os.path.exists(category_dir):
            print(f"Skipping {category}, directory not found.")
            continue
            
        print(f"Processing {category}...")
        
        batch = []
        for filename in os.listdir(category_dir):
            if filename.endswith(".json"):
                filepath = os.path.join(category_dir, filename)
                try:
                    with open(filepath, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        
                        # Flatten structure slightly for easier querying
                        name = data.get("metadata", {}).get("name", "Unknown")
                        price = 0.0 # OpenDB doesn't have prices
                        
                        # Prepare the component doc
                        component_doc = {
                            "opendb_id": data.get("opendb_id"),
                            "category": category,
                            "name": name,
                            "price": price,
                            "purchase_link": None,
                            "specs": data
                        }
                        
                        # Add some searchable keywords / helper fields
                        if "metadata" in data and "variant" in data["metadata"]:
                            component_doc["variant"] = data["metadata"]["variant"]
                            
                        # Grab Amazon SKU for the purchase link if available
                        if "general_product_information" in data:
                            sku = data["general_product_information"].get("amazon_sku")
                            if sku:
                                component_doc["purchase_link"] = f"https://www.amazon.com/dp/{sku}?tag=koppesh-20"
                                
                        batch.append(component_doc)
                        
                        if len(batch) >= 100:
                            await components_collection.insert_many(batch)
                            total_inserted += len(batch)
                            batch = []
                except Exception as e:
                    print(f"Error reading {filename}: {e}")
                    
        if batch:
            await components_collection.insert_many(batch)
            total_inserted += len(batch)

    print(f"Done! Inserted {total_inserted} components into the database.")

    # Create indexes for fast search
    await components_collection.create_index("category")
    await components_collection.create_index("name")
    await components_collection.create_index([("name", "text"), ("variant", "text")])
    print("Created indexes.")

if __name__ == "__main__":
    asyncio.run(seed_database())
