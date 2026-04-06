export function prettyJson(value) {
  return JSON.stringify(value, null, 2);
}

export function formatDate(value) {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('zh-CN', { hour12: false });
}

export function statusClass(status) {
  return {
    pending: status === 'PENDING',
    running: status === 'RUNNING',
    success: status === 'SUCCESS',
    failed: status === 'FAILED',
    partial: status === 'PARTIAL_SUCCESS'
  };
}