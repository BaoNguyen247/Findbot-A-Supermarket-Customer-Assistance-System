import paho.mqtt.client as mqtt
import time
import ssl
import random
import json
import mqttapi_raspberry
from dotenv import load_dotenv
import os
import hashlib
load_dotenv()

# Cấu hình MQTT
DEVICE_CODE = "F1"  # Thay bằng F1, F2, ... tùy thiết bị
BROKER = os.getenv('MQTT_BROKER')
PORT = 8883
USERNAME = os.getenv('MQTT_USERNAME')
PASSWORD = os.getenv('MQTT_PASSWORD')
HEARTBEAT_TOPIC = f"Findbot/{DEVICE_CODE}/heartbeat"
UPDATE_TOPIC = f"Findbot/{DEVICE_CODE}/update_databases"
HEARTBEAT_INTERVAL = 30  # Gửi heartbeat mỗi 30 giây

DB_PATH = '/home/bao/Project/supermarket-findbot/DataApi/store.db'  # Đường dẫn thực tế

client = mqtt.Client(client_id=f"device_{DEVICE_CODE}_{int(time.time())}", protocol=mqtt.MQTTv311)  

# Callback khi kết nối
def on_connect(client, userdata, flags, rc):
    if rc == 0:
        print(f"Connected to MQTT broker for {DEVICE_CODE}")
        # Subscribe các topic cần thiết
        client.subscribe(UPDATE_TOPIC, qos=1)
        print(f"Subscribed to {UPDATE_TOPIC}")
    else:
        print(f"Connection failed for {DEVICE_CODE} with code {rc}")

# Callback khi mất kết nối
def on_disconnect(client, userdata, rc):
    print(f"Disconnected for {DEVICE_CODE} with code {rc}. Attempting to reconnect...")



def on_message(client, userdata, msg):
    try:
        topic = msg.topic
        payload = msg.payload.decode('utf-8')
        print(f"Received message on {topic}: {payload}")

        topic_parts = topic.split('/')

        # Handle update_databases
        if topic_parts[-1] == "update_databases":
            try:
                data = json.loads(payload) if payload else {}
                varified_data = hash_file(DB_PATH)
                result = mqttapi_raspberry.update_database(DEVICE_CODE, data)
                response_topic = f"Findbot/{DEVICE_CODE}/update_databases/response"
                client.publish(response_topic, json.dumps(result, ensure_ascii=False), qos=1)
                print(f"Sent response to {response_topic}: {result}")
            except json.JSONDecodeError as e:
                error_response = {"status": "error", "message": f"Invalid JSON payload: {str(e)}"}
                client.publish(f"Findbot/{DEVICE_CODE}/update_databases/response", json.dumps(error_response, ensure_ascii=False), qos=1)
                print(f"Error parsing payload on {topic}: {str(e)}")

        # Handle update_version
        elif topic_parts[-1] == "update_version":
            try:
                data = json.loads(payload) if payload else {}
                # Implement your version update logic here
                result = mqttapi_raspberry.update_version(DEVICE_CODE, data)
                response_topic = f"Findbot/{DEVICE_CODE}/update_version/response"
                client.publish(response_topic, json.dumps(result, ensure_ascii=False), qos=1)
                print(f"Sent response to {response_topic}: {result}")
            except json.JSONDecodeError as e:
                error_response = {"status": "error", "message": f"Invalid JSON payload: {str(e)}"}
                client.publish(f"Findbot/{DEVICE_CODE}/update_version/response", json.dumps(error_response, ensure_ascii=False), qos=1)
                print(f"Error parsing payload on {topic}: {str(e)}")

        # Handle heartbeat
        elif topic_parts[-1] == "heartbeat":
            print(f"Heartbeat received for {topic_parts[1]}: {payload}")
            # Add heartbeat processing logic here

        else:
            print(f"Unhandled topic: {topic}")

    except Exception as e:
        print(f"Error processing message on {topic}: {str(e)}")



# Callback khi publish thành công
def on_publish(client, userdata, mid):
    print(f"Message published for {DEVICE_CODE}, message ID: {mid}")

# Hàm kết nối với retry
def connect_with_retry(client, broker, port, max_attempts=3):
    attempt = 1
    while attempt <= max_attempts:
        try:
            client.connect(broker, port, keepalive=60)
            return True
        except Exception as e:
            print(f"Connection attempt {attempt}/{max_attempts} failed: {str(e)}")
            attempt += 1
            time.sleep(random.uniform(1, 5))  # Đợi ngẫu nhiên trước khi thử lại
    return False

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

def main():
    # Khởi tạo client
    client_id = f"device_{DEVICE_CODE}_{int(time.time())}"
    client = mqtt.Client(client_id=client_id, protocol=mqtt.MQTTv311)
    client.username_pw_set(USERNAME, PASSWORD)
    client.tls_set(tls_version=ssl.PROTOCOL_TLSv1_2)  # Chỉ định TLS 1.2
    client.reconnect_delay_set(min_delay=1, max_delay=60)  # Auto-reconnect
    client.will_set(f"Findbot/{DEVICE_CODE}/status", payload=json.dumps({"status": "Offline"}), qos=1, retain=True)

    # Gán callback
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message
    client.on_publish = on_publish

    # Kết nối ban đầu
    if not connect_with_retry(client, BROKER, PORT):
        print(f"Failed to connect to MQTT broker after 3 attempts")
        return

    # Vòng lặp chính
    while True:
        try:
            # Xử lý các gói tin mạng
            client.loop(timeout=1.0)  # Chạy loop để duy trì kết nối
            # Gửi heartbeat dưới dạng JSON
            payload = json.dumps({"status": "alive"})
            result = client.publish(HEARTBEAT_TOPIC, payload, qos=1)
            time.sleep(HEARTBEAT_INTERVAL)  # Gửi mỗi 30 giây
        except Exception as e:
            print(f"Error in main loop for {DEVICE_CODE}: {str(e)}")
            client.disconnect()
            if connect_with_retry(client, BROKER, PORT):
                print(f"Reconnected for {DEVICE_CODE}")
            else:
                print(f"Failed to reconnect for {DEVICE_CODE}")
                time.sleep(10)  # Đợi trước khi thử lại

if __name__ == "__main__":
    main()