
import appwrite
from flask import Flask, json, jsonify, request, send_file, Response
import sqlite3
import os
import unicodedata
import re
from dotenv import load_dotenv
import paho.mqtt.client as mqtt
import time
from flask_cors import CORS
from appwrite.client import Client
from appwrite.services.storage import Storage
from appwrite.input_file import InputFile
import shutil
from mqtt_website import MqttModule
from appwrite.services.databases import Databases
import hashlib
from appwrite.query import Query
from datetime import datetime, timedelta
import csv
import io
from datetime import timezone  # Thêm import timezone
from zoneinfo import ZoneInfo
from appwrite.query import Query  # Giả sử bạn sử dụng Appwrite SDK
from supermarket_board import PRODUCT_CATEGORIES, supermarket_layout
from dataclasses import dataclass
from typing import List, Tuple, Dict, Optional
import pymongo
from flask import send_from_directory
from pymongo import MongoClient


# Load environment variables 
load_dotenv()

# Initialize MQTT client
mqtt_client = MqttModule()
mqtt_client.connect(
    on_connect_callback=lambda: print("MQTT connected for heartbeat"),
    on_failure_callback=lambda err: print(f"MQTT connection failed: {err}")
)

# Configure Appwrite
project_id = os.getenv('APPWRITE_PROJECT_ID')
api_key = os.getenv('APPWRITE_API_KEY')
endpoint = os.getenv('APPWRITE_ENDPOINT')
bucket_id = os.getenv('APPWRITE_BUCKET_ID')
file_id = os.getenv('APPWRITE_FILE_ID')
flask_key = os.getenv('FLASK_API_KEY')
mapcategory_id = os.getenv('APPWRITE_MAP_CATEGORY_ID')
maplayout_id = os.getenv('APPWRITE_MAP_LAYOUT_ID')
DATABASE_ID = os.getenv('APPWRITE_DATABASE_ID')
COLLECTION_ID = os.getenv('APPWRITE_COLLECTION_ID')

LOCAL_DB_PATH = '/home/bao/Project/supermarket-findbot/backend/store.db'
CACHE_UPDATE_FILE = '/home/bao/Project/supermarket-findbot/backend/cacheupdatefile/store.db'

# Initialize Appwrite client
client = Client()
(client
    .set_endpoint(endpoint)
    .set_project(project_id)
    .set_key(api_key)
    .set_session('')
)
storage = Storage(client)
databases = Databases(client)

# Initialize Flask app
app = Flask(__name__, static_folder="../static")
CORS(app, origins=["http://localhost:5000", "http://10.38.32.17:5000"], allow_headers=["X-API-Key"], methods=["GET", "OPTIONS"])

# Configure MQTT
MQTT_BROKER = os.getenv('MQTT_BROKER')
MQTT_PORT = int(os.getenv('MQTT_PORT', 8883))
MQTT_USERNAME = os.getenv('MQTT_USERNAME')
MQTT_PASSWORD = os.getenv('MQTT_PASSWORD')

def normalize_text(text):
    text = text.lower()
    text = unicodedata.normalize('NFD', text)
    text = ''.join(char for char in text if unicodedata.category(char) != 'Mn')
    text = re.sub(r'[^a-z0-9]', '', text)
    return text

def get_db_connection():
    db_path = os.path.join(os.path.dirname(__file__), LOCAL_DB_PATH)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn

def hash_file(file_path):
    sha256 = hashlib.sha256()
    try:
        with open(file_path, 'rb') as f:
            for chunk in iter(lambda: f.read(4096), b''):
                sha256.update(chunk)
        return sha256.hexdigest()
    except FileNotFoundError:
        return "Lỗi: Không tìm thấy file!"
    except Exception as e:
        return f"Lỗi: {str(e)}"

def validate_product_data(data):
    required_fields = ['tensp', 'category', 'vitri']
    return all(field in data and data[field] for field in required_fields)

