import csv
import os
from dotenv import load_dotenv
from appwrite.client import Client
from appwrite.services.databases import Databases
from datetime import datetime
import time

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

APPWRITE_ENDPOINT = os.getenv('APPWRITE_ENDPOINT')
APPWRITE_PROJECT_ID = os.getenv('APPWRITE_PROJECT_ID')
APPWRITE_API_KEY = os.getenv('APPWRITE_API_KEY')
DATABASE_ID = os.getenv('APPWRITE_DATABASE_ID')
COLLECTION_ID = os.getenv('APPWRITE_COLLECTION_ID')

client = Client()
client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)
databases = Databases(client)

CSV_FILE = '/home/ngonlua/Bao_Workspace/Findbot/questions_today.csv'

# Upload each row in CSV to Appwrite
def upload_questions():
    if not os.path.isfile(CSV_FILE):
        print(f"No file {CSV_FILE} found.")
        return
    with open(CSV_FILE, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            data = {
                "device_id": row["device_id"],
                "name": row["name"],
                "normalized_name": row["normalized_name"],
                "category": row["category"],
                "timestamp": row["timestamp"],
                "count": int(row["count"])
            }
            try:
                databases.create_document(
                    database_id=DATABASE_ID,
                    collection_id=COLLECTION_ID,
                    document_id='unique()',
                    data=data,
                    permissions=["read(\"any\")"]
                )
                print(f"Uploaded: {data}")
            except Exception as e:
                print(f"Error uploading {data}: {e}")
    # Optionally clear the file after upload
    os.remove(CSV_FILE)

if __name__ == "__main__":
    while True:
        now = datetime.now()
        if now.hour >= 11 and now.hour <= 24:
            print("upload on night")
            # Add your upload or scheduled task here
            upload_questions()
            time.sleep(60)
        time.sleep(70)  # Check every 100 seconds
