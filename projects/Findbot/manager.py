import sys
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/animations')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/Manager')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/audio_manager')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/Uart_manager')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/GUI')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/FindbotMqtt')
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/TTS')
      
import socket
from uart_module import Uart  # Thay UartListener, UartSender bằng Uart
import time
import queue
import threading
import serial
import subprocess
from audio import play_wav_background
from querylocation import query_findbot_product, query_item_location
from querylocation import find_category
import json
import faulthandler  # Thêm để debug segfault
import os
from transformtts import let_transformtts
import wave
from datetime import datetime          
from log_question import log_question
from querylocation import get_log_question_info
from FB_name import FB_NAME
from typing import List



faulthandler.enable()

class SocketSender:
    def __init__(self, host='localhost', port=12345):
        self.host = host
        self.port = port

    def send_message(self, message):
        try:
            client_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            client_socket.connect((self.host, self.port))
            client_socket.send(message.encode())
            print(f"Socket sent to main.py: {message}")
            client_socket.close()
            return True
        except Exception as e:
            print(f"Error sending socket message: {e}")
            return False


def process_1(uart, socket_sender):
    uart.send_message(1)
    socket_sender.send_message("starthello")
    print('Xin chao, ban muon tim san pham nao ?')
    play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/xinchao.wav")
    socket_sender.send_message("listen")
    uart.send_message(2)

def process_2(itemname, uart, socket_sender):
    uart.send_message(1)
    uart.send_message(5)
    socket_sender.send_message("startconfirm")
    itemlink = f"/home/ngonlua/Bao_Workspace/Findbot/hoithoai/{itemname}.wav"
    print(f'Co phai ban muon tim san pham {itemname} khong ?')
    play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/xacnhan1.wav")
    play_wav_background(itemlink)
    uart.send_message(2)

def process_3(itemname, uart, socket_sender, p_name, listshelf):
        # Log question info
    info = query_item_location(p_name)
    print(info)
    if info not in listshelf:
        play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/ketthuc1.wav")
        return
    else:
        uart.send_message(1)
        sp = query_findbot_product(FB_NAME, p_name)
        print(f"{sp}\n")
        socket_sender.send_message(p_name)
        time.sleep(2)
        let_transformtts()
        play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/TTS/audioresponse.wav")
        socket_sender.send_message("smile")
        uart.send_message(2)

def process_4(uart, socket_sender):
    uart.send_message(1)
    socket_sender.send_message("confirmno")
    print('Moi ban vui long noi lai ten san pham')
    play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/doansai.wav")
    socket_sender.send_message("listen")
    uart.send_message(2)
    uart.send_message(5)

def process_5(uart, socket_sender):
    socket_sender.send_message("smile")
    play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/ketthuc2.wav")
def process_6(uart, socket_sender):
    uart.send_message(1)
    play_wav_background("/home/ngonlua/Bao_Workspace/Findbot/hoithoai/nhacnho.wav")
    uart.send_message(2)
def process_uart_messages(message_queue, uart, socket_sender, p_name, listshelf):
    while True:
        try:
            message = message_queue.get(timeout=1)

            # Direct mapping for simple commands
            command_map = {
                "xinchao": lambda: process_1(uart, socket_sender),
                "end": lambda: process_5(uart, socket_sender),
                "dung": lambda: process_3(message, uart, socket_sender, p_name, listshelf),
                "chinhxac": lambda: process_3(message, uart, socket_sender, p_name, listshelf),
                "khong": lambda: process_4(uart, socket_sender),
                "sai": lambda: process_4(uart, socket_sender),
                "nhacnho": lambda: process_6(uart, socket_sender),
                "unknown": lambda: print("Received 'unknown' command, ignoring.")
            }
            if message in command_map:
                command_map[message]()
            else:
                audio_productname = find_category(message)
                p_name = message
                process_2(audio_productname, uart, socket_sender)
            message_queue.task_done()
        except queue.Empty:
            pass
        except KeyboardInterrupt:
            break
        except Exception as e:
            print(f"Error processing message from queue: {e}")
            message_queue.task_done()