def validate_findbot_data(data):
    required_fields = ['ma_findbot', 'vitri', 'trangthaihd', 'giongnoi']
    return all(field in data for field in required_fields) and \
           isinstance(data['vitri'], int) and \
           data['trangthaihd'] in [0, 1] and \
           data['giongnoi'] in ['nam', 'nu']


def read_product_categories_from_mongodb(
    connection_string: str = "mongodb://localhost:27017/",
    database_name: str = "supermarket_db",
    collection_name: str = "product_categories",
    api_key: Optional[str] = None,
    output_json_path: Optional[str] = '/home/bao/Project/supermarket-findbot/datamap/data.json'
) -> Dict[str, 'ProductCategory']:
    """
    Đọc dữ liệu product categories từ MongoDB, trả về dictionary của ProductCategory objects,
    và lưu vào file JSON nếu output_json_path được cung cấp.

    Args:
        connection_string: Chuỗi kết nối MongoDB
        database_name: Tên database
        collection_name: Tên collection
        api_key: API key để xác thực (nếu cung cấp, sẽ kiểm tra)
        output_json_path: Đường dẫn file JSON để lưu dữ liệu (nếu có)

    Returns:
        Dict[str, ProductCategory]: Dictionary với key là category_id và value là ProductCategory object

    Raises:
        ValueError: Nếu API key không hợp lệ
    """
    @dataclass
    class ProductCategory:
        category_id: str
        positions: List[Tuple[int, int]]
        color: Tuple[int, int, int]
        description: str
        block: str

        def __post_init__(self):
            if not (self.category_id.isdigit() and len(self.category_id) == 3):
                raise ValueError("category_id must be a three-digit string (e.g., '001')")
            if not self.positions:
                raise ValueError("positions list cannot be empty")
            for row, col in self.positions:
                if not (isinstance(row, int) and isinstance(col, int)):
                    raise ValueError(f"Position ({row}, {col}) must contain integers")
                if not (0 <= row < 34 and 0 <= col < 44):
                    raise ValueError(f"Position ({row}, {col}) out of grid bounds")
            if not (isinstance(self.color, tuple) and len(self.color) == 3):
                raise ValueError("color must be a tuple of three integers")
            for value in self.color:
                if not (isinstance(value, int) and 0 <= value <= 255):
                    raise ValueError(f"Color value {value} must be an integer between 0 and 255")
            if not self.description.strip():
                raise ValueError("description cannot be empty")
            if not self.block.strip():
                raise ValueError("block cannot be empty")

        def to_dict(self):
            return {
                '_id': self.category_id,
                'positions': [list(pos) for pos in self.positions],
                'color': list(self.color),
                'description': self.description,
                'block': self.block
            }

    def from_mongo_document(doc: Dict) -> ProductCategory:
        try:
            return ProductCategory(
                category_id=doc['_id'],
                positions=[tuple(pos) for pos in doc['positions']],
                color=tuple(doc['color']),
                description=doc['description'],
                block=doc['block']
            )
        except KeyError as e:
            raise ValueError(f"Missing required field in document: {e}")
        except ValueError as e:
            raise ValueError(f"Invalid data in document {doc.get('_id', 'unknown')}: {e}")


    try:
        # Kết nối MongoDB
        client = MongoClient(connection_string)
        db = client[database_name]
        collection = db[collection_name]
        documents = collection.find()
        product_categories = {}
        for doc in documents:
            category = from_mongo_document(doc)
            product_categories[category.category_id] = category

        # Lưu vào file JSON nếu output_json_path được cung cấp
        if output_json_path:
            categories_json = {category_id: category.to_dict() for category_id, category in product_categories.items()}
            with open(output_json_path, 'w', encoding='utf-8') as f:
                json.dump(categories_json, f, indent=2)
            print(f"Đã lưu dữ liệu vào {output_json_path}")

        print(f"Đã đọc {len(product_categories)} categories từ MongoDB")
        return product_categories
    except pymongo.errors.ConnectionError as e:
        print(f"Lỗi kết nối MongoDB: {e}")
        return {}
    except ValueError as e:
        print(f"Lỗi xác thực dữ liệu: {e}")
        return {}
    except Exception as e:
        print(f"Lỗi không xác định: {e}")
        return {}
    finally:
        client.close()


