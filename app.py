import os
import sys
import json
import time
import re
import threading
import subprocess
import socket
import webbrowser
import tkinter as tk
from tkinter import filedialog
from flask import Flask, request, jsonify, send_from_directory, render_template

app = Flask(__name__, template_folder='templates', static_folder='static')

# Configuration File Path
CONFIG_PATH = os.path.join(os.path.expanduser("~"), ".demucs_gui_config.json")

# Global State
progress_state = {
    "status": "idle",          # "idle", "processing", "completed", "error"
    "stage": "",               # Description of current step
    "percent": 0,              # Progress percentage
    "logs": [],                # Console logs
    "error_message": "",       # Error message if failed
    "output_folder": "",       # Folder where results are stored
    "output_files": {}         # Dict of stem_name -> url
}

current_process = None
progress_re = re.compile(r"(\d+)%\|")

def load_config():
    default_output = os.path.join(os.path.expanduser("~"), "Musicas_Separadas")
    if not os.path.exists(default_output):
        try:
            os.makedirs(default_output, exist_ok=True)
        except Exception:
            pass
            
    default_config = {
        "last_input_file": "",
        "last_output_dir": default_output,
        "last_model": "htdemucs"
    }
    
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                config = json.load(f)
                # Ensure all default keys exist
                for k, v in default_config.items():
                    if k not in config:
                        config[k] = v
                return config
        except Exception:
            return default_config
    else:
        return default_config

def save_config_file(config):
    try:
        with open(CONFIG_PATH, "w", encoding="utf-8") as f:
            json.dump(config, f, indent=4, ensure_ascii=False)
    except Exception as e:
        print("Erro ao salvar config:", e)

def run_demucs_thread(input_file, output_dir, model_name):
    global progress_state, current_process
    
    progress_state["status"] = "processing"
    progress_state["percent"] = 0
    progress_state["stage"] = "Iniciando..."
    progress_state["logs"] = ["Iniciando o separador de áudio...\n"]
    progress_state["error_message"] = ""
    progress_state["output_folder"] = ""
    progress_state["output_files"] = {}
    
    # Save active config
    config = load_config()
    config["last_input_file"] = input_file
    config["last_output_dir"] = output_dir
    config["last_model"] = model_name
    save_config_file(config)
    
    # Prepare command
    cmd = [
        sys.executable,
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "run_demucs_with_monkeypatch.py"),
        "-n", model_name,
        "-o", output_dir,
        input_file
    ]
    
    progress_state["logs"].append(f"Executando: {' '.join(cmd)}\n\n")
    
    try:
        # Start subprocess
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
            encoding='utf-8',
            errors='replace'
        )
        current_process = process
        
        # Read stderr line-by-line (since we use text=True, it splits on \r and \n)
        while True:
            line = process.stderr.readline()
            if not line:
                break
                
            line_str = line.strip()
            if not line_str:
                continue
                
            # Log the output line
            progress_state["logs"].append(line)
            if len(progress_state["logs"]) > 1000:
                progress_state["logs"].pop(0)
                
            # Detect process stage
            if "Downloading" in line:
                progress_state["stage"] = "Baixando modelo de IA (pode demorar na primeira vez)..."
            elif "Selected model" in line:
                progress_state["stage"] = "Carregando modelo na memória..."
            elif "Separating track" in line:
                progress_state["stage"] = "Separando áudio (processando stems)..."
            elif "Saving audio" in line or "[MONKEYPATCH]" in line:
                progress_state["stage"] = "Salvando arquivos WAV..."
                
            # Detect percentage from progress bar
            match = progress_re.search(line)
            if match:
                progress_state["percent"] = int(match.group(1))
                
        # Wait for completion
        process.wait()
        
        if process.returncode == 0:
            # Success! Find files
            track_name = os.path.splitext(os.path.basename(input_file))[0]
            separated_dir = os.path.join(output_dir, model_name, track_name)
            
            if os.path.exists(separated_dir):
                progress_state["logs"].append(f"\nConcluído com sucesso! Arquivos salvos em: {separated_dir}\n")
                
                # Scan directory for stems
                files = os.listdir(separated_dir)
                stems = {}
                for f in files:
                    if f.endswith(".wav"):
                        stem_name = os.path.splitext(f)[0]
                        # Create relative URL
                        stems[stem_name] = f"/api/audio?path={os.path.abspath(os.path.join(separated_dir, f))}"
                
                progress_state["output_files"] = stems
                progress_state["output_folder"] = os.path.abspath(separated_dir)
                progress_state["percent"] = 100
                progress_state["stage"] = "Concluído!"
                progress_state["status"] = "completed"
                
                # Open folder automatically in file manager
                try:
                    os.startfile(separated_dir)
                except Exception as e:
                    progress_state["logs"].append(f"Erro ao abrir pasta automaticamente: {e}\n")
            else:
                progress_state["status"] = "error"
                progress_state["error_message"] = f"Os arquivos separados não foram encontrados na pasta esperada: {separated_dir}"
        else:
            # Fetch remaining error logs
            remaining_err = process.stderr.read()
            if remaining_err:
                progress_state["logs"].append(remaining_err)
            
            # Check if was cancelled by user
            if progress_state["stage"] == "Cancelado pelo usuário":
                progress_state["status"] = "idle"
            else:
                progress_state["status"] = "error"
                progress_state["error_message"] = f"Erro no processamento do Demucs (código {process.returncode}). Verifique os logs."
                
    except Exception as e:
        progress_state["status"] = "error"
        progress_state["error_message"] = f"Exceção durante a execução: {str(e)}"
        progress_state["logs"].append(f"\nExceção: {str(e)}\n")
    finally:
        current_process = None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/shutdown', methods=['POST'])
