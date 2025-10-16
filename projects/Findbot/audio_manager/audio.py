import simpleaudio as sa
import os
import time

def play_wav_background(file_path):
    """
    Phát một file WAV và chờ cho đến khi nó phát xong.

    Args:
        file_path (str): Đường dẫn đầy đủ đến file WAV.
    """
    if not os.path.exists(file_path):
        print(f"Lỗi: File '{file_path}' không tồn tại.")
        return

    try:
        # Bước 1: Đọc file WAV
        wave_obj = sa.WaveObject.from_wave_file(file_path)

        # Bước 2: Bắt đầu phát file WAV
        play_obj = wave_obj.play()
        print(f"Bắt đầu phát '{file_path}'...")

        # Bước 3: Chờ cho đến khi âm thanh phát xong
        play_obj.wait_done()
        print(f"Đã phát xong '{file_path}'.")

    except Exception as e:
        print(f"Lỗi khi phát audio: {e}")


'''
import pyaudio
import wave

def play_wav_background(file_path):
    try:
        # Mở tệp WAV
        wf = wave.open(file_path, 'rb')
        
        # Kiểm tra tần số mẫu
        if wf.getframerate() != 16000:
            print("Cảnh báo: Tệp WAV không phải 16kHz!")
            wf.close()
            return

        # Khởi tạo PyAudio
        p = pyaudio.PyAudio()

        # Mở stream
        stream = p.open(format=p.get_format_from_width(wf.getsampwidth()),
                        channels=wf.getnchannels(),
                        rate=wf.getframerate(),
                        output=True)

        # Đọc và phát dữ liệu
        chunk = 1024
        data = wf.readframes(chunk)
        while data:
            stream.write(data)
            data = wf.readframes(chunk)

        # Đóng stream và PyAudio
        stream.stop_stream()
        stream.close()
        p.terminate()
        wf.close()
        print("Phát âm thanh hoàn tất!")
        
    except FileNotFoundError:
        print(f"Lỗi: Không tìm thấy tệp {file_path}")
    except Exception as e:
        print(f"Lỗi khi phát âm thanh: {e}")

# Ví dụ sử dụng
if __name__ == "__main__":
    play_wav("sound.wav")
'''
