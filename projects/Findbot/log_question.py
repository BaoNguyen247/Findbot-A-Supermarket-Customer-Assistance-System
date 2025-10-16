import csv
from datetime import datetime
import os

CSV_FILE = '/home/ngonlua/Bao_Workspace/Findbot/questions_today.csv'
CSV_HEADER = ['device_id', 'name', 'normalized_name', 'category', 'timestamp', 'count']

def log_question(device_id, name, normalized_name, category, count=1):
    timestamp = datetime.now().strftime('%m/%d/%Y')
    row = [device_id, name, normalized_name, category, timestamp, count]
    file_exists = os.path.isfile(CSV_FILE)
    with open(CSV_FILE, 'a', newline='', encoding='utf-8') as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(CSV_HEADER)
        writer.writerow(row)
    print(f"Logged question: {row}")

if __name__ == "__main__":
    # Example usage
    log_question("F1", "Bánh kẹo", "banhkeo", "banhkeo", 1)