def list_descriptions(json_path: str | None = None) -> List[str]:
    """Return list of description values for keys '001'..'099' from map_data.json.

    - If `json_path` is None, looks for `map_data.json` next to this file.
    - Only considers top-level keys that are 3-digit numeric strings between '001' and '099'.
    - Returns descriptions in the same order as sorted numeric keys.
    """
    if json_path is None:
        # Use shared project datamap location
        json_path = '/home/ngonlua/Bao_Workspace/Findbot/Map/datamap/map_data.json'

    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    descriptions = []
    # collect keys that are three-digit numbers from 001 to 099
    numeric_keys = [k for k in (data or {}).keys() if isinstance(k, str) and k.isdigit() and len(k) == 3]
    # filter to range 1..99
    numeric_keys = [k for k in numeric_keys if 1 <= int(k) <= 99]
    numeric_keys.sort(key=lambda s: int(s))

    for k in numeric_keys:
        info = data.get(k, {})
        desc = info.get('description') if isinstance(info, dict) else None
        if isinstance(desc, str) and desc.strip():
            descriptions.append(desc.strip())

    return descriptions

def run_mqtt_process():
    try:
        mqtt_script = '/home/ngonlua/Bao_Workspace/Findbot/FindbotMqtt/mqtt_interface.py'
        working_dir = '/home/ngonlua/Bao_Workspace/Findbot'  # Đặt thư mục làm việc
        if not os.path.exists(mqtt_script):
            print(f"Error: {mqtt_script} does not exist")
            return None
        if not os.path.exists(working_dir):
            print(f"Error: Working directory {working_dir} does not exist")
            return None
        with open(os.path.join(working_dir, 'mqtt_log.txt'), 'a') as log_file:
            log_file.write(f"Starting mqtt_interface.py at {time.ctime()}\n")
            process = subprocess.Popen(
                ['/home/ngonlua/Bao_Workspace/env/bin/python3', mqtt_script],
                stdout=log_file,
                stderr=log_file,
                cwd=working_dir,  # Đặt thư mục làm việc
                start_new_session=True
            )
        print("Main process: Child process started with PID:", process.pid)
        return process
    except Exception as e:
        print(f"Error running mqtt process: {e}")
        with open(os.path.join(working_dir, 'mqtt_log.txt'), 'a') as log_file:
            log_file.write(f"Error running mqtt process: {e}\n")
        return None
    
if __name__ == '__main__':
    import argparse

    p = argparse.ArgumentParser(description='List descriptions for numeric product keys (001..099)')
    p.add_argument('--file', '-f', help='Path to map_data.json', default=None)
    args = p.parse_args()

    listshelf = list_descriptions(args.file)    
    print(listshelf)

    run_mqtt_process()
    p = subprocess.Popen(["python", "GUI/GUInew/main.py"])
    p_upload = subprocess.Popen(
    ["/home/ngonlua/Bao_Workspace/env/bin/python", "/home/ngonlua/Bao_Workspace/Findbot/upload_questions.py"],
    cwd="/home/ngonlua/Bao_Workspace/Findbot",
    env=os.environ.copy(),
    stdout=open('/home/ngonlua/Bao_Workspace/Findbot/upload_questions.log', 'a'),
    stderr=open('/home/ngonlua/Bao_Workspace/Findbot/upload_questions.log', 'a'))
    uart_port = '/dev/ttyAMA0'
    baud_rate = 9600
    uart_message_queue = queue.Queue()
    socket_sender = SocketSender()
    print("Starting Manager...")
    uart = None
    processing_thread = None
    p_name = ''
    try:
        uart = Uart(uart_port, baud_rate, uart_message_queue)
        uart.start()
        processing_thread = threading.Thread(target=process_uart_messages, args=(uart_message_queue, uart, socket_sender, p_name, listshelf))
        processing_thread.daemon = True
        processing_thread.start()
        print('Message listen processing start')
        while True:
            time.sleep(1)
    except serial.SerialException as e:
        print(f"Lỗi cổng nối tiếp: {e}. Đảm bảo cổng {uart_port} khả dụng và đúng.")
    except KeyboardInterrupt:
        print("Chương trình Manager bị ngắt.")
    finally:
        if uart:
            uart.stop()
        if processing_thread and processing_thread.is_alive():
            uart_message_queue.join()
        p.terminate()
        print("Manager exited.")
