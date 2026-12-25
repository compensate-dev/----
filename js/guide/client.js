// 所有前端 AI 请求都经过这里：统一处理非 JSON 错误、网络中断与静态版降级。
const absent = new Set();
const fallbackActions = new Set(['ask', 'search', 'tutor', 'compare_poems', 'quiz']);
const unavailable = {
  cite_check: '核对引文需要连接史料库。当前可用「查词」核对站内原词。',
  ci_continue: '当前版本未接入 AI 续写。原稿已保留，可继续依谱填词。',
  studio: '当前版本未接入 AI 评阅，你的练习仍在。',
  reply: '当前版本未接入 AI 回笺，你的留言仍在。',
  share: '当前版本未接入 AI 拟文，可直接复制页面链接。',
};

// 降级时只使用随站点公开的词库、年表与教学标注，不冒充联网模型。
async function localFallback(payload, notice) {
  if (!fallbackActions.has(payload.action)) {
    throw Object.assign(new Error(unavailable[payload.action] || '此功能需要接入 AI 服务。'), {
      unavailable: true,
      fallback: true,
    });
  }
  const [{ readFromSite }, library] = await Promise.all([
    import('./local.js'),
    window.LiyuGuideReading.library(),
  ]);
  const data = await readFromSite(payload, library);
  return { ...data, local: true, notice };
}

const friendlyStatus = (status, message) => {
  if (status === 429) return '请求较多，请稍后再试。';
  if (status === 402 || /模型服务返回 402/.test(message)) return '模型服务额度不足，请稍后再试。';
  if (/尚未配置模型服务/.test(message)) return '当前部署尚未配置模型服务，请稍后再试。';
  if ([401, 403].includes(status) || /模型服务返回 (401|403)/.test(message)) {
    return '模型服务鉴权未通过，请检查云端服务端配置。';
  }
  if (/模型服务返回 429/.test(message)) return '模型服务当前繁忙，请稍后再试。';
  if (status >= 500) return '梦客暂时走神了，请稍后再试。';
  return message || '梦客暂未返回有效内容，请稍后再试。';
};

export async function request(payload, { signal, endpoint = window.LIYU_AI_ENDPOINT || '/api/guide' } = {}) {
  if (!absent.has(endpoint)) {
    let response;
    let text = '';
    let type = '';
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      type = response.headers.get('content-type') || '';
      // 只读一次正文；空响应、HTML 错误页和截断 JSON 都不能直接 response.json()。
      text = await response.text();
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (fallbackActions.has(payload.action)) {
        absent.add(endpoint);
        return localFallback(payload, '暂时无法连接 AI 服务，当前显示站内导读。');
      }
      throw new Error('暂时无法连接服务，请稍后再试。');
    }

    let data = null;
    if (text.trim() && !type.includes('text/html')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
      } catch {
        data = null;
      }
    }

    if (response.ok && data && !type.includes('text/html')) return data;

    const unavailableEndpoint = [404, 405].includes(response.status)
      || type.includes('text/html')
      || (response.ok && !data);
    if (unavailableEndpoint) {
      absent.add(endpoint);
      return localFallback(payload, '当前为静态展示版，显示的是站内导读。');
    }

    const message = typeof data?.error === 'string' ? data.error : '';
    const modelDown = response.status === 402 || /模型服务返回 402|尚未配置模型服务/.test(message);
    if (modelDown && fallbackActions.has(payload.action)) {
      return localFallback(
        payload,
        response.status === 402 || /模型服务返回 402/.test(message)
          ? '模型服务额度不足，当前显示站内导读。'
          : '当前尚未配置模型服务，显示的是站内导读。',
      );
    }
    throw Object.assign(new Error(friendlyStatus(response.status, message)), {
      status: response.status,
    });
  }

  return localFallback(payload, '当前为静态展示版，显示的是站内导读。');
}
