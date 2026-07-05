from flask import Flask, render_template, request, jsonify
from assessment import assess_text
from speech.audio_input import transcribe_audio_file
import os
import json

app = Flask(__name__)

# Ensure data directory exists
os.makedirs("data", exist_ok=True)

@app.route("/")
def home():
    """
    Renders the Single Page Application dashboard.
    """
    return render_template("index.html")

@app.route("/api/analyze-text", methods=["POST"])
def analyze_text():
    """
    Analyzes submitted text.
    Expects JSON: { "text": "..." }
    """
    data = request.get_json() or {}
    text = data.get("text", "").strip()
    
    if not text:
        return jsonify({"error": "No text content provided."}), 400
        
    result = assess_text(text, input_type="Text Input")
    return jsonify(result)

@app.route("/api/analyze-audio", methods=["POST"])
def analyze_audio():
    """
    Transcribes and analyzes uploaded audio.
    Expects multipart/form-data with a 'audio' file field.
    """
    if "audio" not in request.files:
        return jsonify({"error": "No audio file uploaded."}), 400
        
    audio_file = request.files["audio"]
    if audio_file.filename == "":
        return jsonify({"error": "Empty filename."}), 400

    # Define temporary file path
    temp_filename = "temp_upload.wav"
    temp_filepath = os.path.join("data", temp_filename)
    
    try:
        # Save file to temp path
        audio_file.save(temp_filepath)
        
        # Transcribe audio file and get duration
        transcription, duration = transcribe_audio_file(temp_filepath)
        
        # Assess the transcribed text
        result = assess_text(transcription, input_type="Voice Input", duration=duration)
        
        return jsonify(result)
        
    except Exception as e:
        print(f"Error processing audio upload: {e}")
        return jsonify({"error": f"Failed to process audio: {str(e)}"}), 500
        
    finally:
        # Safely clean up the temp file
        if os.path.exists(temp_filepath):
            try:
                os.remove(temp_filepath)
            except Exception as remove_err:
                print(f"Error cleaning up temp file: {remove_err}")

@app.route("/api/history", methods=["GET", "DELETE"])
def history():
    """
    GET: Returns list of historical results from results.json.
    DELETE: Clears all historical results.
    """
    filepath = os.path.join("data", "results.json")
    
    if request.method == "GET":
        if not os.path.exists(filepath):
            return jsonify([])
        try:
            with open(filepath, "r", encoding="utf-8") as file:
                data = json.load(file)
                if not isinstance(data, list):
                    data = []
                return jsonify(data)
        except Exception as e:
            print(f"Error reading history: {e}")
            return jsonify([])
            
    elif request.method == "DELETE":
        try:
            with open(filepath, "w", encoding="utf-8") as file:
                json.dump([], file, indent=4)
            return jsonify({"status": "success", "message": "History cleared successfully."})
        except Exception as e:
            print(f"Error clearing history: {e}")
            return jsonify({"error": "Failed to clear history."}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5050)
    # Test GitHub Update
    