// 同一页面内记住缺失的接口。刷新即可重新探测，配置了新接口也不会沿用旧状态。
const absent = new Set();
const unavailable = {
  cite_check: '核对引文需要连接史料库。当前可用「查词」核对站内原词。',
  ci_continue: '当前版本未接入 AI 续写。原稿已保留，可继续依谱填词。',
  studio: '当前版本未接入 AI 评阅，你的练习仍在。',
  reply: '当前版本未接入 AI 回笺，你的留言仍在。',
  share: '当前版本未接入 AI 拟文，可直接复制页面链接。',
};

export async function request(payload, {signal, endpoint = window.LIYU_AI_ENDPOINT || '/api/guide'} = {}) {
  if (!absent.has(endpoint)) {
    const response = await fetch(endpoint, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload), signal,
    });
    // 静态托管可能返回空的 404，也可能回送整页 HTML，两者都不是模型回答。
    const html = response.headers.get('content-type')?.includes('text/html');
    if ([404, 405].includes(response.status) || (response.ok && html)) {
      absent.add(endpoint);
    } else {
      const data = await response.json().catch(error => {
        if (!(error instanceof SyntaxError)) throw error;
        return null;
      });
      if (response.ok && data && typeof data === 'object' && !Array.isArray(data)) return data;
      // 模型无额度不等于整个站点没有后端；查词、小测等接口仍应照常请求。
      const message = typeof data?.error === 'string' ? data.error : '';
      const noModel = response.status === 402 || /模型服务返回 402|尚未配置模型服务/.test(message);
      if (!noModel || payload.action !== 'ask') {
        if (response.status === 429) throw new Error('请求较多，请稍后再试。');
        throw new Error(message || '梦客暂未返回有效内容，请稍后再试。');
      }
    }
  }

  if (!['ask', 'search', 'tutor', 'compare_poems', 'quiz'].includes(payload.action)) {
    throw Object.assign(new Error(unavailable[payload.action] || '此功能需要接入 AI 服务。'), { unavailable: true });
  }
  const { readFromSite } = await import('./local.js');
  return readFromSite(payload, await window.LiyuGuideReading.library());
}
