import serial
import threading
import time
import queue
import re


# Define the filter as a list to maintain order for index-based mapping
filter_list = [
    "tim", "ao", "banhkeo", "bep", "botgiat",
    "ca", "cathu", "cahoi", "caphe", "carot",
    "cha", "chao", "congcu", "dau", "dep",
    "dochoi", "dodonghop", "dogiadung", "dohop", "douong",
    "dung", "sai", "chinhxac", "khong", "gao",
    "gaolut", "gaonep", "giavi", "giay", "khoaitay",
    "mi", "migoi", "mypham", "noi", "phukien",
    "quan", "rau", "raucu", "sach", "sua",
    "suabot", "suatuoi", "thit", "thitbo", "thitga",
    "thitheo", "traicay", "traitao", "trangsuc", "trung",
    "xabong", "xinchao", "xucxich", "nhacnho"
]

def is_valid_message(index):
    # Validate that the index (uint8) corresponds to a valid entry in filter_list
    return 1 <= index <= 255 and index <= len(filter_list)

class Uart:
    def __init__(self, port, baudrate, message_queue):
        self.message_queue = message_queue
        self.lock = threading.Lock()
        self._running = False
        self.thread = None
        try:
            self.ser = serial.Serial(port, baudrate, timeout=1)
            print(f"UART initialized on {port}@{baudrate}")
        except serial.SerialException as e:
            print(f"Error opening UART port {port}: {e}")
            self.ser = None
            raise

    def send_message(self, index):  # Change param to 'index' for clarity
        if not self.ser or not self.ser.is_open:
            print("UART port is not open or not initialized.")
            return False
        try:
            with self.lock:
                self.ser.write(bytes([index]))  # Send as single uint8 byte
                self.ser.flush()  # Ensure sent
                print(f"UART sent: index={index}")
                return True
        except serial.SerialException as e:
            print(f"Error sending message via UART: {e}")
            return False
        except Exception as e:
            print(f"Unexpected error while sending: {e}")
            return False

    def receive_message(self):
        # Receive uint8 values and map to strings using the same logic as send_message
        if not self.ser or not self.ser.is_open:
            print("UART port is not open or not initialized.")
            return
        while self._running:
            try:
                with self.lock:
                    if self.ser.in_waiting > 0:
                        # Read a single byte (uint8)
                        raw_data = self.ser.read(1)
                        if raw_data:
                            index = int.from_bytes(raw_data, byteorder='big')
                            print(f"index={index}")
                            if index <= len(filter_list) and index >= 1:
                                string_message = filter_list[index]
                            elif index == 100:
                                string_message = "end"
                                self.message_queue.put(string_message)
                            elif index == 101:
                                string_message = "nhacnho"
                                self.message_queue.put(string_message)
                            else:
                                string_message = "unknown"
                            # Only queue valid messages
                            if is_valid_message(index):
                                print(f"UART receive: index={index}, mapped string='{string_message}'")
                                if string_message != "unknown":
                                    self.message_queue.put(string_message)
                                else:
                                    print(f"UART noise filtered: invalid index={index}")
            except serial.SerialException as e:
                print(f"Error receiving message via UART: {e}")
            except Exception as e:
                print(f"Unexpected error while receiving: {e}")
            time.sleep(0.01)  # Prevent high CPU usage


    def start(self):
        if not self._running and self.ser and self.ser.is_open:
            self._running = True
            self.thread = threading.Thread(target=self.receive_message)
            self.thread.daemon = True
            self.thread.start()
            print("UART receive start")

    def stop(self):
        self._running = False
        if self.thread and self.thread.is_alive():
            self.thread.join()
        if self.ser and self.ser.is_open:
            self.ser.close()
            print("UART closed")