@app.route('/get_findbots', methods=['GET'])
def get_findbots():
    try:
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('SELECT * FROM findbot')
        bots = [dict(row) for row in c.fetchall()]
        conn.close()
        return jsonify(bots), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/get_sanpham', methods=['GET'])
def get_sanpham():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sanpham")
        products = [dict(row) for row in cursor.fetchall()]
        cursor.execute("SELECT * FROM findbot")
        findbots = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return jsonify({"products": products, "findbots": findbots}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/load_data', methods=['GET', 'OPTIONS'])
def load_data():
    load_dotenv()
    print(f"Received method: {request.method}, Headers: {dict(request.headers)}")
    if request.method == 'OPTIONS':
        return '', 200
    if request.headers.get('X-API-Key') != flask_key:
        print("Unauthorized access attempt")
        return jsonify({"error": "Unauthorized"}), 401

    try:
        print(f"Đang tải file từ bucket: {bucket_id}, file: {file_id}")
        result1 = storage.get_file_download(bucket_id=bucket_id, file_id=file_id)
        with open(LOCAL_DB_PATH, 'wb') as f:
            f.write(result1)
        print(f"File đã được lưu thành công với tên {LOCAL_DB_PATH}")
    except Exception as e:
        print(f"Lỗi khi tải file: {str(e)}")
        return jsonify({"error": f"Failed to download {LOCAL_DB_PATH}: {str(e)}"}), 500

    if not os.path.exists(LOCAL_DB_PATH):
        return jsonify({"error": "Database file not found"}), 500

    try:
        conn = sqlite3.connect(LOCAL_DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sanpham")
        products = [dict(zip([col[0] for col in cursor.description], row)) for row in cursor.fetchall()]
        cursor.execute("SELECT * FROM findbot")
        findbots = [dict(zip([col[0] for col in cursor.description], row)) for row in cursor.fetchall()]
        conn.close()
        mqtt_client = MqttModule()
        mqtt_client.connect(
            on_connect_callback=lambda: print("MQTT connected for heartbeat"),
            on_failure_callback=lambda err: print(f"MQTT connection failed: {err}")
        )
        print(f"Returning data: {len(products)} products, {len(findbots)} findbots")
        return jsonify({"products": products, "findbots": findbots})
    except Exception as e:
        print(f"Database error: {str(e)}")
        return jsonify({"error": str(e)}), 500


def generate_product_trends_csv(api_key, databases, database_id, collection_id):
    try:
        # Check for API key
        if api_key is None:
            return "", False, "Missing API key"

        # Time range for September 2025
        month_start = datetime(2025, 9, 1, 0, 0, 0, tzinfo=ZoneInfo("UTC")).isoformat() + "+07:00"
        month_end = datetime(2025, 10, 1, 0, 0, 0, tzinfo=ZoneInfo("UTC")).isoformat() + "+07:00"

        # Dictionary to store trends with counts and categories
        trends = {}
        # Cursor for pagination
        cursor = None

        while True:
            queries = [Query.between('timestamp', month_start, month_end)]
            if cursor:
                queries.append(Query.cursor_after(cursor))

            result = databases.list_documents(
                database_id=database_id,
                collection_id=collection_id,
                queries=queries
            )

            # Group, count occurrences, and store category for each name
            for document in result['documents']:
                name = document['name']
                category = document.get('category', 'Unknown')
                if name not in trends:
                    trends[name] = {'count': 0, 'category': category}
                trends[name]['count'] += 1

            # Check for pagination
            if len(result['documents']) < 25:
                break
            cursor = result['documents'][-1]['$id']

        # List of all unique product names to ensure all are listed
        all_products_names = [
            "Bánh kẹo", "Áo", "Bếp", "Bột giặt", "Cá", "Cá thu", "Cá hồi", "Cà phê", "Cà rốt",
            "Chả", "Chảo", "Công cụ", "Đậu", "Dép", "Đồ chơi", "Đồ đóng hộp", "Đồ gia dụng",
            "Đồ hộp", "Đồ uống", "Gạo", "Gạo lứt", "Gạo nếp", "Gia vị", "Giày", "Khoai tây",
            "Mì", "Mì gói", "Mỹ phẩm", "Nồi", "Phụ kiện", "Quần", "Rau", "Rau củ", "Sách",
            "Sữa", "Sữa tươi", "Sữa bột", "Thịt", "Thịt bò", "Thịt gà", "Trái cây", "Trái táo",
            "Trang sức", "Trứng", "Xà bông", "Xúc xích", "Thịt heo"
        ]

        # Merge fetched trends with the complete product list
        final_trends = {}
        for product_name in all_products_names:
            if product_name in trends:
                final_trends[product_name] = trends[product_name]
            else:
                # Get the category for products with zero questions by querying the database by 'name'
                category_queries = [
                    Query.equal('name', product_name),
                    Query.limit(1)
                ]
                category_result = databases.list_documents(
                    database_id=database_id,
                    collection_id=collection_id,
                    queries=category_queries
                )
                if category_result['documents']:
                    category = category_result['documents'][0].get('category', 'Unknown')
                else:
                    category = 'Unknown'
                final_trends[product_name] = {'count': 0, 'category': category}

        # Sort the trends by number of questions
        sorted_trends = sorted(final_trends.items(), key=lambda x: x[1]['count'], reverse=True)

        # Write data to an in-memory CSV file
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["name", "category", "number_question"])
        for name, data in sorted_trends:
            writer.writerow([name, data['category'], data['count']])
        csv_content = output.getvalue()
        output.close()

        return csv_content, True, ""
    except Exception as e:
        return "", False, str(e)



@app.route('/read_product_categories_from_mongodb', methods=['GET'])
def read_product_categories_endpoint():
    """
    Flask endpoint để đọc product categories từ MongoDB và trả về JSON.
    Yêu cầu X-API-Key trong header.
    """
    try:
        # Lấy API key từ header
        api_key = request.headers.get('X-API-Key')

        # Đọc dữ liệu từ MongoDB với kiểm tra API key
        categories_dict = read_product_categories_from_mongodb(
            connection_string=os.getenv('MONGODB_URI', 'mongodb://localhost:27017/'),
            database_name='supermarket',
            collection_name='product_categories',
            api_key=api_key
        )

        # Chuyển đổi sang danh sách JSON
        categories = [category.to_dict() for category in categories_dict.values()]

        return jsonify({"categories": categories}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 401 if str(e).startswith("Unauthorized") else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/add_findbot', methods=['POST'])
def add_findbot():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO findbot (ma_findbot, vitri, trangthaihd, giongnoi)
            VALUES (?, ?, ?, ?)
        ''', (data['ma_findbot'], data['vitri'], data['trangthaihd'], data['giongnoi']))
        conn.commit()
        conn.close()
        return jsonify({"status": "FindBot added"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/update_product/<stt>', methods=['PUT'])
def update_product(stt):
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        data = request.get_json()
        stt = data.get('stt')
        tensp = data.get('tensp')
        category = data.get('category')
        vitri = data.get('vitri')
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE sanpham SET tensp=?, category=?, vitri=? WHERE stt=?",
            (tensp, category, vitri, stt)
        )
        conn.commit()
        conn.close()
        return jsonify({"success": True, "message": "Product updated!"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/update_findbot/<ma_findbot>', methods=['PUT'])
def update_findbot(ma_findbot):
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        data = request.get_json()
        vitri = data.get('vitri')
        trangthaihd = data.get('trangthaihd')
        giongnoi = data.get('giongnoi')
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE findbot SET vitri=?, trangthaihd=?, giongnoi=? WHERE ma_findbot=?",
            (vitri, trangthaihd, giongnoi, ma_findbot)
        )
        conn.commit()
        conn.close()
        return jsonify({"success": True, "message": "FindBot updated!"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/save_database', methods=['POST'])
def save_database():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        shutil.copy(LOCAL_DB_PATH, '/home/bao/Project/supermarket-findbot/store.db')
        result = storage.delete_file(bucket_id=bucket_id, file_id=file_id)
        time.sleep(5)
        result = storage.create_file(
            bucket_id=bucket_id,
            file_id=file_id,
            file=InputFile.from_path('store.db')
        )
        return jsonify({"success": True, "message": "Database updated!"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/datamap/<path:filename>')
def serve_map_data(filename):
    return send_from_directory('/home/bao/Project/supermarket-findbot/datamap', filename)

@app.route('/api/supermarket-map')
def get_supermarket_map():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401

        # Read layout.json
        with open('/home/bao/Project/supermarket-findbot/datamap/layout.json', 'r') as f:
            layout = json.load(f)
            
        # Read map_data.json
        with open('/home/bao/Project/supermarket-findbot/datamap/map_data.json', 'r') as f:
            categories = json.load(f)

        print(f"Loaded layout: {len(layout)} rows x {len(layout[0])} columns")
        print(f"Loaded categories: {len(categories)} items")

        return jsonify({
            "categories": categories,
            "layout": layout
        })
    except FileNotFoundError as e:
        return jsonify({"error": "Map data files not found"}), 404
    except json.JSONDecodeError as e:
        return jsonify({"error": f"Invalid JSON in map files: {str(e)}"}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/update_database', methods=['POST'])
def update_database():
    try:
        print(f"Đang tải cache file: {bucket_id}, file: {file_id}")
        result1 = storage.get_file_download(bucket_id=bucket_id, file_id=file_id)
        with open(CACHE_UPDATE_FILE, 'wb') as f:
            f.write(result1)
        print(f"File đã được lưu thành công với tên {CACHE_UPDATE_FILE}")
        securitycode = hash_file(CACHE_UPDATE_FILE)
        print(f"Mã Bảo Mật của file đã lưu: {securitycode}")
    except Exception as e:
        print(f"Lỗi khi tải file tính Mã Bảo Mật: {str(e)}")
        return jsonify({"error": f"Failed to download {CACHE_UPDATE_FILE}: {str(e)}"}), 500

    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT ma_findbot FROM findbot WHERE trangthaihd = 1")
        active_bots = [row['ma_findbot'] for row in cursor.fetchall()]
        conn.close()
        if not active_bots:
            return jsonify({"error": "Không có Findbot hiện đang kết nối để cập nhật"}), 404
        result = mqtt_client.update_databases(active_bots, securitycode)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/update_map_device', methods=['POST'])
def update_map_device():
    try:
        print(f"Đang tải layout file: {bucket_id}, file: {maplayout_id}")
        layout_result = storage.get_file_download(bucket_id=bucket_id, file_id=maplayout_id)
        print(f"Layout result type: {type(layout_result)}")
        
        layout_path = '/home/bao/Project/supermarket-findbot/backend/cacheupdatefile/layout.json'
        
        # Handle different response types
        if isinstance(layout_result, (list, dict)):
            # If it's already parsed data, convert to JSON string
            import json
            layout_json = json.dumps(layout_result, ensure_ascii=False, indent=2)
            with open(layout_path, 'w', encoding='utf-8') as f:
                f.write(layout_json)
        else:
            # If it's bytes, write directly
            with open(layout_path, 'wb') as f:
                f.write(layout_result)
        print(f"Layout file đã được lưu thành công với tên {layout_path}")
        
        print(f"Đang tải categories file: {bucket_id}, file: {mapcategory_id}")
        categories_result = storage.get_file_download(bucket_id=bucket_id, file_id=mapcategory_id)
        print(f"Categories result type: {type(categories_result)}")
        
        categories_path = '/home/bao/Project/supermarket-findbot/backend/cacheupdatefile/map_data.json'
        
        # Handle different response types
        if isinstance(categories_result, (list, dict)):
            # If it's already parsed data, convert to JSON string
            categories_json = json.dumps(categories_result, ensure_ascii=False, indent=2)
            with open(categories_path, 'w', encoding='utf-8') as f:
                f.write(categories_json)
        else:
            # If it's bytes, write directly
            with open(categories_path, 'wb') as f:
                f.write(categories_result)
        print(f"Categories file đã được lưu thành công với tên {categories_path}")
        
        # Tạo mã bảo mật riêng cho từng file
        layout_securitycode = hash_file(layout_path)
        categories_securitycode = hash_file(categories_path)
        print(f"Mã Bảo Mật Layout: {layout_securitycode}")
        print(f"Mã Bảo Mật Categories: {categories_securitycode}")
        
    except Exception as e:
        print(f"Lỗi khi tải map files: {str(e)}")
        return jsonify({"error": f"Failed to download map files: {str(e)}"}), 500

    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT ma_findbot FROM findbot WHERE trangthaihd = 1")
        active_bots = [row['ma_findbot'] for row in cursor.fetchall()]
        conn.close()
        if not active_bots:
            return jsonify({"error": "Không có Findbot hiện đang kết nối để cập nhật map"}), 404
        result = mqtt_client.update_map_device(active_bots, layout_securitycode, categories_securitycode)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/update_version', methods=['POST'])
def update_version():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        return jsonify({"success": True, "message": "Comming Soon!"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/generate_product_trends_csv', methods=['GET'])
def generate_product_trends_csv_endpoint():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        csv_content, success, error = generate_product_trends_csv(
            api_key ,
            databases,
            DATABASE_ID,
            COLLECTION_ID
        )

        if success:
            print("Nội dung CSV:")
            print(csv_content)
            # Ghi ra file nếu muốn
            with open("product_trends_this_month.csv", "w", encoding="utf-8") as f:
                f.write(csv_content)
            return csv_content, 200, {'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=product_trends_this_month.csv'}
        else:
            print(f"Lỗi: {error}")
            return jsonify({"error": error}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    
@app.route('/save-map', methods=['POST'])
def save_map():
    try:
        map_data = request.json
        
        # Save the map data to map_data.json
        with open('/home/bao/Project/supermarket-findbot/datamap/map_data.json', 'w', encoding='utf-8') as f:
            json.dump(map_data, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'message': 'Map configuration saved successfully'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/save-layout', methods=['POST'])
def save_layout():
    try:
        layout_data = request.json
        
        # Save the layout data to layout.json
        with open('/home/bao/Project/supermarket-findbot/datamap/layout.json', 'w', encoding='utf-8') as f:
            json.dump(layout_data, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'message': 'Layout configuration saved successfully'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/save_map_platform', methods=['POST'])
def save_map_platform():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
        
        # Delete existing layout file and upload new one
        result = storage.delete_file(bucket_id=bucket_id, file_id=maplayout_id)
        time.sleep(2)
        result = storage.create_file(
            bucket_id=bucket_id,
            file_id=maplayout_id,
            file=InputFile.from_path('/home/bao/Project/supermarket-findbot/datamap/layout.json')
        )
        
        # Delete existing categories file and upload new one
        result = storage.delete_file(bucket_id=bucket_id, file_id=mapcategory_id)
        time.sleep(2)
        result = storage.create_file(
            bucket_id=bucket_id,
            file_id=mapcategory_id,
            file=InputFile.from_path('/home/bao/Project/supermarket-findbot/datamap/map_data.json')
        )
        
        return jsonify({"success": True, "message": "Map data uploaded to platform successfully!"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/clear-map', methods=['POST'])
def clear_map():
    try:
        if request.headers.get('X-API-Key') != flask_key:
            return jsonify({"error": "Unauthorized"}), 401
            
        # Clear the map data by writing an empty object
        with open('/home/bao/Project/supermarket-findbot/datamap/map_data.json', 'w', encoding='utf-8') as f:
            json.dump({}, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'message': 'Map configuration cleared successfully'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.route('/')
def index():
    return app.send_static_file('index.html')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)