# LinguaBridge — Language Translation Tool

A clean, responsive web application for translating text across 36 languages with automatic language detection, clipboard copy, text-to-speech playback, and translation history.

## Features

- **Source & Target Language Selection**: 36 supported languages plus automatic source language detection (`Detect Language`).
- **Multiple Translation APIs**:
  - **Google Translate (Standard)**: Works immediately out of the box with automatic MyMemory fallback.
  - **Google Cloud Translation API v2**: Optional official API key via UI or `GOOGLE_TRANSLATE_API_KEY`.
  - **Microsoft Translator API v3**: Optional Azure key & region via UI or `AZURE_TRANSLATOR_KEY` / `AZURE_TRANSLATOR_REGION`.
- **Usability Tools**:
  - One-click **Copy** button with visual confirmation.
  - **Text-to-Speech (Listen)** buttons on both source and translated text using the Web Speech API (`speechSynthesis`).
  - Language **Swap** button, character counter (`0 / 5000`), sample phrases, auto-translate toggle, and local translation history.

## Running Locally

```powershell
cd C:\Users\jeeva\.gemini\antigravity\scratch\language-translator
npm start
```

Then open `http://127.0.0.1:3000` in your browser.

## Running Tests

```powershell
npm test
```
