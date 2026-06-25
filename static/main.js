// Frontend Logic - Audio Separator AGY v2

document.addEventListener("DOMContentLoaded", () => {
    // DOM Elements
    const configCard = document.getElementById("config-card");
    const processingCard = document.getElementById("processing-card");
    const resultsCard = document.getElementById("results-card");
    
    // Config Inputs
    const inputFile = document.getElementById("input-file");
    const outputDir = document.getElementById("output-dir");
    const btnBrowseFile = document.getElementById("btn-browse-file");
    const btnBrowseFolder = document.getElementById("btn-browse-folder");
    const modelCards = document.querySelectorAll(".model-card");
    const btnStart = document.getElementById("btn-start");
    const btnShutdown = document.getElementById("btn-shutdown");
    
    // Processing Inputs
    const currentPercent = document.getElementById("current-percent");
    const progressBarFill = document.getElementById("progress-bar-fill");
    const currentStage = document.getElementById("current-stage");
    const consoleLogs = document.getElementById("console-logs");
    const btnCancel = document.getElementById("btn-cancel");
    
    // Results Inputs
    const masterPlay = document.getElementById("master-play");
    const masterPause = document.getElementById("master-pause");
    const masterStop = document.getElementById("master-stop");
    const timelineSlider = document.getElementById("timeline-slider");
    const timeCurrent = document.getElementById("time-current");
    const timeTotal = document.getElementById("time-total");
    const masterVolumeSlider = document.getElementById("master-volume-slider");
    const stemTracksList = document.getElementById("stem-tracks-list");
    const btnOpenFolder = document.getElementById("btn-open-folder");
    const btnReset = document.getElementById("btn-reset");
    
    // State Variables
    let selectedModel = "htdemucs";
    let pollInterval = null;
    let tracks = []; // Array of track objects: { name, audio, volume, muted, soloed, slider, labelEl, muteBtn, soloBtn, eqEl }
    let isSeeking = false;
    let syncInterval = null;
    let activeOutputFolder = "";
    
    // Stem UI Configurations
    const stemConfigs = {
        vocals: { name: "Vocais", emoji: "🎤", colorClass: "bg-vocals" },
        drums: { name: "Bateria", emoji: "🥁", colorClass: "bg-drums" },
        bass: { name: "Baixo", emoji: "🎸", colorClass: "bg-bass" },
        piano: { name: "Piano", emoji: "🎹", colorClass: "bg-piano" },
        guitar: { name: "Guitarra", emoji: "🎸", colorClass: "bg-guitar" },
        other: { name: "Outros Instrumentos", emoji: "🎵", colorClass: "bg-other" }
    };

    // Shutdown Application
    btnShutdown.addEventListener("click", () => {
        if (confirm("Deseja realmente fechar o aplicativo e encerrar o servidor?")) {
            // Stop any playing audio
            stopAllTracks();
            
            // Show shutdown overlay
            document.body.innerHTML = `
                <div style="
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    height: 100vh;
                    font-family: 'Outfit', sans-serif;
                    background-color: #0b0f19;
                    color: white;
                    text-align: center;
                    padding: 20px;
                ">
                    <svg viewBox="0 0 24 24" width="64" height="64" stroke="#ef4444" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 20px;">
                        <path d="M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10"/>
                    </svg>
                    <h1 style="font-size: 2rem; margin-bottom: 10px;">Aplicativo Encerrado</h1>
                    <p style="color: #9ca3af; font-size: 1.1rem; max-width: 500px;">
                        O servidor local do Divisor de Áudio foi desligado com sucesso. 
                        Você já pode fechar esta aba do seu navegador.
                    </p>
                </div>
            `;
            
            // Call API
            fetch("/api/shutdown", { method: "POST" })
                .catch(err => console.error("Erro ao enviar desligamento:", err));
        }
    });

    // Load saved settings on startup
    fetch("/api/get_config")
        .then(res => res.json())
        .then(config => {
            if (config.last_input_file) {
                inputFile.value = config.last_input_file;
            }
            if (config.last_output_dir) {
                outputDir.value = config.last_output_dir;
            }
            if (config.last_model) {
                selectedModel = config.last_model;
                modelCards.forEach(c => {
                    if (c.getAttribute("data-model") === selectedModel) {
                        c.classList.add("active");
                    } else {
                        c.classList.remove("active");
                    }
                });
            }
        })
        .catch(err => console.error("Erro ao carregar configurações:", err));

    // Handle File Selection
    btnBrowseFile.addEventListener("click", () => {
        fetch("/api/select_file", { method: "POST" })
            .then(res => res.json())
            .then(data => {
                if (data.status === "success" && data.path) {
                    inputFile.value = data.path;
                }
            })
            .catch(err => console.error("Erro ao selecionar arquivo:", err));
    });

    // Handle Directory Selection
    btnBrowseFolder.addEventListener("click", () => {
        fetch("/api/select_folder", { method: "POST" })
            .then(res => res.json())
            .then(data => {
                if (data.status === "success" && data.path) {
                    outputDir.value = data.path;
                }
            })
            .catch(err => console.error("Erro ao selecionar pasta:", err));
    });

    // Handle Model Card Clicks
    modelCards.forEach(card => {
        card.addEventListener("click", () => {
            modelCards.forEach(c => c.classList.remove("active"));
            card.classList.add("active");
            selectedModel = card.getAttribute("data-model");
        });
    });

    // Handle Process Starting
    btnStart.addEventListener("click", () => {
        const file = inputFile.value.trim();
        const folder = outputDir.value.trim();
        
        if (!file) {
            alert("Por favor, selecione um arquivo de áudio de entrada.");
            return;
        }
        
        if (!folder) {
            alert("Por favor, selecione uma pasta de destino para salvar os arquivos.");
            return;
        }
        
        // Show status card, hide config card
        configCard.classList.add("hidden");
        processingCard.classList.remove("hidden");
        processingCard.classList.add("fade-in");
        
        // Reset processing view states
        currentPercent.textContent = "0%";
        progressBarFill.style.width = "0%";
        currentStage.textContent = "Iniciando processamento...";
        consoleLogs.textContent = "Conectando ao terminal...";
        
        // Send request to start separation
        fetch("/api/start_separation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                input_file: file,
                output_dir: folder,
                model: selectedModel
            })
        })
        .then(res => res.json())
        .then(data => {
            if (data.status === "success") {
                // Start polling status
                startStatusPolling();
            } else {
                alert("Erro ao iniciar processamento: " + data.message);
                resetToConfig();
            }
        })
        .catch(err => {
            alert("Erro de conexão: " + err.message);
            resetToConfig();
        });
    });

    // Cancel Processing
    btnCancel.addEventListener("click", () => {
        if (confirm("Tem certeza que deseja cancelar a separação?")) {
            btnCancel.disabled = true;
            btnCancel.textContent = "Cancelando...";
            
            fetch("/api/cancel", { method: "POST" })
                .then(res => res.json())
                .then(data => {
                    btnCancel.disabled = false;
                    btnCancel.textContent = "Cancelar";
                    if (data.status === "success") {
                        resetToConfig();
                    } else {
                        alert(data.message);
                    }
                })
                .catch(err => {
                    btnCancel.disabled = false;
                    btnCancel.textContent = "Cancelar";
                    console.error("Erro ao cancelar:", err);
                });
        }
    });

    // Polling Status
    function startStatusPolling() {
        if (pollInterval) clearInterval(pollInterval);
        
        pollInterval = setInterval(() => {
            fetch("/api/status")
                .then(res => res.json())
                .then(state => {
                    // Update Progress Bar
                    currentPercent.textContent = `${state.percent}%`;
                    progressBarFill.style.width = `${state.percent}%`;
                    currentStage.textContent = state.stage;
                    
                    // Update Logs
                    consoleLogs.textContent = state.logs;
                    consoleLogs.scrollTop = consoleLogs.scrollHeight; // Auto scroll to bottom
                    
                    if (state.status === "completed") {
                        clearInterval(pollInterval);
                        setTimeout(() => {
                            processingCard.classList.add("hidden");
                            resultsCard.classList.remove("hidden");
                            resultsCard.classList.add("fade-in");
                            
                            // Initialize stem player
                            initMixer(state.output_files, state.output_folder);
                        }, 1000);
                    } else if (state.status === "error") {
                        clearInterval(pollInterval);
                        progressBarFill.style.backgroundColor = "var(--danger)";
                        progressBarFill.style.background = "var(--danger)";
                        currentStage.innerHTML = `<span class="text-danger">Erro: ${state.error_message}</span>`;
                        alert("Ocorreu um erro no processamento: " + state.error_message);
                        
                        // Add return button to UI
                        const actionBar = processingCard.querySelector(".action-bar");
                        // Clear any previous error return buttons
                        const prevBtn = document.getElementById("btn-error-return");
                        if (prevBtn) prevBtn.remove();
                        
                        const returnBtn = document.createElement("button");
                        returnBtn.id = "btn-error-return";
                        returnBtn.className = "btn-secondary";
                        returnBtn.textContent = "Voltar para Configuração";
                        returnBtn.addEventListener("click", () => {
                            returnBtn.remove();
                            resetToConfig();
                        });
                        actionBar.appendChild(returnBtn);
                    }
                })
                .catch(err => {
                    console.error("Erro ao buscar status:", err);
                });
        }, 800);
    }

    function resetToConfig() {
        if (pollInterval) clearInterval(pollInterval);
        stopAllTracks();
        
        processingCard.classList.add("hidden");
        resultsCard.classList.add("hidden");
        configCard.classList.remove("hidden");
        configCard.classList.add("fade-in");
    }

    // --- STEM MIXER PLAYER ---

    function initMixer(stems, outputFolder) {
        // Clear previous state
        stopAllTracks();
        tracks = [];
        stemTracksList.innerHTML = "";
        timelineSlider.value = 0;
        timeCurrent.textContent = "00:00";
        timeTotal.textContent = "00:00";
        activeOutputFolder = outputFolder;
        
        masterPlay.classList.remove("hidden");
        masterPause.classList.add("hidden");
        
        // Define display order (vocals, drums, bass, piano, guitar, other)
        const order = ["vocals", "drums", "bass", "piano", "guitar", "other"];
        
        // Sort stems keys according to order
        const availableStems = Object.keys(stems).sort((a, b) => {
            return order.indexOf(a) - order.indexOf(b);
        });
        
        let loadedStemsCount = 0;
        const totalStems = availableStems.length;
        
        availableStems.forEach(stemKey => {
            const stemUrl = stems[stemKey];
            const config = stemConfigs[stemKey] || { name: stemKey, emoji: "🎵", colorClass: "bg-other" };
            
            // Create Audio Element
            const audio = new Audio(stemUrl);
            audio.preload = "auto";
            
            // Create row HTML elements
            const row = document.createElement("div");
            row.className = "track-row";
            row.innerHTML = `
                <div class="track-left">
                    <div class="track-icon-wrapper ${config.colorClass}">
                        <span class="track-emoji">${config.emoji}</span>
                    </div>
                    <!-- Equalizer bouncing bars -->
                    <div class="eq-container" id="eq-${stemKey}">
                        <div class="eq-bar"></div>
                        <div class="eq-bar"></div>
                        <div class="eq-bar"></div>
                    </div>
                    <span class="track-name-label">${config.name}</span>
                </div>
                <div class="track-middle">
                    <input type="range" class="track-slider" min="0" max="100" value="80">
                    <span class="track-volume-label">80%</span>
                </div>
                <div class="track-right">
                    <button class="btn-mixer btn-solo" data-stem="${stemKey}">S</button>
                    <button class="btn-mixer btn-mute" data-stem="${stemKey}">M</button>
                </div>
            `;
            
            stemTracksList.appendChild(row);
            
            // Store elements
            const slider = row.querySelector(".track-slider");
            const volLabel = row.querySelector(".track-volume-label");
            const muteBtn = row.querySelector(".btn-mute");
            const soloBtn = row.querySelector(".btn-solo");
            const eqEl = row.querySelector(`#eq-${stemKey}`);
            
            const trackObj = {
                name: stemKey,
                audio: audio,
                volume: 0.8,
                muted: false,
                soloed: false,
                slider: slider,
                volLabel: volLabel,
                muteBtn: muteBtn,
                soloBtn: soloBtn,
                eqEl: eqEl
            };
            
            tracks.push(trackObj);
            
            // Event Listeners for controls
            slider.addEventListener("input", (e) => {
                const vol = parseInt(e.target.value) / 100;
                trackObj.volume = vol;
                volLabel.textContent = `${e.target.value}%`;
                updateTrackVolumes();
            });
            
            muteBtn.addEventListener("click", () => {
                trackObj.muted = !trackObj.muted;
                if (trackObj.muted && trackObj.soloed) {
                    trackObj.soloed = false; // Muting breaks solo
                }
                updateTrackVolumes();
            });
            
            soloBtn.addEventListener("click", () => {
                trackObj.soloed = !trackObj.soloed;
                if (trackObj.soloed && trackObj.muted) {
                    trackObj.muted = false; // Solo breaks mute
                }
                updateTrackVolumes();
            });
            
            // Wait for audio metadata
            audio.addEventListener("loadedmetadata", () => {
                loadedStemsCount++;
                if (loadedStemsCount === 1) {
                    // Initialize timeline slider limit using the first stem
                    timelineSlider.max = Math.floor(audio.duration);
                    timeTotal.textContent = formatTime(audio.duration);
                }
            });
            
            // Handle loop finish synchronizer
            audio.addEventListener("ended", () => {
                // If all finished, stop visually
                if (tracks.every(t => t.audio.ended || t.audio.paused)) {
                    masterPlay.classList.remove("hidden");
                    masterPause.classList.add("hidden");
                }
            });
        });
        
        // Initial volumes trigger
        updateTrackVolumes();
        
        // Set timeline master sync listener
        if (tracks.length > 0) {
            const masterTrack = tracks[0];
            masterTrack.audio.addEventListener("timeupdate", () => {
                if (!isSeeking) {
                    timelineSlider.value = Math.floor(masterTrack.audio.currentTime);
                    timeCurrent.textContent = formatTime(masterTrack.audio.currentTime);
                }
            });
        }
        
        startSyncChecking();
        startVisualizerLoop();
    }
    
    // Apply solo/mute logic to all track audios
    function updateTrackVolumes() {
        const anySoloed = tracks.some(t => t.soloed);
        const globalVol = parseInt(masterVolumeSlider.value) / 100;
        
        tracks.forEach(t => {
            let targetVol = 0;
            
            if (anySoloed) {
                targetVol = t.soloed && !t.muted ? t.volume : 0;
            } else {
                targetVol = !t.muted ? t.volume : 0;
            }
            
            // Apply master multiplier
            t.audio.volume = targetVol * globalVol;
            
            // UI Button classes
            if (t.muted) {
                t.muteBtn.classList.add("active-mute");
            } else {
                t.muteBtn.classList.remove("active-mute");
            }
            
            if (t.soloed) {
                t.soloBtn.classList.add("active-solo");
            } else {
                t.soloBtn.classList.remove("active-solo");
            }
        });
    }

    // Play all stems in sync
    masterPlay.addEventListener("click", () => {
        if (tracks.length === 0) return;
        
        // Get first track current time to sync all
        const currentTime = tracks[0].audio.currentTime;
        
        const playPromises = [];
        tracks.forEach(t => {
            t.audio.currentTime = currentTime;
            playPromises.push(t.audio.play());
        });
        
        Promise.all(playPromises)
            .then(() => {
                masterPlay.classList.add("hidden");
                masterPause.classList.remove("hidden");
            })
            .catch(err => {
                console.error("Erro de reprodução:", err);
            });
    });

    // Pause all stems
    masterPause.addEventListener("click", () => {
        tracks.forEach(t => t.audio.pause());
        masterPlay.classList.remove("hidden");
        masterPause.classList.add("hidden");
    });

    // Stop and reset timeline
    masterStop.addEventListener("click", () => {
        tracks.forEach(t => {
            t.audio.pause();
            t.audio.currentTime = 0;
        });
        timelineSlider.value = 0;
        timeCurrent.textContent = "00:00";
        masterPlay.classList.remove("hidden");
        masterPause.classList.add("hidden");
    });

    // Timeline Dragging Seek
    timelineSlider.addEventListener("mousedown", () => {
        isSeeking = true;
    });
    
    timelineSlider.addEventListener("mouseup", () => {
        isSeeking = false;
        const seekVal = parseFloat(timelineSlider.value);
        tracks.forEach(t => {
            t.audio.currentTime = seekVal;
        });
    });
    
    timelineSlider.addEventListener("input", (e) => {
        timeCurrent.textContent = formatTime(parseFloat(e.target.value));
    });

    // Master volume slider change
    masterVolumeSlider.addEventListener("input", () => {
        updateTrackVolumes();
    });

    // Sync checker - prevents tracks from drifting apart
    function startSyncChecking() {
        if (syncInterval) clearInterval(syncInterval);
        syncInterval = setInterval(() => {
            if (tracks.length === 0 || tracks[0].audio.paused) return;
            
            const masterTime = tracks[0].audio.currentTime;
            tracks.forEach((track, idx) => {
                if (idx > 0) {
                    const diff = Math.abs(track.audio.currentTime - masterTime);
                    // If drift is larger than 60ms, align it
                    if (diff > 0.06) {
                        track.audio.currentTime = masterTime;
                    }
                }
            });
        }, 400);
    }

    // Bouncing bars equalizer visual controller
    let visualLoop = null;
    function startVisualizerLoop() {
        if (visualLoop) cancelAnimationFrame(visualLoop);
        
        function updateVisuals() {
            tracks.forEach(t => {
                const isPlaying = !t.audio.paused && !t.audio.ended;
                const isAudible = t.audio.volume > 0;
                
                if (isPlaying && isAudible) {
                    t.eqEl.classList.add("animated");
                } else {
                    t.eqEl.classList.remove("animated");
                }
            });
            visualLoop = requestAnimationFrame(updateVisuals);
        }
        visualLoop = requestAnimationFrame(updateVisuals);
    }

    function stopAllTracks() {
        if (syncInterval) clearInterval(syncInterval);
        if (visualLoop) cancelAnimationFrame(visualLoop);
        tracks.forEach(t => {
            t.audio.pause();
            t.audio.src = "";
            t.audio.load();
        });
        tracks = [];
    }

    // Format Time: Seconds -> MM:SS
    function formatTime(seconds) {
        if (isNaN(seconds)) return "00:00";
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    // Action button listeners
    btnOpenFolder.addEventListener("click", () => {
        if (activeOutputFolder) {
            fetch("/api/open_folder", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ folder: activeOutputFolder })
            })
            .then(res => res.json())
            .then(data => {
                if (data.status !== "success") {
                    alert("Erro ao abrir pasta: " + data.message);
                }
            })
            .catch(err => console.error(err));
        }
    });

    btnReset.addEventListener("click", () => {
        resetToConfig();
    });
});