def shutdown():
    global current_process
    print("Solicitação de desligamento recebida. Encerrando servidor Flask...")
    
    # Terminate any active Demucs subprocess
    if current_process and current_process.poll() is None:
        try:
            current_process.terminate()
        except Exception:
            pass
            
    # Exit process cleanly after a short delay to allow response to send
    def exit_later():
        time.sleep(0.8)
        os._exit(0)
        
    threading.Thread(target=exit_later, daemon=True).start()
    return jsonify({"status": "success", "message": "Servidor encerrado."})

@app.route('/api/get_config', methods=['GET'])
def get_config():
    return jsonify(load_config())

@app.route('/api/select_file', methods=['POST'])
def select_file():
    root = tk.Tk()
    root.withdraw()
    root.attributes('-topmost', True)
    
    file_path = filedialog.askopenfilename(
        title="Selecionar Arquivo de Áudio",
        filetypes=[
            ("Arquivos de Áudio", "*.mp3 *.wav *.flac *.m4a *.ogg *.aac *.wma *.opus"),
            ("Todos os Arquivos", "*.*")
        ]
    )
    root.destroy()
    
    if file_path:
        return jsonify({"status": "success", "path": os.path.abspath(file_path)})
    return jsonify({"status": "cancelled", "path": ""})

@app.route('/api/select_folder', methods=['POST'])
def select_folder():
    root = tk.Tk()
    root.withdraw()
    root.attributes('-topmost', True)
    
    folder_path = filedialog.askdirectory(
        title="Selecionar Pasta de Destino"
    )
    root.destroy()
    
    if folder_path:
        return jsonify({"status": "success", "path": os.path.abspath(folder_path)})
    return jsonify({"status": "cancelled", "path": ""})

@app.route('/api/start_separation', methods=['POST'])
def start_separation():
    global progress_state, current_process
    
    if progress_state["status"] == "processing":
        return jsonify({"status": "error", "message": "Já existe um processo em andamento."})
        
    data = request.json
    input_file = data.get("input_file")
    output_dir = data.get("output_dir")
    model_name = data.get("model", "htdemucs")
    
    if not input_file or not os.path.exists(input_file):
        return jsonify({"status": "error", "message": "Arquivo de entrada inválido ou inexistente."})
        
    if not output_dir:
        return jsonify({"status": "error", "message": "Pasta de saída inválida."})
        
    # Start background thread
    t = threading.Thread(
        target=run_demucs_thread,
        args=(input_file, output_dir, model_name),
        daemon=True
    )
    t.start()
    
    return jsonify({"status": "success", "message": "Separação iniciada."})

@app.route('/api/status', methods=['GET'])
def get_status():
    global progress_state
    # Return copy of state, but join logs for easier rendering
    state_copy = progress_state.copy()
    state_copy["logs"] = "".join(progress_state["logs"])
    return jsonify(state_copy)

@app.route('/api/cancel', methods=['POST'])
def cancel_separation():
    global current_process, progress_state
    if current_process and current_process.poll() is None:
        progress_state["stage"] = "Cancelado pelo usuário"
        current_process.terminate()
        try:
            current_process.wait(timeout=2)
        except subprocess.TimeoutExpired:
            current_process.kill()
        
        progress_state["status"] = "idle"
        progress_state["percent"] = 0
        return jsonify({"status": "success", "message": "Separação cancelada pelo usuário."})
    
    return jsonify({"status": "error", "message": "Nenhum processo ativo para cancelar."})

@app.route('/api/open_folder', methods=['POST'])
def open_folder():
    data = request.json
    folder = data.get("folder")
    if folder and os.path.exists(folder):
        try:
            os.startfile(folder)
            return jsonify({"status": "success"})
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)})
    return jsonify({"status": "error", "message": "Pasta não encontrada."})

@app.route('/api/audio')
def get_audio():
    file_path = request.args.get('path')
    if not file_path or not os.path.exists(file_path):
        return "Arquivo não encontrado", 404
        
    directory = os.path.dirname(file_path)
    filename = os.path.basename(file_path)
    
    # send_from_directory handles Range requests out of the box in Flask
    return send_from_directory(directory, filename)

def find_free_port():
    s = socket.socket()
    s.bind(('', 0))
    port = s.getsockname()[1]
    s.close()
    return port

if __name__ == '__main__':
    port = find_free_port()
    print(f"Iniciando Servidor na porta {port}...")
    
    # Open browser automatically after a short delay
    def open_browser():
        time.sleep(1.0)
        webbrowser.open(f"http://localhost:{port}")
        
    threading.Thread(target=open_browser, daemon=True).start()
    
    # Run server
    app.run(port=port, debug=False)
