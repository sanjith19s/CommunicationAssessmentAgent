from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
from assessment import assess_text
from speech.audio_input import transcribe_audio_file
import os
import json

app = Flask(__name__)
# Cryptographically signed sessions key (static for simple local server persistent sessions)
app.secret_key = "comms_agent_secret_signing_key_19283"

# Ensure data directory exists
os.makedirs("data", exist_ok=True)
USERS_FILE = os.path.join("data", "users.json")
RESULTS_FILE = os.path.join("data", "results.json")

# --- Helper functions for user storage ---
def get_users():
    if not os.path.exists(USERS_FILE):
        # Create default users file with an admin account (password: admin123)
        default_users = {
            "admin": generate_password_hash("admin123")
        }
        save_users(default_users)
        return default_users
        
    try:
        with open(USERS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"Error reading users file: {e}")
        return {}

def save_users(users):
    try:
        with open(USERS_FILE, "w", encoding="utf-8") as f:
            json.dump(users, f, indent=4, ensure_ascii=False)
    except Exception as e:
        print(f"Error saving users file: {e}")

# --- Authentication decorator ---
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if "username" not in session:
            if request.path.startswith("/api/"):
                return jsonify({"error": "Unauthorized. Please log in."}), 401
            return redirect(url_for("login"))
        return f(*args, **kwargs)
    return decorated_function

# --- Authentication Routes ---
@app.route("/login")
def login():
    """
    Renders login and registration dashboard view.
    """
    if "username" in session:
        return redirect(url_for("home"))
    return render_template("login.html")

@app.route("/api/login", methods=["POST"])
def api_login():
    """
    API endpoint to authenticate users.
    Expects JSON: { "username": "...", "password": "..." }
    """
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    
    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400
        
    users = get_users()
    if username not in users or not check_password_hash(users[username], password):
        return jsonify({"error": "Invalid username or password."}), 401
        
    session["username"] = username
    return jsonify({"status": "success", "message": "Logged in successfully."})

@app.route("/api/register", methods=["POST"])
def api_register():
    """
    API endpoint to register new user accounts.
    Expects JSON: { "username": "...", "password": "..." }
    """
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    
    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400
        
    if len(password) < 4:
        return jsonify({"error": "Password must be at least 4 characters long."}), 400
        
    users = get_users()
    if username in users:
        return jsonify({"error": "Username is already taken."}), 400
        
    # Hash password and store user
    users[username] = generate_password_hash(password)
    save_users(users)
    
    # Auto-log in after registration
    session["username"] = username
    return jsonify({"status": "success", "message": "Registered successfully."})

@app.route("/logout")
def logout():
    """
    Logs user out by clearing the session.
    """
    session.pop("username", None)
    return redirect(url_for("login"))

# --- Main Dashboard Routes ---
@app.route("/")
@login_required
def home():
    """
    Renders the SPA dashboard (restricted to authenticated sessions).
    """
    return render_template("index.html", username=session["username"])

@app.route("/api/analyze-text", methods=["POST"])
@login_required
def analyze_text():
    """
    Analyzes text submitted by the logged-in user.
    """
    data = request.get_json() or {}
    text = data.get("text", "").strip()
    
    if not text:
        return jsonify({"error": "No text content provided."}), 400
        
    result = assess_text(text, input_type="Text Input", username=session["username"])
    return jsonify(result)

@app.route("/api/analyze-audio", methods=["POST"])
@login_required
def analyze_audio():
    """
    Transcribes and analyzes audio uploaded by the logged-in user.
    """
    if "audio" not in request.files:
        return jsonify({"error": "No audio file uploaded."}), 400
        
    audio_file = request.files["audio"]
    if audio_file.filename == "":
        return jsonify({"error": "Empty filename."}), 400

    temp_filename = f"temp_{session['username']}_upload.wav"
    temp_filepath = os.path.join("data", temp_filename)
    
    try:
        audio_file.save(temp_filepath)
        transcription, duration = transcribe_audio_file(temp_filepath)
        result = assess_text(transcription, input_type="Voice Input", duration=duration, username=session["username"])
        return jsonify(result)
        
    except Exception as e:
        print(f"Error processing audio upload for {session['username']}: {e}")
        return jsonify({"error": f"Failed to process audio: {str(e)}"}), 500
        
    finally:
        if os.path.exists(temp_filepath):
            try:
                os.remove(temp_filepath)
            except Exception as remove_err:
                print(f"Error cleaning up temp file: {remove_err}")

@app.route("/api/history", methods=["GET", "DELETE"])
@login_required
def history():
    """
    GET: Returns list of historical results belonging to the logged-in user.
    DELETE: Clears only the logged-in user's history logs.
    """
    username = session["username"]
    
    if request.method == "GET":
        if not os.path.exists(RESULTS_FILE):
            return jsonify([])
        try:
            with open(RESULTS_FILE, "r", encoding="utf-8") as file:
                data = json.load(file)
                if not isinstance(data, list):
                    return jsonify([])
                # Filter results by username
                user_data = [item for item in data if item.get("username") == username]
                return jsonify(user_data)
        except Exception as e:
            print(f"Error reading history for {username}: {e}")
            return jsonify([])
            
    elif request.method == "DELETE":
        try:
            if os.path.exists(RESULTS_FILE):
                with open(RESULTS_FILE, "r", encoding="utf-8") as file:
                    data = json.load(file)
                if not isinstance(data, list):
                    data = []
                # Keep other users' logs, remove this user's logs
                filtered_data = [item for item in data if item.get("username") != username]
            else:
                filtered_data = []
                
            with open(RESULTS_FILE, "w", encoding="utf-8") as file:
                json.dump(filtered_data, file, indent=4, ensure_ascii=False)
            return jsonify({"status": "success", "message": "History cleared successfully."})
        except Exception as e:
            print(f"Error clearing history for {username}: {e}")
            return jsonify({"error": "Failed to clear history."}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5050)