import speech_recognition as sr

def transcribe_audio_file(file_path):
    """
    Transcribes an audio file (WAV format) and returns (text, duration).
    """
    recognizer = sr.Recognizer()
    try:
        with sr.AudioFile(file_path) as source:
            duration = source.DURATION
            # Read the entire file
            audio = recognizer.record(source)
        
        text = recognizer.recognize_google(audio, language="en-US")
        return text, duration
    except sr.UnknownValueError:
        # Audio was detected but Google could not transcribe it (e.g. silence or noise)
        # Check duration anyway to see if there is any duration
        try:
            with sr.AudioFile(file_path) as source:
                return "No speech detected.", source.DURATION
        except:
            return "No speech detected.", 0.0
    except Exception as e:
        print(f"Transcription error: {e}")
        try:
            with sr.AudioFile(file_path) as source:
                return f"Error transcribing audio: {e}", source.DURATION
        except:
            return f"Error transcribing audio: {e}", 0.0

def speech_to_text():
    """
    Records from local microphone (primarily for command line diagnostics).
    """
    recognizer = sr.Recognizer()
    try:
        # Check if the requested device index is valid, otherwise use default
        import pyaudio
        p = pyaudio.PyAudio()
        device_index = 1
        try:
            device_count = p.get_device_count()
            if device_count == 0:
                return "Error: No microphones found on the system."
            if device_index >= device_count:
                device_index = None  # Auto-select default
        except Exception:
            device_index = None
        finally:
            p.terminate()

        with sr.Microphone(device_index=device_index) as source:
            print("Speak now...")
            recognizer.adjust_for_ambient_noise(source, duration=2)
            audio = recognizer.listen(
                source,
                timeout=10,
                phrase_time_limit=10
            )

        print("Recognizing...")
        text = recognizer.recognize_google(
            audio,
            language="en-US"
        )
        return text

    except sr.UnknownValueError:
        return "No speech detected."
    except Exception as e:
        return f"Error: {e}"