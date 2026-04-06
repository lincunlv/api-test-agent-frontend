export function createAgentApi(baseUrl = '') {
  return {
    createTask(body) {
      return request(baseUrl, '/api/agent/tasks', {
        method: 'POST',
        body
      });
    },
    getTask(taskId) {
      return request(baseUrl, `/api/agent/tasks/${encodeURIComponent(taskId)}`);
    },
    getTaskArtifact(taskId, artifactName) {
      return request(baseUrl, `/api/agent/tasks/${encodeURIComponent(taskId)}/artifacts/${encodeURIComponent(artifactName)}`);
    },
    getMethodSource(body) {
      return request(baseUrl, '/api/agent/tools/get-method-source', {
        method: 'POST',
        body
      });
    },
    getGitDiff(body) {
      return request(baseUrl, '/api/agent/tools/get-git-diff', {
        method: 'POST',
        body
      });
    },
    getGitHistory(body) {
      return request(baseUrl, '/api/agent/tools/get-git-history', {
        method: 'POST',
        body
      });
    }
  };
}

async function request(baseUrl, path, options = {}) {
  const endpoint = resolveApiUrl(baseUrl, path);
  const headers = {
    'Content-Type': 'application/json'
  };

  if (options.headers) {
    Object.assign(headers, options.headers);
  }

  const response = await fetch(endpoint, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    if (payload && typeof payload === 'object') {
      throw new Error(payload.message || payload.code || '请求失败');
    }
    throw new Error(typeof payload === 'string' ? payload : '请求失败');
  }

  return payload;
}

function resolveApiUrl(baseUrl, path) {
  if (!baseUrl) {
    return path;
  }
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}