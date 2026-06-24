from motor.motor_asyncio import AsyncIOMotorClient
import os

MONGO_DETAILS = os.getenv("MONGO_URL", "mongodb://localhost:27017")

client = AsyncIOMotorClient(MONGO_DETAILS)
database = client.pc_builder

users_collection = database.get_collection("users")
components_collection = database.get_collection("components")
saved_builds_collection = database.get_collection("saved_builds")
price_alerts_collection = database.get_collection("price_alerts")
