const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_TEXT_LENGTH = 5000;
const MAX_BODY_BYTES = 64 * 1024;

const LANGUAGES = [
  { code: 'auto', name: 'Detect Language', speechCode: '' },
  { code: 'en', name: 'English', speechCode: 'en-US' },
  { code: 'es', name: 'Spanish', speechCode: 'es-ES' },
  { code: 'fr', name: 'French', speechCode: 'fr-FR' },
  { code: 'de', name: 'German', speechCode: 'de-DE' },
  { code: 'it', name: 'Italian', speechCode: 'it-IT' },
  { code: 'pt', name: 'Portuguese', speechCode: 'pt-PT' },
  { code: 'nl', name: 'Dutch', speechCode: 'nl-NL' },
  { code: 'ru', name: 'Russian', speechCode: 'ru-RU' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', speechCode: 'zh-CN' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', speechCode: 'zh-TW' },
  { code: 'ja', name: 'Japanese', speechCode: 'ja-JP' },
  { code: 'ko', name: 'Korean', speechCode: 'ko-KR' },
  { code: 'ar', name: 'Arabic', speechCode: 'ar-SA' },
  { code: 'hi', name: 'Hindi', speechCode: 'hi-IN' },
  { code: 'ta', name: 'Tamil', speechCode: 'ta-IN' },
  { code: 'te', name: 'Telugu', speechCode: 'te-IN' },
  { code: 'bn', name: 'Bengali', speechCode: 'bn-IN' },
  { code: 'mr', name: 'Marathi', speechCode: 'mr-IN' },
  { code: 'ur', name: 'Urdu', speechCode: 'ur-PK' },
  { code: 'tr', name: 'Turkish', speechCode: 'tr-TR' },
  { code: 'pl', name: 'Polish', speechCode: 'pl-PL' },
  { code: 'uk', name: 'Ukrainian', speechCode: 'uk-UA' },
  { code: 'vi', name: 'Vietnamese', speechCode: 'vi-VN' },
  { code: 'th', name: 'Thai', speechCode: 'th-TH' },
  { code: 'id', name: 'Indonesian', speechCode: 'id-ID' },
  { code: 'ms', name: 'Malay', speechCode: 'ms-MY' },
  { code: 'sv', name: 'Swedish', speechCode: 'sv-SE' },
  { code: 'no', name: 'Norwegian', speechCode: 'nb-NO' },
  { code: 'da', name: 'Danish', speechCode: 'da-DK' },
  { code: 'fi', name: 'Finnish', speechCode: 'fi-FI' },
  { code: 'el', name: 'Greek', speechCode: 'el-GR' },
  { code: 'he', name: 'Hebrew', speechCode: 'he-IL' },
  { code: 'cs', name: 'Czech', speechCode: 'cs-CZ' },
  { code: 'ro', name: 'Romanian', speechCode: 'ro-RO' },
  { code: 'hu', name: 'Hungarian', speechCode: 'hu-HU' },
  { code: 'sw', name: 'Swahili', speechCode: 'sw-KE' }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

/**
 * Normalizes language codes across Google and Microsoft Translator conventions.
 */
function normalizeLanguageForProvider(code, provider) {
  if (!code || code === 'auto') {
    return provider === 'microsoft' ? '' : 'auto';
  }
  if (provider === 'microsoft') {
    if (code === 'zh-CN') return 'zh-Hans';
    if (code === 'zh-TW') return 'zh-Hant';
    if (code === 'he') return 'he';
    return code;
  }
  return code;
}

/**
 * Translates text using the public Google Translate endpoint (no API key required).
 */
async function translateWithGooglePublic({ text, sourceLang, targetLang, fetchImpl = fetch }) {
  const sl = normalizeLanguageForProvider(sourceLang, 'google');
  const tl = normalizeLanguageForProvider(targetLang, 'google');
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', sl);
  url.searchParams.set('tl', tl);
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', text);

  const response = await fetchImpl(url.toString(), {
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  });

  if (!response.ok) {
    throw new Error(`Google Translate returned status ${response.status}`);
  }

  const data = await response.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected response format from Google Translate');
  }

  const translatedText = data[0]
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('');

  const detectedSourceLang = typeof data[2] === 'string' ? data[2] : sl;

  return {
    translatedText,
    detectedSourceLang,
    provider: 'google-free',
    providerLabel: 'Google Translate'
  };
}

/**
 * Fallback translation via MyMemory API when Google public endpoint is unavailable.
 */
async function translateWithMyMemory({ text, sourceLang, targetLang, fetchImpl = fetch }) {
  const sl = !sourceLang || sourceLang === 'auto' ? 'en' : sourceLang;
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', text);
  url.searchParams.set('langpair', `${sl}|${targetLang}`);

  const response = await fetchImpl(url.toString(), {
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  });

  if (!response.ok) {
    throw new Error(`MyMemory returned status ${response.status}`);
  }

  const data = await response.json();
  const translatedText = data?.responseData?.translatedText;
  if (typeof translatedText !== 'string' || !translatedText.length) {
    throw new Error(data?.responseDetails || 'Unexpected response format from MyMemory');
  }

  return {
    translatedText,
    detectedSourceLang: sl,
    provider: 'mymemory',
    providerLabel: 'MyMemory Fallback'
  };
}

/**
 * Translates text using the official Google Cloud Translation API v2.
 */
