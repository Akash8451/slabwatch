const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

const DEFAULT_USER_ID = 'demo-user';

export function isApiConfigured() {
  return Boolean(API_BASE_URL && !API_BASE_URL.includes('YOUR_API_ID'));
}

async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error(
      'Missing VITE_API_BASE_URL. Set it in frontend/.env to your deployed API endpoint.'
    );
  }

  const headers = {
    'X-User-Id': options.userId || DEFAULT_USER_ID,
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function fetchDashboard() {
  return request('/dashboard', { method: 'GET' });
}

export async function saveProfile(payload) {
  return request('/profile', {
    method: 'POST',
    body: {
      discom: payload.discom,
      sanctionedLoadKw: Number(payload.sanctionedLoadKw),
      cycleStartDay: Number(payload.cycleStartDay),
      cycleStartKwh: Number(payload.cycleStartKwh),
      alertEmail: (payload.alertEmail || '').trim(),
    },
  });
}

export async function getUploadUrl(contentType = 'image/jpeg') {
  return request('/upload-url', {
    method: 'POST',
    body: { contentType },
  });
}

export async function uploadFileToS3(uploadUrl, fileOrBlob, contentType = 'image/jpeg') {
  const response = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: fileOrBlob,
  });

  if (!response.ok) {
    throw new Error(`S3 upload failed (${response.status}). Please retry.`);
  }
}

export async function scanMeterByS3Key(s3Key, { previewOnly = false } = {}) {
  return request('/readings/scan', {
    method: 'POST',
    body: { s3Key, previewOnly },
  });
}

export async function confirmReading({ manualKwh, s3Key, ocrConfidence, ocrSource }) {
  return request('/readings/scan', {
    method: 'POST',
    body: {
      manualKwh: Number(manualKwh),
      s3Key,
      ocrConfidence,
      ocrSource,
    },
  });
}

export async function scanMeterManual(manualKwh) {
  return request('/readings/scan', {
    method: 'POST',
    body: { manualKwh: Number(manualKwh) },
  });
}
