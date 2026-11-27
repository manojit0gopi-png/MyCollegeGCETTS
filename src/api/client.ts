const TOKEN_KEY = 'campuscare_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export async function uploadFiles(files: File[]) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return apiRequest<{ attachments: import('../types').AttachmentItem[] }>(
    '/api/uploads',
    {
      method: 'POST',
      body: formData,
    }
  );
}

export async function reportIssueWithoutMap(payload: {
  title: string;
  description: string;
  category?: import('../types').ComplaintCategory;
  priority?: import('../types').ComplaintPriority;
  location?: string;
  buildingName?: string;
  floor?: string;
  room?: string;
  isAnonymous?: boolean;
  isConfidential?: boolean;
  attachments?: import('../types').AttachmentItem[];
  aiAnalysis?: import('../types').AIAnalysis | null;
}) {
  return apiRequest<{
    issue: import('../types').Complaint;
    complaint: import('../types').Complaint;
  }>('/api/issues', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
