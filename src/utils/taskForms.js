export function createDefaultTaskForm() {
  return {
    taskType: 'A3',
    prompt: '',
    rendererMode: 'template',
    mockOutput: '# mock-output\n\nmock renderer content',
    mockFailureMessage: 'forced renderer failure',
    interfaceInfo: {
      name: '',
      path: '',
      method: 'POST'
    },
    entry: {
      className: '',
      methodName: '',
      packageName: '',
      parameterCount: 1
    },
    enableMethodSourceQuery: false,
    methodSourceQuery: {
      fileHint: '',
      searchRootsText: 'src/main/java,src/test/java'
    },
    enableGitDiffQuery: false,
    gitDiffQuery: {
      repositoryPath: 'g:/api-test-agent-service/api-test-agent',
      diffRange: '',
      cached: false,
      maxCharacters: 20000,
      pathspecsText: 'src/main/java,src/test/java'
    }
  };
}

export function createDefaultMethodSourceForm() {
  return {
    className: '',
    methodName: '',
    packageName: '',
    parameterCount: 1,
    fileHint: '',
    searchRootsText: 'src/main/java,src/test/java'
  };
}

export function createDefaultGitDiffForm() {
  return {
    repositoryPath: 'g:/api-test-agent-service/api-test-agent',
    diffRange: '',
    cached: false,
    maxCharacters: 20000,
    pathspecsText: 'src/main/java,src/test/java'
  };
}

export function buildCreateTaskPayload(taskForm) {
  const payload = {
    taskType: taskForm.taskType,
    prompt: taskForm.prompt,
    chainData: {
      interface: {
        name: taskForm.interfaceInfo.name,
        path: taskForm.interfaceInfo.path,
        method: taskForm.interfaceInfo.method
      }
    },
    options: {
      rendererMode: taskForm.rendererMode
    }
  };

  if (taskForm.entry.className || taskForm.entry.methodName || taskForm.entry.packageName) {
    payload.chainData.entry = {
      class_name: taskForm.entry.className,
      method_name: taskForm.entry.methodName,
      package_name: taskForm.entry.packageName,
      parameter_count: normalizeNumber(taskForm.entry.parameterCount)
    };
  }

  if (taskForm.rendererMode === 'mock-model' && taskForm.mockOutput) {
    payload.options.mockOutput = taskForm.mockOutput;
  }

  if (taskForm.rendererMode === 'mock-failure' && taskForm.mockFailureMessage) {
    payload.options.mockFailureMessage = taskForm.mockFailureMessage;
  }

  if (taskForm.enableMethodSourceQuery) {
    payload.options.methodSourceQuery = {
      className: taskForm.entry.className,
      methodName: taskForm.entry.methodName,
      packageName: taskForm.entry.packageName,
      parameterCount: normalizeNumber(taskForm.entry.parameterCount),
      fileHint: taskForm.methodSourceQuery.fileHint,
      searchRoots: parseCommaList(taskForm.methodSourceQuery.searchRootsText)
    };
  }

  if (taskForm.enableGitDiffQuery) {
    payload.options.gitDiffQuery = buildGitDiffPayload(taskForm.gitDiffQuery);
  }

  return deepTrim(payload);
}

export function buildMethodSourcePayload(form) {
  return deepTrim({
    className: form.className,
    methodName: form.methodName,
    packageName: form.packageName,
    parameterCount: normalizeNumber(form.parameterCount),
    fileHint: form.fileHint,
    searchRoots: parseCommaList(form.searchRootsText)
  });
}

export function buildGitDiffPayload(form) {
  return deepTrim({
    repositoryPath: form.repositoryPath,
    diffRange: form.diffRange,
    cached: Boolean(form.cached),
    maxCharacters: normalizeNumber(form.maxCharacters) || 20000,
    pathspecs: parseCommaList(form.pathspecsText)
  });
}

function parseCommaList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : undefined;
}

function deepTrim(value) {
  if (Array.isArray(value)) {
    return value.map(deepTrim).filter((item) => item !== undefined);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).reduce((result, [key, item]) => {
      const nextValue = deepTrim(item);
      if (nextValue !== undefined) {
        result[key] = nextValue;
      }
      return result;
    }, {});
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  return value === null ? undefined : value;
}