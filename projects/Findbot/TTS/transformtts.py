import wave
import os
import logging
import subprocess
from piper import PiperVoice, SynthesisConfig
import time
from pydub import AudioSegment

# Thiết lập logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

# Tải model Piper một lần duy nhất
try:
    piper_voice = PiperVoice.load("/home/ngonlua/Bao_Workspace/Findbot/TTS/vi_VN-vais1000-medium.onnx")
    logging.info("Tải model Piper thành công.")
except Exception as e:
    logging.error(f"Lỗi khi tải model Piper: {e}")
    piper_voice = None

def let_transformtts(route_path="/home/ngonlua/Bao_Workspace/Findbot/Map/route.txt", 
                    output_wav="/home/ngonlua/Bao_Workspace/Findbot/TTS/audioresponse.wav"):
    """
    Chuyển văn bản từ file route.txt thành file WAV 16kHz, sử dụng pydub để đảm bảo định dạng.

    Args:
        route_path (str): Đường dẫn đến file văn bản.
        output_wav (str): Đường dẫn đến file WAV đầu ra.
    Returns:
        bool: True nếu thành công, False nếu thất bại.
    """
    if piper_voice is None:
        logging.error("Model Piper không được tải.")
        return False

    try:
        # Tăng ưu tiên tiến trình
        try:
            os.nice(-10)
        except Exception as e:
            logging.warning(f"Không thể tăng ưu tiên tiến trình: {e}")

        # Kiểm tra và cấp quyền thư mục
        output_dir = os.path.dirname(output_wav)
        if not os.path.exists(output_dir):
            os.makedirs(output_dir, mode=0o755)
            logging.info(f"Tạo thư mục {output_dir} với quyền 755")
        elif not os.access(output_dir, os.W_OK):
            subprocess.run(["chmod", "755", output_dir], check=True)
            subprocess.run(["chown", f"{os.getuid()}:{os.getgid()}", output_dir], check=True)
            logging.info(f"Đã cấp quyền 755 cho {output_dir}")

        # Kiểm tra và cấp quyền file route.txt
        if not os.path.exists(route_path):
            logging.error(f"File {route_path} không tồn tại.")
            return False
        if not os.access(route_path, os.R_OK):
            subprocess.run(["chmod", "644", route_path], check=True)
            subprocess.run(["chown", f"{os.getuid()}:{os.getgid()}", route_path], check=True)
            logging.info(f"Đã cấp quyền 644 cho {route_path}")

        # Đọc file văn bản
        with open(route_path, "r", encoding="utf-8") as f:
            route_text = f.read().strip()
            logging.info(f"Đọc file {route_path}: {route_text[:50]}... (độ dài: {len(route_text)} ký tự)")
            if not route_text:
                logging.error("File route.txt rỗng.")
                return False
            if len(route_text) > 500:
                logging.warning("Văn bản dài, có thể làm chậm tổng hợp TTS.")

        # Cấu hình tổng hợp âm thanh
        syn_config = SynthesisConfig(
            volume=0.8,
            length_scale=1.5,
            noise_scale=0.5,
            noise_w_scale=0.5,
            normalize_audio=False
        )

        # Tạo file WAV tạm thời
        temp_wav = output_wav + ".temp.wav"
        start_time = time.time()
        with wave.open(temp_wav, "wb") as wav_file:
            wav_file.setnchannels(1)  # Mono
            wav_file.setsampwidth(2)  # 16-bit
            wav_file.setframerate(16000)  # 16kHz
            piper_voice.synthesize_wav(route_text, wav_file, syn_config=syn_config)

        # Kiểm tra và chuyển đổi file WAV sang 16kHz bằng pydub
        if not os.path.exists(temp_wav) or os.path.getsize(temp_wav) == 0:
            logging.error("File WAV tạm không được tạo hoặc rỗng.")
            return False

        try:
            audio = AudioSegment.from_wav(temp_wav)
            audio = audio.set_frame_rate(16000).set_channels(1).set_sample_width(2)
            audio.export(output_wav, format="wav")
            logging.info(f"Chuyển đổi file WAV sang 16kHz thành công: {output_wav}")
        except Exception as e:
            logging.error(f"Lỗi khi xử lý file WAV bằng pydub: {e}")
            return False
        finally:
            if os.path.exists(temp_wav):
                os.remove(temp_wav)
                logging.info(f"Đã xóa file tạm: {temp_wav}")

        # Kcomplet Kiểm tra và đặt quyền file WAV
        if not os.path.exists(output_wav) or os.path.getsize(output_wav) == 0:
            logging.error("File WAV cuối cùng không được tạo hoặc rỗng.")
            return False

        try:
            os.chmod(output_wav, 0o644)
            os.chown(output_wav, os.getuid(), os.getgid())
            logging.info(f"Đã cấp quyền 644 cho {output_wav}")
        except Exception as e:
            logging.warning(f"Lỗi khi cấp quyền cho {output_wav}: {e}")

        elapsed_time = time.time() - start_time
        logging.info(f"Tạo file WAV {output_wav} thành công. Thời gian: {elapsed_time:.2f}s")
        return True

    except Exception as e:
        logging.error(f"Lỗi khi tạo file WAV: {e}")
        return False
