import language_tool_python

tool = language_tool_python.LanguageTool("en-US")


def assess_text(text):

    errors = tool.check(text)

    grammar_score = max(0, 40 - len(errors) * 5)

    words = text.split()

    vocabulary_score = min(30, len(set(words)))

    clarity_score = 30

    total = grammar_score + vocabulary_score + clarity_score

    corrected = tool.correct(text)

    return {
        "input": text,
        "input_type": "Text Input",
        "grammar": grammar_score,
        "vocabulary": vocabulary_score,
        "clarity": clarity_score,
        "total": total,
        "suggestion": corrected
    }