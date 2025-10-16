# FPT IOT challenge project
Overview: 

Findbot is an intelligent support robot specifically designed for large supermarkets, aimed at solving the problem of locating and guiding customers to products in a quick and friendly manner. The robot is fixed in strategic positions within the supermarket, such as the main entrance or near the checkout counter, with a compact shape and a cute interface to create goodwill and attract attention from customers of all ages. The Findbot project combines robot hardware with a web management application, forming a complete system that enhances the shopping experience and provides more efficient supermarket management support.

## Hardware requirements
1. EFR32xG26

2. Raspberry Pi 4 (4Gb RAM)

3. HDMI 7inch LCD Display

4. Speaker

## Hardware Setup
Block diagram about the components.

![Image1](/resources/Image/Hardware_module.png)


## Build environment setup
### Linux

This web project is developed and tested on **Ubuntu 24.04 LTS** (primary development machine) and **Raspberry Pi OS Bookworm 64-bit** (for deployment and testing on Raspberry Pi 4/5). Both are Debian-based, so setups are similar, but Raspberry Pi OS is optimized for Pi hardware (e.g., GPIO if needed for IoT web apps). Use 64-bit for better performance on Pi (4-8GB RAM models).

**Unsupported platforms**: macOS, Windows, or older OS versions (e.g., Ubuntu 22.04, Raspberry Pi OS Bullseye) are not supported. If you're on another OS, use a VM with Ubuntu 24.04 or Docker for consistency.

