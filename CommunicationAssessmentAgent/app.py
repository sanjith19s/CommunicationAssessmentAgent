from flask import Flask, render_template, request
from assessment import assess_text
from speech.audio_input import speech_to_text

app = Flask(__name__)


@app.route("/", methods=["GET", "POST"])
def home():

    result = None

    if request.method == "POST":

        if "voice" in request.form:
            text = speech_to_text()
            input_type = "Voice Input"
        else:
            text = request.form.get("text", "")
            input_type = "Text Input"

        if not text:
            text = "No speech detected."

        if text.startswith("Error") or text.startswith("No speech"):

            result = {
                "input": text,
                "input_type": input_type,
                "grammar": 0,
                "vocabulary": 0,
                "clarity": 0,
                "total": 0,
                "suggestion": text,
            }

        else:

            result = assess_text(text)
            result["input"] = text
            result["input_type"] = input_type

    return render_template("index.html", result=result)


if __name__ == "__main__":
    app.run(debug=True)