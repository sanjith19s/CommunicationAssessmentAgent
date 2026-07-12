import language_tool_python
import json
import os
import datetime

# Initialize language tool once
try:
    tool = language_tool_python.LanguageTool('en-US')
except Exception as e:
    print(f"Error initializing LanguageTool: {e}")
    # Fallback dummy tool
    class DummyTool:
        def check(self, text): return []
        def correct(self, text): return text
    tool = DummyTool()

def assess_text(text, input_type="Text Input", duration=None, username=None):
    """
    Analyzes input text for grammar, vocabulary richness, and clarity.
    Returns a dictionary of metrics, errors, and corrected text.
    """
    if not text or not text.strip():
        return {
            "username": username,
            "input": "",
            "input_type": input_type,
            "grammar": 0,
            "vocabulary": 0,
            "clarity": 0,
            "total": 0,
            "suggestion": "",
            "errors": [],
            "word_count": 0,
            "unique_words": 0,
            "lexical_diversity": 0.0,
            "wpm": 0,
            "pace_category": "N/A",
            "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }

    # 1. Grammar Assessment (Max: 40)
    try:
        errors = tool.check(text)
    except Exception as e:
        print(f"LanguageTool check failed: {e}")
        errors = []

    grammar_score = max(0, 40 - len(errors) * 5)

    grammar_errors = []
    for err in errors:
        grammar_errors.append({
            "message": err.message,
            "replacements": err.replacements[:3],  # limit to top 3 suggestions
            "offset": err.offset,
            "length": err.error_length,
            "error_text": text[err.offset : err.offset + err.error_length]
        })

    try:
        corrected = tool.correct(text)
    except Exception:
        corrected = text

    # 2. Vocabulary Assessment (Max: 30)
    words = [w.strip(".,!?;:()\"'").lower() for w in text.split() if w.strip()]
    word_count = len(words)
    unique_words = len(set(words))
    
    if word_count > 0:
        lexical_diversity = unique_words / word_count
        # Word count score: encourage descriptive text (max 15 points at 30+ words)
        word_count_score = min(15.0, word_count * 0.5)
        # Diversity score: encourage varied vocabulary (max 15 points)
        diversity_score = lexical_diversity * 15.0
        vocabulary_score = round(word_count_score + diversity_score)
    else:
        lexical_diversity = 0.0
        vocabulary_score = 0

    # 3. Clarity & Pace Assessment (Max: 30)
    wpm = 0
    pace_category = "N/A"
    
    if duration and duration > 0:
        wpm = round((word_count / duration) * 60)
        # Ideal speaking pace is between 110 and 150 WPM
        if 110 <= wpm <= 150:
            clarity_score = 30
            pace_category = "Ideal"
        elif wpm < 110:
            pace_category = "Too Slow"
            # Deduct points for being too slow, min 10
            clarity_score = max(10, 30 - int((110 - wpm) * 0.3))
        else:
            pace_category = "Too Fast"
            # Deduct points for being too fast, min 10
            clarity_score = max(10, 30 - int((wpm - 150) * 0.3))
    else:
        # Default for text input
        clarity_score = 30
        pace_category = "N/A"

    total = grammar_score + vocabulary_score + clarity_score

    result = {
        "username": username,
        "input": text,
        "input_type": input_type,
        "grammar": grammar_score,
        "vocabulary": vocabulary_score,
        "clarity": clarity_score,
        "total": total,
        "suggestion": corrected,
        "errors": grammar_errors,
        "word_count": word_count,
        "unique_words": unique_words,
        "lexical_diversity": round(lexical_diversity, 2),
        "wpm": wpm,
        "pace_category": pace_category,
        "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }

    save_result(result)
    return result

def save_result(result):
    """
    Saves the assessment result to data/results.json.
    """
    # Ensure data directory exists
    os.makedirs("data", exist_ok=True)
    
    filepath = "data/results.json"
    data = []
    
    if os.path.exists(filepath):
        try:
            with open(filepath, "r", encoding="utf-8") as file:
                data = json.load(file)
                if not isinstance(data, list):
                    data = []
        except Exception as e:
            print(f"Error loading results: {e}")
            data = []

    # Insert newest results at the beginning of the list
    data.insert(0, result)

    try:
        with open(filepath, "w", encoding="utf-8") as file:
            json.dump(data, file, indent=4, ensure_ascii=False)
    except Exception as e:
        print(f"Error saving results: {e}")