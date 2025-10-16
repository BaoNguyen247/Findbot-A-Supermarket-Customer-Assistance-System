
import paho.mqtt.client as mqtt
import time
import ssl
import random

# Cấu hình MQTT
DEVICE_CODE = "F1"  # Thay bằng F1, F2, ... tùy thiết bị
BROKER = "6a671eab92694c4186fa0b804c92fd02.s1.eu.hivemq.cloud"
PORT = 8883
USERNAME = "raspberry"
PASSWORD = "A0909771613z@"
TOPIC = f"Findbot/{DEVICE_CODE}/heartbeat"

# Callback khi kết nối
def on_connect(client, userdata, flags, rc):
    if rc == 0:
        print(f"Connected to MQTT broker for {DEVICE_CODE}")
    else:
        print(f"Connection failed for {DEVICE_CODE} with code {rc}")

# Callback khi mất kết nối
def on_disconnect(client, userdata, rc):
    print(f"Disconnected for {DEVICE_CODE} with code {rc}. Attempting to reconnect...")

# Callback khi publish thành công
def on_publish(client, userdata, mid):
    print(f"Heartbeat published for {DEVICE_CODE}, message ID: {mid}")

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

def main():
    # Khởi tạo client
    client_id = f"device_{DEVICE_CODE}_{int(time.time())}"
    client = mqtt.Client(client_id=client_id, protocol=mqtt.MQTTv311)
    client.username_pw_set(USERNAME, PASSWORD)
    client.tls_set(tls_version=ssl.PROTOCOL_TLSv1_2)  # Chỉ định TLS 1.2
    client.reconnect_delay_set(min_delay=1, max_delay=60)  # Auto-reconnect

    # Gán callback
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_publish = on_publish

    # Kết nối ban đầu
    if not connect_with_retry(client, BROKER, PORT):
        print(f"Failed to connect to MQTT broker after {max_attempts} attempts")
        return

    # Vòng lặp chính
    while True:
        try:
            # Xử lý các gói tin mạng
            client.loop(timeout=1.0)  # Chạy loop để duy trì kết nối

            # Gửi heartbeat
            result = client.publish(TOPIC, "alive", qos=1)
            if result.rc == mqtt.MQTT_ERR_SUCCESS:
                print(f"Sent heartbeat for {DEVICE_CODE}")
            else:
                print(f"Failed to publish heartbeat for {DEVICE_CODE}, rc={result.rc}")

            time.sleep(40)  # Gửi mỗi 40 giây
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
