document.addEventListener('DOMContentLoaded', () => {
    // --- State Variables ---
    let currentTab = 'tab-text';
    let isRecording = false;
    let audioContext = null;
    let scriptProcessor = null;
    let mediaStream = null;
    let audioSamples = [];
    const recordingSampleRate = 16000; // Optimal sample rate for Speech Recognition
    let recordDuration = 0;
    let recordTimerInterval = null;
    
    // Web Speech API client recognition
    let clientRecognizer = null;
    let clientTranscriptionText = '';

    // --- DOM Elements ---
    const navItems = document.querySelectorAll('.nav-item');
    const tabPanels = document.querySelectorAll('.tab-panel');
    const globalLoader = document.getElementById('global-loader');
    
    // Text Tab elements
    const textInput = document.getElementById('text-input');
    const textWordCount = document.getElementById('text-word-count');
    const btnAnalyzeText = document.getElementById('btn-analyze-text');
    
    // Voice Tab elements
    const btnRecordToggle = document.getElementById('btn-record-toggle');
    const recordTimer = document.getElementById('record-timer');
    const recordStatus = document.getElementById('record-status');
    const liveTranscription = document.getElementById('live-transcription');
    const btnAnalyzeTranscription = document.getElementById('btn-analyze-transcription');
    const waveformCanvas = document.getElementById('waveform-canvas');
    const micPulse = document.getElementById('mic-pulse');
    const modeBackend = document.getElementById('mode-backend');
    const modeClient = document.getElementById('mode-client');

    // History elements
    const historyList = document.getElementById('history-list');
    const btnClearHistory = document.getElementById('btn-clear-history');
    
    // Results Panel elements
    const resultsPanel = document.getElementById('results-panel');
    const circleOverall = document.getElementById('circle-overall');
    const scoreOverallText = document.getElementById('score-overall-text');
    const scoreGrammar = document.getElementById('score-grammar');
    const scoreVocabulary = document.getElementById('score-vocabulary');
    const scoreClarity = document.getElementById('score-clarity');
    const barGrammar = document.getElementById('bar-grammar');
    const barVocabulary = document.getElementById('bar-vocabulary');
    const barClarity = document.getElementById('bar-clarity');
    const grammarStatus = document.getElementById('grammar-status');
    const vocabStatus = document.getElementById('vocab-status');
    const clarityStatus = document.getElementById('clarity-status');
    const highlightedInputBox = document.getElementById('highlighted-input-box');
    const suggestionsListBox = document.getElementById('suggestions-list-box');
    
    // Stats panel elements
    const statWordCount = document.getElementById('stat-word-count');
    const statUniqueWords = document.getElementById('stat-unique-words');
    const statLexicalDiversity = document.getElementById('stat-lexical-diversity');
    const statWpm = document.getElementById('stat-wpm');
    const statPaceCategory = document.getElementById('stat-pace-category');
    const finalSuggestionText = document.getElementById('final-suggestion-text');

    // --- Tab Navigation Setup ---
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetTab = item.getAttribute('data-tab');
            switchTab(targetTab);
        });
    });

    function switchTab(tabId) {
        // Stop recording if running
        if (isRecording) {
            stopRecording(false);
        }

        currentTab = tabId;
        navItems.forEach(item => {
            item.classList.toggle('active', item.getAttribute('data-tab') === tabId);
        });
        tabPanels.forEach(panel => {
            panel.classList.toggle('active', panel.id === tabId);
        });

        // Tab-specific loads
        if (tabId === 'tab-history') {
            loadHistory();
        }
    }

    // --- Text Area Word Counter ---
    textInput.addEventListener('input', () => {
        const text = textInput.value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        textWordCount.textContent = `${words} word${words !== 1 ? 's' : ''}`;
    });

    // --- Text Analysis Submit ---
    btnAnalyzeText.addEventListener('click', async () => {
        const text = textInput.value.trim();
        if (!text) {
            alert('Please enter some text to analyze.');
            return;
        }

        showLoader('Analyzing your text...');
        try {
            const response = await fetch('/api/analyze-text', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
            });

            if (response.status === 401) {
                window.location.href = '/login';
                return;
            }
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Server returned an error.');
            }

            const data = await response.json();
            displayResults(data);
        } catch (error) {
            console.error(error);
            alert(`Analysis failed: ${error.message}`);
        } finally {
            hideLoader();
        }
    });

    // --- Voice Recording Logic ---
    btnRecordToggle.addEventListener('click', () => {
        if (isRecording) {
            stopRecording(true);
        } else {
            startRecording();
        }
    });

    async function startRecording() {
        audioSamples = [];
        recordDuration = 0;
        isRecording = true;
        
        btnRecordToggle.innerHTML = '<i class="fa-solid fa-square"></i> Stop Recording';
        btnRecordToggle.classList.add('btn-secondary');
        btnRecordToggle.classList.remove('btn-danger');
        micPulse.parentElement.classList.add('recording');
        recordStatus.textContent = "Listening... speak now.";
        recordTimer.textContent = "00:00";
        btnAnalyzeTranscription.disabled = true;

        const isClientMode = modeClient.checked;

        if (isClientMode) {
            // Client-side Web Speech API mode
            liveTranscription.innerHTML = "";
            liveTranscription.classList.remove('placeholder-text');
            clientTranscriptionText = '';
            
            initClientRecognition();
            try {
                clientRecognizer.start();
            } catch (e) {
                console.error("Speech Recognition start error:", e);
            }
        }

        // Always record audio buffer for waveform visualization and WAV encoding (if needed for backend)
        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Create AudioContext matching sampleRate
            audioContext = new (window.AudioContext || window.webkitAudioContext)({
                sampleRate: recordingSampleRate
            });
            
            const source = audioContext.createMediaStreamSource(mediaStream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            
            // Create script processor to capture samples
            scriptProcessor = audioContext.createScriptProcessor(4096, 1, 1);
            source.connect(scriptProcessor);
            scriptProcessor.connect(audioContext.destination);
            
            scriptProcessor.onaudioprocess = (e) => {
                if (!isRecording) return;
                const inputData = e.inputBuffer.getChannelData(0);
                // Store samples
                audioSamples.push(...inputData);
            };

            // Start visualizer animation
            drawWaveform(analyser);

            // Start timer
            recordTimerInterval = setInterval(() => {
                recordDuration++;
                const mins = String(Math.floor(recordDuration / 60)).padStart(2, '0');
                const secs = String(recordDuration % 60).padStart(2, '0');
                recordTimer.textContent = `${mins}:${secs}`;
                
                // Safety limit of 2 minutes
                if (recordDuration >= 120) {
                    stopRecording(true);
                }
            }, 1000);

        } catch (err) {
            console.error('Error accessing microphone:', err);
            alert('Could not access microphone. Please check permissions and ensure device is connected.');
            stopRecording(false);
        }
    }

    function stopRecording(shouldProcess = true) {
        if (!isRecording) return;
        isRecording = false;

        // Reset UI buttons
        btnRecordToggle.innerHTML = '<i class="fa-solid fa-play"></i> Start Recording';
        btnRecordToggle.classList.remove('btn-secondary');
        btnRecordToggle.classList.add('btn-danger');
        micPulse.parentElement.classList.remove('recording');
        recordStatus.textContent = "Recording stopped.";
        
        clearInterval(recordTimerInterval);

        // Stop media stream tracks
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
        }

        // Close web audio nodes
        if (scriptProcessor) {
            scriptProcessor.disconnect();
        }
        if (audioContext) {
            audioContext.close();
        }

        // Stop client speech recognition
        if (clientRecognizer) {
            try {
                clientRecognizer.stop();
            } catch (e) {}
        }

        if (!shouldProcess) {
            recordStatus.textContent = "Click Record to begin speaking";
            recordTimer.textContent = "00:00";
            return;
        }

        const isClientMode = modeClient.checked;

        if (isClientMode) {
            // Client side completed
            if (clientTranscriptionText.trim()) {
                liveTranscription.textContent = clientTranscriptionText;
                btnAnalyzeTranscription.disabled = false;
                recordStatus.textContent = "Transcription complete. Click 'Analyze' to generate feedback.";
            } else {
                liveTranscription.textContent = "No speech detected. Please try speaking again.";
                liveTranscription.classList.add('placeholder-text');
                recordStatus.textContent = "No audio detected.";
            }
        } else {
            // Send recorded WAV to backend for speech-to-text and pace analysis
            if (audioSamples.length > 0) {
                uploadAudioAndAnalyze();
            } else {
                recordStatus.textContent = "No audio captured.";
            }
        }
    }

    // --- Audio encoding and upload ---
    async function uploadAudioAndAnalyze() {
        showLoader('Uploading and transcribing audio...');
        recordStatus.textContent = "Uploading audio file...";

        try {
            // Encode captured float samples to standard mono WAV
            const wavBlob = encodeWav(audioSamples, recordingSampleRate);
            
            const formData = new FormData();
            formData.append('audio', wavBlob, 'recording.wav');

            recordStatus.textContent = "Analyzing speech on server...";
            const response = await fetch('/api/analyze-audio', {
                method: 'POST',
                body: formData
            });

            if (response.status === 401) {
                window.location.href = '/login';
                return;
            }
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Server error during audio processing.');
            }

            const data = await response.json();
            
            // Set transcription in panel
            liveTranscription.textContent = data.input;
            liveTranscription.classList.remove('placeholder-text');
            
            displayResults(data);
            recordStatus.textContent = "Analysis complete!";
        } catch (error) {
            console.error(error);
            recordStatus.textContent = "Error occurred.";
            alert(`Voice analysis failed: ${error.message}`);
        } finally {
            hideLoader();
        }
    }

    // --- Waveform Canvas Visualizer ---
    function drawWaveform(analyser) {
        const ctx = waveformCanvas.getContext('2d');
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const width = waveformCanvas.width;
        const height = waveformCanvas.height;

        function draw() {
            if (!isRecording) {
                ctx.clearRect(0, 0, width, height);
                return;
            }

            requestAnimationFrame(draw);
            analyser.getByteTimeDomainData(dataArray);

            ctx.fillStyle = 'rgba(11, 15, 25, 0.4)';
            ctx.fillRect(0, 0, width, height);

            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(99, 102, 241, 0.7)'; // primary indigo color

            ctx.beginPath();
            const sliceWidth = width / bufferLength;
            let x = 0;

            for (let i = 0; i < bufferLength; i++) {
                const v = dataArray[i] / 128.0;
                const y = (v * height) / 2;

                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }

                x += sliceWidth;
            }

            ctx.lineTo(width, height / 2);
            ctx.stroke();
        }

        draw();
    }

    // --- Web Speech API client recognition initialization ---
    function initClientRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert('Your browser does not support Web Speech API. Falling back to Advanced Recording.');
            modeBackend.checked = true;
            return;
        }

        clientRecognizer = new SpeechRecognition();
        clientRecognizer.continuous = true;
        clientRecognizer.interimResults = true;
        clientRecognizer.lang = 'en-US';

        clientRecognizer.onresult = (event) => {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript + ' ';
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }

            clientTranscriptionText = finalTranscript;
            
            // Show real-time transcription update in panel
            liveTranscription.innerHTML = `<strong>${finalTranscript}</strong> <span style="opacity: 0.6;">${interimTranscript}</span>`;
        };

        clientRecognizer.onerror = (e) => {
            console.error("Speech Recognition Error:", e);
            if (e.error === 'no-speech') {
                recordStatus.textContent = "Listening... (no speech detected)";
            }
        };

        clientRecognizer.onend = () => {
            // Handle cleanup if user finished speaking
        };
    }

    // Client Transcription Analysis Trigger
    btnAnalyzeTranscription.addEventListener('click', async () => {
        const text = liveTranscription.textContent.trim();
        if (!text || text.startsWith("Transcription will appear")) {
            alert("No transcription text to analyze.");
            return;
        }

        showLoader("Analyzing transcription...");
        try {
            const response = await fetch('/api/analyze-text', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
            });

            if (response.status === 401) {
                window.location.href = '/login';
                return;
            }
            if (!response.ok) {
                throw new Error('Server returned an error.');
            }

            const data = await response.json();
            // Override input type to voice input since we generated this from live speech
            data.input_type = "Voice Input (Web Speech)";
            displayResults(data);
        } catch (error) {
            console.error(error);
            alert(`Analysis failed: ${error.message}`);
        } finally {
            hideLoader();
        }
    });

    // --- WAV Encoder Helpers (Pure JS) ---
    function floatTo16BitPCM(output, offset, input) {
        for (let i = 0; i < input.length; i++, offset += 2) {
            let s = Math.max(-1, Math.min(1, input[i]));
            output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        }
    }

    function writeString(view, offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }

    function encodeWav(samples, sampleRate) {
        const buffer = new ArrayBuffer(44 + samples.length * 2);
        const view = new DataView(buffer);

        writeString(view, 0, 'RIFF');
        view.setUint32(4, 36 + samples.length * 2, true);
        writeString(view, 8, 'WAVE');
        writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM Format
        view.setUint16(22, 1, true); // 1 Channel (Mono)
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true); // Byte rate
        view.setUint16(32, 2, true); // Block align
        view.setUint16(34, 16, true); // Bits per sample
        writeString(view, 36, 'data');
        view.setUint32(40, samples.length * 2, true);

        floatTo16BitPCM(view, 44, samples);
        return new Blob([view], { type: 'audio/wav' });
    }

    // --- Loading Overlay Helpers ---
    function showLoader(text = 'Analyzing...') {
        document.querySelector('#global-loader .loader-text').textContent = text;
        globalLoader.classList.add('active');
    }

    function hideLoader() {
        globalLoader.classList.remove('active');
    }

    // --- Results Panel Renderer ---
    function displayResults(data) {
        resultsPanel.classList.remove('hidden');
        
        // Scroll to results panel smoothly
        resultsPanel.scrollIntoView({ behavior: 'smooth' });

        // Update overall circular score chart
        const totalScore = data.total;
        circleOverall.setAttribute('stroke-dasharray', `${totalScore}, 100`);
        scoreOverallText.textContent = `${totalScore}%`;

        // Update scores
        scoreGrammar.textContent = `${data.grammar}/40`;
        scoreVocabulary.textContent = `${data.vocabulary}/30`;
        scoreClarity.textContent = `${data.clarity}/30`;

        // Update progress bars
        barGrammar.style.width = `${(data.grammar / 40) * 100}%`;
        barVocabulary.style.width = `${(data.vocabulary / 30) * 100}%`;
        barClarity.style.width = `${(data.clarity / 30) * 100}%`;

        // Set feedback descriptions based on performance
        if (data.grammar >= 35) {
            grammarStatus.textContent = "Outstanding spelling & grammar.";
            grammarStatus.className = "metric-info text-success";
        } else if (data.grammar >= 25) {
            grammarStatus.textContent = "Good, minor grammar edits suggested.";
            grammarStatus.className = "metric-info text-warning";
        } else {
            grammarStatus.textContent = "Spelling & grammar needs review.";
            grammarStatus.className = "metric-info text-danger";
        }

        if (data.vocabulary >= 25) {
            vocabStatus.textContent = "Excellent lexical variety.";
            vocabStatus.className = "metric-info text-success";
        } else if (data.vocabulary >= 15) {
            vocabStatus.textContent = "Satisfactory descriptive words.";
            vocabStatus.className = "metric-info text-warning";
        } else {
            vocabStatus.textContent = "Repetitive or limited vocabulary.";
            vocabStatus.className = "metric-info text-danger";
        }

        if (data.wpm > 0) {
            clarityStatus.textContent = `Pace: ${data.wpm} WPM (${data.pace_category})`;
            if (data.pace_category === "Ideal") {
                clarityStatus.className = "metric-info text-success";
            } else {
                clarityStatus.className = "metric-info text-warning";
            }
        } else {
            clarityStatus.textContent = "Pace: N/A (Written text)";
            clarityStatus.className = "metric-info text-muted";
        }

        // Render highlighted input text with grammar errors highlighted
        let highlightedText = data.input;
        // Sort errors in descending order of offset so editing doesn't affect offsets of prior errors
        const sortedErrors = [...data.errors].sort((a, b) => b.offset - a.offset);
        
        sortedErrors.forEach((err, index) => {
            const before = highlightedText.substring(0, err.offset);
            const errorWord = highlightedText.substring(err.offset, err.offset + err.length);
            const after = highlightedText.substring(err.offset + err.length);
            
            highlightedText = `${before}<span class="err-highlight" data-err-id="err-${index}">${errorWord}</span>${after}`;
        });
        highlightedInputBox.innerHTML = highlightedText || '<span style="color:var(--text-muted);">Empty text</span>';

        // Render detailed suggestions list
        suggestionsListBox.innerHTML = '';
        if (data.errors.length === 0) {
            suggestionsListBox.innerHTML = `
                <div style="text-align:center; padding: 30px; color: var(--text-secondary);">
                    <i class="fa-solid fa-circle-check" style="font-size: 32px; color: var(--clarity-color); margin-bottom:10px;"></i>
                    <p>No grammatical mistakes detected. Outstanding job!</p>
                </div>
            `;
        } else {
            data.errors.forEach((err, index) => {
                const replacementsHtml = err.replacements.map(rep => `
                    <span class="suggestion-replacement">${rep}</span>
                `).join(' ');
                
                const card = document.createElement('div');
                card.className = 'suggestion-card';
                card.id = `err-card-${index}`;
                card.innerHTML = `
                    <div>
                        <span class="suggestion-err-text">${err.error_text}</span>
                        <i class="fa-solid fa-arrow-right-long" style="margin-right:8px; color:var(--text-muted); font-size:12px;"></i>
                        ${replacementsHtml}
                    </div>
                    <div class="suggestion-msg">${err.message}</div>
                `;
                suggestionsListBox.appendChild(card);
            });
        }

        // Bind scroll highlights on hover
        const highlights = highlightedInputBox.querySelectorAll('.err-highlight');
        highlights.forEach(el => {
            el.addEventListener('click', () => {
                const errId = el.getAttribute('data-err-id').replace('err-', '');
                const targetCard = document.getElementById(`err-card-${errId}`);
                if (targetCard) {
                    targetCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    // Highlight the target card
                    targetCard.style.borderColor = 'var(--primary)';
                    targetCard.style.boxShadow = '0 0 10px rgba(99,102,241,0.2)';
                    setTimeout(() => {
                        targetCard.style.borderColor = 'var(--grammar-color)';
                        targetCard.style.boxShadow = 'none';
                    }, 1500);
                }
            });
        });

        // Set right sidebar statistics
        statWordCount.textContent = data.word_count;
        statUniqueWords.textContent = data.unique_words;
        statLexicalDiversity.textContent = `${Math.round(data.lexical_diversity * 100)}%`;
        
        if (data.wpm > 0) {
            statWpm.textContent = `${data.wpm} WPM`;
            statPaceCategory.textContent = data.pace_category;
            
            // Pace badge coloration
            statPaceCategory.className = 'stat-value badge';
            if (data.pace_category === "Ideal") {
                statPaceCategory.style.backgroundColor = 'var(--clarity-bg)';
                statPaceCategory.style.color = 'var(--clarity-color)';
                statPaceCategory.style.borderColor = 'var(--clarity-border)';
            } else {
                statPaceCategory.style.backgroundColor = 'var(--warning-bg)';
                statPaceCategory.style.color = 'var(--warning-color)';
                statPaceCategory.style.borderColor = 'var(--warning-border)';
            }
        } else {
            statWpm.textContent = 'N/A';
            statPaceCategory.textContent = 'N/A';
            statPaceCategory.className = 'stat-value badge';
            statPaceCategory.style.backgroundColor = 'rgba(255,255,255,0.05)';
            statPaceCategory.style.color = 'var(--text-muted)';
            statPaceCategory.style.borderColor = 'var(--card-border)';
        }

        // Suggested Revision Quote
        finalSuggestionText.textContent = `"${data.suggestion}"`;
    }

    // --- History Loading & UI Rendering ---
    async function loadHistory() {
        try {
            const response = await fetch('/api/history');
            if (response.status === 401) {
                window.location.href = '/login';
                return;
            }
            const data = await response.json();
            
            historyList.innerHTML = '';
            
            if (data.length === 0) {
                historyList.innerHTML = `
                    <tr class="empty-row">
                        <td colspan="8">No history available yet. Complete an assessment to see results here!</td>
                    </tr>
                `;
                return;
            }

            data.forEach((item) => {
                const tr = document.createElement('tr');
                
                // Formatted snippet
                const textSnippet = item.input.length > 40 ? item.input.substring(0, 40) + '...' : item.input;
                
                // Date formatting
                let dateStr = item.timestamp || 'N/A';
                
                tr.innerHTML = `
                    <td>${dateStr}</td>
                    <td><span class="badge" style="font-size:11px; padding:2px 8px;">${item.input_type}</span></td>
                    <td><span class="snippet" title="${item.input.replace(/"/g, '&quot;')}">${textSnippet}</span></td>
                    <td>${item.grammar}/40</td>
                    <td>${item.vocabulary}/30</td>
                    <td>${item.clarity}/30</td>
                    <td><strong>${item.total}%</strong></td>
                    <td class="action-cell">
                        <button class="btn-restore" title="View Assessment"><i class="fa-solid fa-eye"></i></button>
                    </td>
                `;

                // Add row click listener to restore result
                tr.addEventListener('click', (e) => {
                    // Check if clicked the eye button specifically or the row itself
                    displayResults(item);
                });

                historyList.appendChild(tr);
            });
        } catch (error) {
            console.error("Error loading history:", error);
        }
    }

    // --- Clear History Command ---
    btnClearHistory.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to clear all history records? This cannot be undone.')) {
            return;
        }

        try {
            const response = await fetch('/api/history', {
                method: 'DELETE'
            });

            if (response.ok) {
                loadHistory();
                resultsPanel.classList.add('hidden');
            } else if (response.status === 401) {
                window.location.href = '/login';
            } else {
                alert('Failed to clear history.');
            }
        } catch (e) {
            console.error("Error clearing history:", e);
        }
    });
});
