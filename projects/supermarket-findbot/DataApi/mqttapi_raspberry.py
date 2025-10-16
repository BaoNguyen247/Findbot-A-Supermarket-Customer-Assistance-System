from appwrite.client import Client
from appwrite.services.storage import Storage
from appwrite.input_file import InputFile
import shutil
import hashlib
from dotenv import load_dotenv
import os
load_dotenv()

project_id = os.getenv('APPWRITE_PROJECT_ID')
api_key = os.getenv('APPWRITE_API_KEY')
endpoint = os.getenv('APPWRITE_ENDPOINT')
bucket_id = os.getenv('APPWRITE_BUCKET_ID')
file_id = os.getenv('APPWRITE_FILE_ID')
flask_key = os.getenv('FLASK_API_KEY')


DB_PATH = '/home/bao/Project/supermarket-findbot/DataApi/store.db'  # Đường dẫn thực tế
DB_CACHE = '/home/bao/Project/supermarket-findbot/DataApi/temp/store.db'  # Đường dẫn cache


client = Client()
(client
  .set_endpoint(endpoint)
  .set_project(project_id)
  .set_key(api_key)
  .set_session('')
)
storage = Storage(client)

def hash_file(file_path):
    # Khởi tạo đối tượng SHA-256
    sha256 = hashlib.sha256()
    
    try:
        # Mở file ở chế độ nhị phân (binary)
        with open(file_path, 'rb') as f:
            # Đọc file theo từng khối (4KB) để tiết kiệm bộ nhớ
            for chunk in iter(lambda: f.read(4096), b''):
                sha256.update(chunk)
        # Trả về giá trị băm dưới dạng chuỗi hex
        return sha256.hexdigest()
    except FileNotFoundError:
        return "Lỗi: Không tìm thấy file!"
    except Exception as e:
        return f"Lỗi: {str(e)}"

def update_database(ma_findbot, data):
    load_dotenv()
    securitycode = data.get("securitycode", "")
    try:
        print(f"Đang tải file từ bucket: {bucket_id}, file: {file_id}")
        cachefile = storage.get_file_download(bucket_id=bucket_id, file_id=file_id)
        with open(DB_CACHE, 'wb') as f:
            f.write(cachefile)
        print(f"Cache file lưu thành công với tên {DB_CACHE}")
        sha256_hash = hash_file(DB_CACHE)
        print(f"SHA-256 của file đã tải: {sha256_hash}")
        if sha256_hash == securitycode:
            return {"status": "success", "message": f"Dữ liệu đã được cập nhật mới nhất cho Findbot {ma_findbot}"}
        else:
            return {"status": "error", "message": f"Mã bảo mật chưa đúng {ma_findbot}"}
    except Exception as e:
        return {"status": "error", "message": f"Error updating database: {str(e)}"}
    
def update_source_code(ma_findbot: str, new_x: int, new_y: int):
    try:
        print("Coming soon!")
    except Exception as e:
        return {"status": "error", "message": f"Error updating source code: {str(e)}"}