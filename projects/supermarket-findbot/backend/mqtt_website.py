import paho.mqtt.client as mqtt
import json
import time
import ssl
import threading
import sqlite3
from typing import Optional, Dict, Any, List
import os

cache_state = {
  "F1": 0,
  "F2": 0,
  "F3": 0,
  "F4": 0,
  "F5": 0,
  "F6": 0,
  "F7": 0,
  "F8": 0,
  "F9": 0,
  "F10": 0
}
class MqttModule:
    def __init__(self, db_path: str = '/home/bao/Project/supermarket-findbot/backend/store.db'):
        self.client = None
        self.is_connected = False
        self.on_message_callback = None
        self.responses = {}  # Store responses from response topics
        self.subscribed_topics = set()  # Track subscribed topics manually
        self.last_heartbeat = {}  # Store last heartbeat time for each heartbeat topic {topic: timestamp}
        self.device_codes = [f"F{i}" for i in range(1, 11)]  # F1 to F10
        self.response_topics = {}  # Dictionary to store response topics dynamically
        self.db_path = db_path  # Database path
        self._stop_event = threading.Event()
        self._lock = threading.Lock()
        self._heartbeat_thread = None

    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            self.is_connected = True
            print("Connected to HiveMQ Cloud")
            # Subscribe to heartbeat topics
            heartbeat_topic = "Findbot/+/heartbeat"
            self.subscribe(heartbeat_topic)
            # Initialize last_heartbeat for all devices
            self._init_heartbeat()
        else:
            self.is_connected = False
            print(f"Connection failed with code {rc}")

    def on_disconnect(self, client, userdata, rc):
        self.is_connected = False
        print(f"Disconnected from HiveMQ Cloud with code {rc}")
        self.stop_heartbeat_checker()  # Dừng thread khi ngắt kết nối
        # Thử reconnect sau 5 giây
        time.sleep(5)
        threading.Thread(target=self.connect, daemon=True).start()

    def on_message(self, client, userdata, msg):
        try:
            payload = msg.payload.decode('utf-8')
            topic = msg.topic
            print(f"Message arrived on {topic}: {payload}")
            self.responses[topic] = payload
            # Update last heartbeat and trangthaihd if it's a heartbeat topic
            if topic.endswith('/heartbeat'):
                code = topic.split('/')[1]
                self.last_heartbeat[topic] = time.time()
                self._update_db(code, 1)  # Set trangthaihd = 1
                print(f"Updated heartbeat for {topic} at {self.last_heartbeat[topic]} from on_message")
            if self.on_message_callback:
                self.on_message_callback({
                    "topic": topic,
                    "payload": payload,
                    "qos": msg.qos,
                    "retained": msg.retain
                })
        except Exception as e:
            print(f"Error processing message: {str(e)}")

    def connect(self, on_connect_callback=None, on_failure_callback=None):
        with self._lock:  # Đồng bộ hóa để tránh nhiều lời gọi đồng thời
            if self.is_connected:
                if on_connect_callback:
                    on_connect_callback()
                return

        client_id = f"client_{str(time.time())[-8:].replace('.', '')}"
        self.client = mqtt.Client(client_id=client_id, transport="websockets")
        self.client.username_pw_set(username="website", password="A0909771613z@")
        self.client.tls_set(tls_version=ssl.PROTOCOL_TLS)
        self.client.reconnect_delay_set(min_delay=1, max_delay=60)  # Auto-reconnect
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message

        broker = "6a671eab92694c4186fa0b804c92fd02.s1.eu.hivemq.cloud"
        port = 8884
        for attempt in range(3):
            try:
                self.client.connect(broker, port, keepalive=60)
                threading.Thread(target=self.client.loop_forever, daemon=True).start()
                self.stop_heartbeat_checker()  # Dừng thread cũ trước khi khởi động mới
                self._stop_event.clear()  # Reset stop event
                self._heartbeat_thread = threading.Thread(target=self._heartbeat_checker, daemon=True)
                self._heartbeat_thread.start()
                if on_connect_callback:
                    on_connect_callback()
                return
            except Exception as e:
                print(f"MQTT connect attempt {attempt + 1} failed: {e}")
                time.sleep(2)
        self.is_connected = False
        print("Failed to connect to MQTT after 3 attempts")
        if on_failure_callback:
            on_failure_callback("Failed to connect to MQTT after 3 attempts")

    def disconnect(self):
        with self._lock:
            self.stop_heartbeat_checker()  # Dừng thread khi ngắt kết nối
            if self.client and self.is_connected:
                self.client.disconnect()
                self.is_connected = False
                print("Disconnected from HiveMQ Cloud")

    def subscribe(self, topic, on_success=None, on_failure=None):
        if not self.is_connected:
            print("Cannot subscribe: Not connected to broker")
            if on_failure:
                on_failure("Not connected")
            return
        self.client.subscribe(topic, qos=1)
        self.subscribed_topics.add(topic)
        print(f"Subscribed to {topic}")
        if on_success:
            on_success()
    def stop_heartbeat_checker(self):
        with self._lock:  # Đồng bộ hóa để tránh race condition
            if self._heartbeat_thread and self._heartbeat_thread.is_alive():
                print("Stopping heartbeat checker thread")
                self._stop_event.set()  # Ra tín hiệu dừng thread
                self._heartbeat_thread.join(timeout=5)  # Chờ tối đa 5 giây
                if self._heartbeat_thread.is_alive():
                    print("Heartbeat checker thread did not stop gracefully")
                else:
                    print("Heartbeat checker thread stopped successfully")
                self._heartbeat_thread = None  # Đặt lại thread
            else:
                print("No active heartbeat checker thread to stop")

    def unsubscribe(self, topic, on_success=None, on_failure=None):
        if not self.is_connected:
            print("Cannot unsubscribe: Not connected to broker")
            if on_failure:
                on_failure("Not connected")
            return
        self.client.unsubscribe(topic)
        self.subscribed_topics.discard(topic)
        print(f"Unsubscribed from {topic}")
        if on_success:
            on_success()

    def publish(self, topic, message, qos=0, retain=False):
        if not self.is_connected:
            print("Cannot publish: Not connected to broker")
            return
        self.client.publish(topic, message, qos=qos, retain=retain)
        print(f"Published to {topic}: {message}")

    def set_message_callback(self, callback):
        self.on_message_callback = callback

    def send_and_wait_response(self, topic: str, payload: Dict[str, Any], timeout: float = 1000) -> Dict[str, Any]:
        response_topic = f"{topic}/response"
        self.response_topics[topic] = response_topic

        if response_topic not in self.subscribed_topics:
            self.subscribe(response_topic)

        if response_topic in self.responses:
            del self.responses[response_topic]

        message = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
        self.publish(topic, message, qos=1)

        start_time = time.time()
        while time.time() - start_time < timeout:
            if response_topic in self.responses:
                try:
                    response_data = json.loads(self.responses[response_topic])
                    return {"status": "success", "data": response_data}
                except json.JSONDecodeError as e:
                    return {"status": "error", "message": f"Invalid JSON response: {str(e)}"}
            time.sleep(0.1)
        return {"status": "error", "message": f"Timeout waiting for response from {response_topic}"}

    def update_databases(self, code_list: List[str],  securitycode: str, timeout: float = 1000) -> Dict[str, Any]:
        success_count = 0
        error_count = 0
        details = []

        for code in code_list:
            topic = f"Findbot/{code}/update_databases"
            payload = {"securitycode": securitycode}
            result = self.send_and_wait_response(topic, payload, timeout=timeout)

            # Log the full response for debugging
            print(f"Response from {code}: {result}")

            # Check status and update counts/details
            if result.get("status") == "success":
                success_count += 1
                details.append({
                    "code": code,
                    "status": "success",
                    "message": result.get("message", ""),
                })
            else:
                error_count += 1
                details.append({
                    "code": code,
                    "status": "error",
                    "message": result.get("message", ""),
                })

        return {
            "status": "completed",
            "success_count": success_count,
            "error_count": error_count,
            "details": details
        }

    def update_map_device(self, code_list: List[str], layout_securitycode: str, categories_securitycode: str, timeout: float = 1000) -> Dict[str, Any]:
        success_count = 0
        error_count = 0
        details = []

        for code in code_list:
            topic = f"Findbot/{code}/update_map"
            payload = {
                "layout_securitycode": layout_securitycode,
                "categories_securitycode": categories_securitycode
            }
            result = self.send_and_wait_response(topic, payload, timeout=timeout)

            # Log the full response for debugging
            print(f"Map update response from {code}: {result}")

            # Check status and update counts/details
            if result.get("status") == "success":
                success_count += 1
                details.append({
                    "code": code,
                    "status": "success",
                    "message": result.get("message", ""),
                })
            else:
                error_count += 1
                details.append({
                    "code": code,
                    "status": "error",
                    "message": result.get("message", ""),
                })

        return {
            "status": "completed",
            "success_count": success_count,
            "error_count": error_count,
            "details": details
        }
    def _init_heartbeat(self):
        for code in self.device_codes:
            topic = f"Findbot/{code}/heartbeat"
            self.last_heartbeat[topic] = time.time()
            self._update_db(code, 0)
            print(f"Initialized heartbeat for {topic}")

    def _heartbeat_checker(self):
        print("Heartbeat checker started")
        try:
            while not self._stop_event.is_set():  # Chỉ thêm kiểm tra stop_event
                print("Running heartbeat checker...")
                current_time = time.time()
                for topic, last_time in list(self.last_heartbeat.items()):
                    code = topic.split('/')[1]
                    if current_time - last_time > 110:  # Timeout sau 120 giây
                        if cache_state[code] == 0:
                            self._update_db(code, 0)
                            cache_state[code] = 0
                        elif cache_state[code] == 1:
                            self._update_db(code, 1)
                            cache_state[code] = 0
                        else:
                            self._update_db(code, 0)
                            cache_state[code] = 0
                time.sleep(60)  # Kiểm tra mỗi 60 giây
        except Exception as e:
            print(f"Heartbeat checker error: {str(e)}")
        finally:
            print("Heartbeat checker stopped")



    def _update_db(self, code: str, trangthaihd: int):
        for attempt in range(3):
            try:
                conn = sqlite3.connect(self.db_path)
                cursor = conn.cursor()
                cursor.execute("UPDATE findbot SET trangthaihd = ? WHERE ma_findbot = ?", (trangthaihd, code))
                conn.commit()
                conn.close()
                print(f"Database updated for {code} with trangthaihd = {trangthaihd}")
                return
            except sqlite3.Error as e:
                print(f"Error updating DB for {code} (attempt {attempt + 1}): {str(e)}")
                time.sleep(1)
        print(f"Failed to update DB for {code} after 3 attempts")

# Create single instance
mqtt_client = MqttModule()

# Connect to HiveMQ Cloud on initialization
def handle_response(message):
    try:
        # Chỉ parse JSON nếu topic không phải heartbeat
        if not message["topic"].endswith('/heartbeat'):
            parsed_payload = json.loads(message["payload"])
            mqtt_client.responses[message["topic"]] = parsed_payload
            print(f"Response on {message['topic']}: {parsed_payload}")
        else:
            # Heartbeat payload là chuỗi thuần ("alive"), không parse JSON
            mqtt_client.responses[message["topic"]] = message["payload"]
            print(f"Heartbeat on {message['topic']}: {message['payload']}")
            code = message["topic"].split('/')[1]
            cache_state[code] = 1
    except json.JSONDecodeError as e:
        print(f"Error parsing response on {message['topic']}: {str(e)}")
        mqtt_client.responses[message["topic"]] = message["payload"]

mqtt_client.set_message_callback(handle_response)
mqtt_client.connect(
    on_connect_callback=lambda: print("Connection established"),
    on_failure_callback=lambda err: print(f"Connection failed: {err}")
)