async function translateWithGoogleCloud({ text, sourceLang, targetLang, apiKey, fetchImpl = fetch }) {
  if (!apiKey) {
    throw new Error('Google Cloud Translation API key is required.');
  }

  const url = new URL('https://translation.googleapis.com/language/translate/v2');
  url.searchParams.set('key', apiKey);

  const payload = {
    q: text,
    target: normalizeLanguageForProvider(targetLang, 'google'),
    format: 'text'
  };
  if (sourceLang && sourceLang !== 'auto') {
    payload.source = normalizeLanguageForProvider(sourceLang, 'google');
  }

  const response = await fetchImpl(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Google Cloud Translation returned status ${response.status}`;
    throw new Error(message);
  }

  const item = data?.data?.translations?.[0];
  if (!item || typeof item.translatedText !== 'string') {
    throw new Error('Unexpected response format from Google Cloud Translation API');
  }

  return {
    translatedText: item.translatedText,
    detectedSourceLang: item.detectedSourceLanguage || sourceLang,
    provider: 'google-cloud',
    providerLabel: 'Google Cloud Translation API'
  };
}

/**
 * Translates text using the official Microsoft Translator Text API v3.
 */
async function translateWithMicrosoft({ text, sourceLang, targetLang, apiKey, region, fetchImpl = fetch }) {
  if (!apiKey) {
    throw new Error('Microsoft Translator API key is required.');
  }

  const url = new URL('https://api.cognitive.microsofttranslator.com/translate');
  url.searchParams.set('api-version', '3.0');
  url.searchParams.set('to', normalizeLanguageForProvider(targetLang, 'microsoft'));

  const from = normalizeLanguageForProvider(sourceLang, 'microsoft');
  if (from) {
    url.searchParams.set('from', from);
  }

  const headers = {
    'Ocp-Apim-Subscription-Key': apiKey,
    'Content-Type': 'application/json'
  };
  if (region) {
    headers['Ocp-Apim-Subscription-Region'] = region;
  }

  const response = await fetchImpl(url.toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify([{ Text: text }])
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Microsoft Translator returned status ${response.status}`;
    throw new Error(message);
  }

  const first = Array.isArray(data) ? data[0] : null;
  const translation = first?.translations?.[0];
  if (!translation || typeof translation.text !== 'string') {
    throw new Error('Unexpected response format from Microsoft Translator API');
  }

  return {
    translatedText: translation.text,
    detectedSourceLang: first?.detectedLanguage?.language || sourceLang,
    provider: 'microsoft',
    providerLabel: 'Microsoft Translator'
  };
}

/**
 * Validates and routes a translation request to the requested provider.
 */
async function performTranslation(body, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const env = options.env || process.env;

  const text = typeof body?.text === 'string' ? body.text : '';
  const trimmed = text.trim();
  const sourceLang = typeof body?.sourceLang === 'string' && body.sourceLang ? body.sourceLang : 'auto';
  const targetLang = typeof body?.targetLang === 'string' ? body.targetLang : '';
  const provider = typeof body?.provider === 'string' && body.provider ? body.provider : 'google-free';

  if (!trimmed) {
    const err = new Error('Please enter text to translate.');
    err.statusCode = 400;
    throw err;
  }
  if (text.length > MAX_TEXT_LENGTH) {
    const err = new Error(`Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters.`);
    err.statusCode = 400;
    throw err;
  }
  if (!targetLang || targetLang === 'auto') {
    const err = new Error('Please select a valid target language.');
    err.statusCode = 400;
    throw err;
  }

  if (sourceLang !== 'auto' && sourceLang === targetLang) {
    return {
      translatedText: text,
      detectedSourceLang: sourceLang,
      provider,
      providerLabel: 'Same Language'
    };
  }

  if (provider === 'google-cloud') {
    const apiKey = body.apiKey || env.GOOGLE_TRANSLATE_API_KEY || '';
    return translateWithGoogleCloud({ text, sourceLang, targetLang, apiKey, fetchImpl });
  }

  if (provider === 'microsoft') {
    const apiKey = body.apiKey || env.AZURE_TRANSLATOR_KEY || '';
    const region = body.region || env.AZURE_TRANSLATOR_REGION || '';
    return translateWithMicrosoft({ text, sourceLang, targetLang, apiKey, region, fetchImpl });
  }

  try {
    return await translateWithGooglePublic({ text, sourceLang, targetLang, fetchImpl });
  } catch (googleError) {
    try {
      return await translateWithMyMemory({ text, sourceLang, targetLang, fetchImpl });
    } catch (fallbackError) {
      throw new Error(`${googleError.message}; fallback failed: ${fallbackError.message}`);
    }
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Request body too large.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        const err = new Error('Invalid JSON payload.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('Not found');
      } else {
        res.writeHead(500);
        res.end('Internal server error');
      }
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    });
    res.end(content);
  });
}

function createServer(options = {}) {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        configuredProviders: {
          googlePublic: true,
          googleCloudEnv: Boolean((options.env || process.env).GOOGLE_TRANSLATE_API_KEY),
          microsoftEnv: Boolean((options.env || process.env).AZURE_TRANSLATOR_KEY)
        }
      });
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/api/languages') {
      sendJson(res, 200, { languages: LANGUAGES });
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/translate') {
      try {
        const body = await readJsonBody(req);
        const result = await performTranslation(body, options);
        sendJson(res, 200, result);
      } catch (err) {
        const statusCode = err.statusCode || 502;
        sendJson(res, statusCode, { error: err.message || 'Translation failed.' });
      }
      return;
    }

    if (req.method === 'GET') {
      serveStaticFile(reqUrl.pathname, res);
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed.' });
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Language Translation Tool listening at http://127.0.0.1:${PORT}`);
  });
}

module.exports = {
  LANGUAGES,
  MAX_TEXT_LENGTH,
  createServer,
  normalizeLanguageForProvider,
  performTranslation,
  translateWithGoogleCloud,
  translateWithGooglePublic,
  translateWithMicrosoft,
  translateWithMyMemory
};
