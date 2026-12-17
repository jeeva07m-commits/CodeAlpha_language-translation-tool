(() => {
  const HISTORY_STORAGE_KEY = 'linguabridge_history_v1';
  const MAX_HISTORY_ITEMS = 8;

  const elements = {
    sourceLang: document.getElementById('sourceLang'),
    targetLang: document.getElementById('targetLang'),
    swapBtn: document.getElementById('swapBtn'),
    sourceText: document.getElementById('sourceText'),
    translatedOutput: document.getElementById('translatedOutput'),
    charCount: document.getElementById('charCount'),
    clearBtn: document.getElementById('clearBtn'),
    copyBtn: document.getElementById('copyBtn'),
    copyBtnLabel: document.getElementById('copyBtnLabel'),
    speakSourceBtn: document.getElementById('speakSourceBtn'),
    speakTargetBtn: document.getElementById('speakTargetBtn'),
    speakTargetLabel: document.getElementById('speakTargetLabel'),
    translateBtn: document.getElementById('translateBtn'),
    translateBtnText: document.getElementById('translateBtnText'),
    btnSpinner: document.getElementById('btnSpinner'),
    autoTranslateToggle: document.getElementById('autoTranslateToggle'),
    settingsToggleBtn: document.getElementById('settingsToggleBtn'),
    providerPanel: document.getElementById('providerPanel'),
    providerSelect: document.getElementById('providerSelect'),
    apiKeyField: document.getElementById('apiKeyField'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    regionField: document.getElementById('regionField'),
    regionInput: document.getElementById('regionInput'),
    providerNote: document.getElementById('providerNote'),
    activeProviderLabel: document.getElementById('activeProviderLabel'),
    detectedBadge: document.getElementById('detectedBadge'),
    statusIndicator: document.getElementById('statusIndicator'),
    providerUsed: document.getElementById('providerUsed'),
    errorBanner: document.getElementById('errorBanner'),
    historyList: document.getElementById('historyList'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn')
  };

  const state = {
    languages: [],
    translatedText: '',
    detectedSourceLang: '',
    debounceTimer: null,
    activeRequestController: null,
    isSpeakingTarget: false,
    history: loadHistory()
  };

  const PROVIDER_META = {
    'google-free': {
      label: 'Google Translate',
      note: 'Uses Google Translate public endpoint with automatic MyMemory fallback so translations work immediately without setup.',
      needsKey: false,
      needsRegion: false
    },
    'google-cloud': {
      label: 'Google Cloud v2',
      note: 'Uses the official Google Cloud Translation API v2. Provide an API key here or via GOOGLE_TRANSLATE_API_KEY on the server.',
      needsKey: true,
      needsRegion: false
    },
    'microsoft': {
      label: 'Microsoft Translator',
      note: 'Uses the official Microsoft Translator Text API v3. Provide your Azure key & region here or via AZURE_TRANSLATOR_KEY / AZURE_TRANSLATOR_REGION.',
      needsKey: true,
      needsRegion: true
    }
  };

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getLanguageName(code) {
    const match = state.languages.find((l) => l.code === code);
    return match ? match.name : code;
  }

  function getSpeechCode(code) {
    const match = state.languages.find((l) => l.code === code);
    return match?.speechCode || code || 'en-US';
  }

  function populateLanguageSelectors(languages) {
    state.languages = languages;
    elements.sourceLang.innerHTML = '';
    elements.targetLang.innerHTML = '';

    for (const lang of languages) {
      const srcOpt = document.createElement('option');
      srcOpt.value = lang.code;
      srcOpt.textContent = lang.name;
      elements.sourceLang.appendChild(srcOpt);

      if (lang.code !== 'auto') {
        const tgtOpt = document.createElement('option');
        tgtOpt.value = lang.code;
        tgtOpt.textContent = lang.name;
        elements.targetLang.appendChild(tgtOpt);
      }
    }

    elements.sourceLang.value = 'auto';
    elements.targetLang.value = 'es';
    updateSwapButtonState();
  }

  function updateSwapButtonState() {
    const canSwap = elements.sourceLang.value !== 'auto' || Boolean(state.detectedSourceLang);
    elements.swapBtn.disabled = !canSwap;
  }

  function updateProviderUI() {
    const provider = elements.providerSelect.value;
    const meta = PROVIDER_META[provider] || PROVIDER_META['google-free'];
    elements.activeProviderLabel.textContent = meta.label;
    elements.providerNote.textContent = meta.note;
    elements.apiKeyField.hidden = !meta.needsKey;
    elements.regionField.hidden = !meta.needsRegion;
  }

  function showError(message) {
    elements.errorBanner.textContent = message;
    elements.errorBanner.hidden = false;
  }

  function clearError() {
    elements.errorBanner.textContent = '';
    elements.errorBanner.hidden = true;
  }

  function setLoading(isLoading) {
    elements.translateBtn.disabled = isLoading;
    elements.btnSpinner.hidden = !isLoading;
    elements.translateBtnText.textContent = isLoading ? 'Translating...' : 'Translate';
    if (isLoading) {
      elements.statusIndicator.textContent = 'Translating...';
    }
  }

  function updateControlsState() {
    const hasSource = elements.sourceText.value.trim().length > 0;
    const hasTarget = state.translatedText.trim().length > 0;
    const ttsAvailable = 'speechSynthesis' in window;

    elements.clearBtn.disabled = elements.sourceText.value.length === 0;
    elements.speakSourceBtn.disabled = !hasSource || !ttsAvailable;
    elements.speakTargetBtn.disabled = !hasTarget || !ttsAvailable;
    elements.copyBtn.disabled = !hasTarget;
    elements.charCount.textContent = `${elements.sourceText.value.length} / 5000`;
  }

  function setTranslationResult(result) {
    state.translatedText = result.translatedText || '';
    state.detectedSourceLang = result.detectedSourceLang || '';

    if (state.translatedText) {
      elements.translatedOutput.textContent = state.translatedText;
      elements.translatedOutput.classList.remove('is-placeholder');
    } else {
      elements.translatedOutput.textContent = 'Translation will appear here...';
      elements.translatedOutput.classList.add('is-placeholder');
    }

    if (elements.sourceLang.value === 'auto' && state.detectedSourceLang && state.detectedSourceLang !== 'auto') {
      elements.detectedBadge.textContent = `Detected: ${getLanguageName(state.detectedSourceLang)}`;
      elements.detectedBadge.hidden = false;
    } else {
      elements.detectedBadge.hidden = true;
    }

    elements.statusIndicator.textContent = 'Translated';
    elements.providerUsed.textContent = result.providerLabel ? `via ${result.providerLabel}` : '';
    updateSwapButtonState();
    updateControlsState();
  }

  function resetOutput() {
    state.translatedText = '';
    state.detectedSourceLang = '';
    elements.translatedOutput.textContent = 'Translation will appear here...';
    elements.translatedOutput.classList.add('is-placeholder');
    elements.detectedBadge.hidden = true;
    elements.statusIndicator.textContent = 'Ready';
    elements.providerUsed.textContent = '';
    updateSwapButtonState();
    updateControlsState();
  }

  function addToHistory(entry) {
    const duplicateIndex = state.history.findIndex(
      (item) =>
        item.sourceText === entry.sourceText &&
        item.sourceLang === entry.sourceLang &&
        item.targetLang === entry.targetLang
    );
    if (duplicateIndex !== -1) {
      state.history.splice(duplicateIndex, 1);
    }
    state.history.unshift(entry);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history.length = MAX_HISTORY_ITEMS;
    }
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    elements.historyList.innerHTML = '';
    elements.clearHistoryBtn.hidden = state.history.length === 0;

    if (state.history.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'Your recent translations will appear here.';
      elements.historyList.appendChild(empty);
      return;
    }

    for (const item of state.history) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';

      const texts = document.createElement('div');
      texts.className = 'history-texts';

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      meta.textContent = `${getLanguageName(item.resolvedSourceLang || item.sourceLang)} → ${getLanguageName(item.targetLang)}`;

      const pair = document.createElement('div');
      pair.className = 'history-pair';
      const srcSpan = document.createElement('strong');
      srcSpan.textContent = item.sourceText;
      const arrow = document.createTextNode(' — ');
      const tgtSpan = document.createElement('span');
      tgtSpan.textContent = item.translatedText;
      pair.append(srcSpan, arrow, tgtSpan);

      texts.append(meta, pair);
      btn.appendChild(texts);

      btn.addEventListener('click', () => {
        elements.sourceLang.value = item.sourceLang;
        elements.targetLang.value = item.targetLang;
        elements.sourceText.value = item.sourceText;
        setTranslationResult({
          translatedText: item.translatedText,
          detectedSourceLang: item.resolvedSourceLang,
          providerLabel: item.providerLabel || ''
        });
      });

      elements.historyList.appendChild(btn);
    }
  }

  async function translate({ saveToHistory = true } = {}) {
    const text = elements.sourceText.value;
    if (!text.trim()) {
      clearError();
      resetOutput();
      return;
    }

    if (state.activeRequestController) {
      state.activeRequestController.abort();
    }
    const controller = new AbortController();
    state.activeRequestController = controller;

    clearError();
    setLoading(true);

    const payload = {
      text,
      sourceLang: elements.sourceLang.value,
      targetLang: elements.targetLang.value,
      provider: elements.providerSelect.value
    };

    if (elements.apiKeyInput.value.trim()) {
      payload.apiKey = elements.apiKeyInput.value.trim();
    }
    if (elements.regionInput.value.trim()) {
      payload.region = elements.regionInput.value.trim();
    }

    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Translation failed (HTTP ${response.status}).`);
      }

      setTranslationResult(data);

      if (saveToHistory && data.translatedText) {
        addToHistory({
          sourceText: text.trim(),
          translatedText: data.translatedText,
          sourceLang: payload.sourceLang,
          resolvedSourceLang: data.detectedSourceLang || payload.sourceLang,
          targetLang: payload.targetLang,
          providerLabel: data.providerLabel
        });
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      elements.statusIndicator.textContent = 'Error';
      showError(err.message || 'Unable to reach translation service.');
    } finally {
      if (state.activeRequestController === controller) {
        state.activeRequestController = null;
        setLoading(false);
      }
    }
  }

  function scheduleAutoTranslate() {
    clearTimeout(state.debounceTimer);
    if (!elements.autoTranslateToggle.checked) return;
    if (!elements.sourceText.value.trim()) {
      resetOutput();
      return;
    }
    state.debounceTimer = setTimeout(() => {
      translate({ saveToHistory: false });
    }, 500);
  }

  function speakText(text, langCode, buttonEl, labelEl) {
    if (!('speechSynthesis' in window) || !text.trim()) return;

    const alreadySpeaking = window.speechSynthesis.speaking;
    window.speechSynthesis.cancel();
    if (alreadySpeaking && buttonEl.classList.contains('is-active')) {
      buttonEl.classList.remove('is-active');
      if (labelEl) labelEl.textContent = 'Listen';
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const speechCode = getSpeechCode(langCode);
    utterance.lang = speechCode;

    const voices = window.speechSynthesis.getVoices();
    const prefix = speechCode.split('-')[0].toLowerCase();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === speechCode.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    const resetBtn = () => {
      buttonEl.classList.remove('is-active');
      if (labelEl) labelEl.textContent = 'Listen';
    };

    utterance.onstart = () => {
      buttonEl.classList.add('is-active');
      if (labelEl) labelEl.textContent = 'Stop';
    };
    utterance.onend = resetBtn;
    utterance.onerror = resetBtn;

    window.speechSynthesis.speak(utterance);
  }

  async function copyTranslation() {
    if (!state.translatedText) return;
    try {
      await navigator.clipboard.writeText(state.translatedText);
    } catch {
      const temp = document.createElement('textarea');
      temp.value = state.translatedText;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      temp.remove();
    }

    elements.copyBtn.classList.add('is-copied');
    elements.copyBtnLabel.textContent = 'Copied!';
    setTimeout(() => {
      elements.copyBtn.classList.remove('is-copied');
      elements.copyBtnLabel.textContent = 'Copy';
    }, 1800);
  }

  function bindEvents() {
    elements.settingsToggleBtn.addEventListener('click', () => {
      const isHidden = elements.providerPanel.hidden;
      elements.providerPanel.hidden = !isHidden;
      elements.settingsToggleBtn.setAttribute('aria-expanded', String(isHidden));
    });

    elements.providerSelect.addEventListener('change', () => {
      updateProviderUI();
      if (elements.sourceText.value.trim()) {
        translate({ saveToHistory: false });
      }
    });

    elements.sourceText.addEventListener('input', () => {
      updateControlsState();
      clearError();
      scheduleAutoTranslate();
    });

    elements.sourceText.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        clearTimeout(state.debounceTimer);
        translate({ saveToHistory: true });
      }
    });

    elements.sourceLang.addEventListener('change', () => {
      updateSwapButtonState();
      if (elements.sourceText.value.trim()) {
        translate({ saveToHistory: false });
      }
    });

    elements.targetLang.addEventListener('change', () => {
      if (elements.sourceText.value.trim()) {
        translate({ saveToHistory: true });
      }
    });

    elements.swapBtn.addEventListener('click', () => {
      const currentSource = elements.sourceLang.value === 'auto'
        ? state.detectedSourceLang
        : elements.sourceLang.value;
      const currentTarget = elements.targetLang.value;

      if (!currentSource || currentSource === 'auto') return;

      elements.sourceLang.value = currentTarget;
      elements.targetLang.value = currentSource;

      if (state.translatedText.trim()) {
        elements.sourceText.value = state.translatedText;
      }

      updateSwapButtonState();
      updateControlsState();
      translate({ saveToHistory: false });
    });

    elements.clearBtn.addEventListener('click', () => {
      clearTimeout(state.debounceTimer);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      elements.sourceText.value = '';
      clearError();
      resetOutput();
      elements.sourceText.focus();
    });

    elements.translateBtn.addEventListener('click', () => {
      clearTimeout(state.debounceTimer);
      translate({ saveToHistory: true });
    });

    elements.copyBtn.addEventListener('click', copyTranslation);

    elements.speakSourceBtn.addEventListener('click', () => {
      const lang = elements.sourceLang.value === 'auto'
        ? state.detectedSourceLang || 'en'
        : elements.sourceLang.value;
      speakText(elements.sourceText.value, lang, elements.speakSourceBtn);
    });

    elements.speakTargetBtn.addEventListener('click', () => {
      speakText(
        state.translatedText,
        elements.targetLang.value,
        elements.speakTargetBtn,
        elements.speakTargetLabel
      );
    });

    document.querySelectorAll('.sample-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        elements.sourceText.value = pill.dataset.text || '';
        updateControlsState();
        translate({ saveToHistory: true });
      });
    });

    elements.clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      saveHistory();
      renderHistory();
    });
  }

  async function init() {
    updateProviderUI();
    renderHistory();
    bindEvents();

    try {
      const response = await fetch('/api/languages');
      const data = await response.json();
      if (Array.isArray(data.languages)) {
        populateLanguageSelectors(data.languages);
      }
    } catch {
      showError('Failed to load supported languages from the server.');
    }

    updateControlsState();
  }

  init();
})();
