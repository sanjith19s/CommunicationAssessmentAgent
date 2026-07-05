import speech_recognition as sr

r = sr.Recognizer()
r.energy_threshold = 300
r.dynamic_energy_threshold = True

print("Program Started")

try:
    with sr.Microphone(device_index=1) as source:
        print("Microphone Opened")
        print("Please wait...")

        r.adjust_for_ambient_noise(source, duration=3)

        print("Speak NOW!")

        audio = r.listen(source, timeout=10, phrase_time_limit=10)

    print("Recognizing...")

    text = r.recognize_google(audio, language="en-US")
    print("You said:", text)

except sr.UnknownValueError:
    print("Google could not understand the audio.")

except sr.RequestError as e:
    print("Google service error:", e)

except Exception as e:
    print(type(e).__name__, e)

print("Program Finished")