**Prerequisites** (Common to both):
- A terminal (GNOME Terminal on Ubuntu; default on Pi).
- Git for cloning: Install if needed (`sudo apt install git`).
- Root/sudo access for installations.
- For Pi: Flash Raspberry Pi OS Bookworm 64-bit using [Raspberry Pi Imager](https://www.raspberrypi.com/software/) (select "Raspberry Pi OS (64-bit)"). Boot and run `sudo apt update && sudo apt upgrade -y` first.

**Note on Raspberry Pi OS Bookworm**: 
- It requires Python virtual environments (venv) for pip installs to avoid conflicts with system Python 3.11 (PEP 668). Use `python -m venv env_name` before `pip install`.
- Wayland is default (no X11); for VNC, use TigerVNC or switch to X11 via `sudo raspi-config > Advanced Options > Wayland > X11`.
- ARM64 architecture: Ensure packages are ARM-compatible (e.g., Node.js via Nodesource).

### Step-by-Step Setup

#### 1. Ubuntu 24.04 LTS (Development Machine)
Ubuntu 24.04 (Noble Numbat) includes Node.js 20+ by default. Install via APT for stability.

This web project requires **Python 3.12 or higher** (e.g., 3.12.7 as of September 2025) to avoid compatibility issues with modern type hints (PEP 695), performance optimizations, and dependencies like Pydantic v2 and FastAPI. We develop on **Ubuntu 24.04 LTS** (primary machine) and deploy/test on **Raspberry Pi OS Bookworm 64-bit** (optimized for Pi 4/5). Both use Debian-based package management, but Bookworm defaults to Python 3.11—install Python 3.12 separately.

**Unsupported platforms**: Python <3.12 (e.g., 3.11 or older), macOS, Windows, or older OS (e.g., Ubuntu 22.04, Raspberry Pi OS Bullseye). Use a VM/Docker with Ubuntu 24.04 for consistency.

**Why Python 3.12+?** 
- Avoids errors in f-strings, error messages, and generics (e.g., Pydantic 2.11.7 requires >=3.7 but benefits from 3.12+ for speed).
- FastAPI 0.116.1 and Flask 2.3.2 fully support 3.12+.
- Use virtual environments (venv) to manage isolated dependencies from `requirements.txt` (includes FastAPI, Flask, Pydantic, etc.).

#### 2.Installing Python Python 3.11.2 on Raspberry Pi OS Bookworm 64-bit

Raspberry Pi OS Bookworm 64-bit comes with Python 3.11 by default, compatibility with libraries like Pydantic, FastAPI, and Pygame

**Prerequisites**:
- Raspberry Pi 4/5 with Bookworm 64-bit (verify: `uname -m` should show `aarch64`).
- Terminal access.
- Fresh install of Bookworm 64-bit via [Raspberry Pi Imager](https://www.raspberrypi.com/software/) (select "Raspberry Pi OS (64-bit)").
- Run initial update:
  ```
  sudo apt update && sudo apt upgrade -y

#### 3. Installing Simplicity Studio for EFR32 Microcontroller Coding

This project uses **Silicon Labs EFR32** microcontrollers (e.g., EFR32xG24) for IoT/embedded tasks, integrated with the web app via MQTT (`paho-mqtt`) or serial (`pyserial`). **Simplicity Studio 5** is required to write, build, and flash firmware using Gecko SDK and tools like RAILtest, Configurator, and Flash Programmer.

**Supported Platforms**:
- **Ubuntu 24.04 LTS** (primary development machine, with workaround for `libncurses5`).
- **Windows 10/11 (64-bit)** and **macOS 11.x Big Sur or later** (natively supported).
- **Note**: Raspberry Pi OS Bookworm 64-bit (ARM64) is not supported for Simplicity Studio. Use Ubuntu or a VirtualBox VM with Linux Mint 21.3 on Pi.

**Prerequisites**:
- EFR32 Dev Kit (e.g., EFR32xG24) with USB micro-B cable.
- Silicon Labs account (free): Register at [Silicon Labs Link Download](https://www.silabs.com/software-and-tools/simplicity-studio).
- For Ubuntu: Internet access and sudo privileges.
- For Windows/macOS: Admin privileges.
- Connect EFR32 Dev Kit via USB (set power switch to AEM on Wireless Starter Kit).

## Debug Environment

This project has a separated architecture: the **web frontend (HTML, CSS, JavaScript)** is hosted and debugged locally on your personal computer (PC/Mac), while the **Python backend (FastAPI/Flask)** runs on Raspberry Pi OS Bookworm. The frontend calls the backend API over the network (e.g., via Pi's IP like `http://192.168.1.100:5000`). Use **Visual Studio Code (VS Code)** for both, with Remote-SSH for Pi backend. For EFR32 firmware, use **Simplicity Studio 5** with built-in debugging.

**Prerequisites**:
- VS Code with extensions: Python (Microsoft), Remote - SSH (Microsoft), Live Server (Ritwick Dey) for frontend preview.
- For backend: Virtual environment (venv) on Pi with `debugpy` (`pip install debugpy`).
- For frontend: Ensure CORS enabled in backend (e.g., `flask-cors` or FastAPI middleware) to allow calls from local (e.g., `http://localhost:5500`) to Pi backend.
- For EFR32: Simplicity Studio 5 (see previous section).
- Raspberry Pi: SSH enabled (`sudo apt install openssh-server`), know Pi IP (`hostname -I`).

### 1. Debugging Web(HTML, CSS, JavaScript) - Local on Personal Computer
Debug client-side code locally with VS Code's JS debugger and browser tools. The frontend runs on your PC (e.g., port 5500 via Live Server), calling Pi backend API.

#### Steps:
1. **Install Extensions**:
   - Open Extensions (Ctrl+Shift+X).
   - Install: Live Server (live reload for HTML/JS), Debugger for Chrome (built-in JS debugger since VS Code 2022).

2. **Set Up Launch Configuration**:
   - Create `.vscode/launch.json` in frontend project root:

### 2. Debugging Raspberry Pi 4
#### Steps for TigerVNC (Recommended, GUI Debug):
1. **Install TigerVNC on Pi**:
- `sudo apt update && sudo apt install tigervnc-standalone-server tigervnc-common -y`.
- Set password: `vncpasswd` (create ~/.vnc/passwd).
- Start server: `vncserver :1 -geometry 1920x1080 -depth 24` (port 5901).

2. **Connect from PC**:
- Install VNC Viewer (e.g., RealVNC Viewer or TightVNC).
- Connect to `raspberrypi.local:5901` or `pi-ip:5901` with password.
- Full Pi desktop appears; open terminal, run script.

3. **Debug Process**:
- On Pi desktop (via VNC): Open VS Code (if installed: `sudo snap install code --classic`), or use terminal + `python script.py`.
- For VS Code in VNC: Install Python extension, set breakpoints in editor, run with `python -m debugpy --listen 5678 script.py`, then attach from local VS Code (Remote-Attach config).
- Visual debug: For Pygame, run in VNC window; see GUI/audio directly.
- Interact: Trigger script (e.g., via MQTT from frontend); pause/inspect in VS Code or print statements.

### 3. Debugging EFR32 Firmware with Simplicity Studio
(Unchanged) Use Simplicity Studio 5 for C/C++ firmware.

#### Steps:
1. Launch: Connect EFR32 via USB (AEM mode).
2. Debug As > Silicon Labs ARM Program.
3. Set breakpoints, resume (F8), step (F6/F5).
4. Inspect variables on Console.


**Tips**:
- Link to Pi: Use `pyserial` in Pi script to read EFR32 UART.

### General Tips and Troubleshooting
- **Integration**: Frontend triggers Pi scripts (e.g., HTTP/MQTT); debug flow: Local frontend > Network call > Pi script > EFR32.
- **Common Issues**:
- VNC blank: Ensure Wayland off (`sudo raspi-config > Advanced > Wayland > X11`); restart.
- SSH/VNC connection: Check firewall (`sudo ufw allow 22,5901`); Pi hostname resolution.
- Python errors: Ensure venv active; `debugpy` installed.
## Contributing
Please follow the [CONTRIBUTING](./.github/CONTRIBUTING.md) guideline.

## License
```
/***************************************************************************//**
 *Licensed to the Apache Software Foundation (ASF) under one
 *or more contributor license agreements.  See the NOTICE file
 *distributed with this work for additional information
 *regarding copyright ownership.  The ASF licenses this file
 *to you under the Apache License, Version 2.0 (the
 *"License"); you may not use this file except in compliance
 *with the License.  You may obtain a copy of the License at
 *
 *  http://www.apache.org/licenses/LICENSE-2.0
 *
 *Unless required by applicable law or agreed to in writing,
 *software distributed under the License is distributed on an
 *"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 *KIND, either express or implied.  See the License for the
 *specific language governing permissions and limitations
 *under the License.
 ******************************************************************************/
```

