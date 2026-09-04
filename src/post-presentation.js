export function loadedPost(context) {
  return context && (context.tid != null || context.pid != null) ? context : null;
}

export function postStatusText(context, label, hint) {
  if (!context) return { text: label + '：未设置', tooltip: '尚未打开' + hint + '，单击可打开帖子' };
  const subject = String(context.subject || '').trim();
  const name = Number(context.pid) > 0
    ? subject || 'tid=' + Number(context.tid || 0)
    : subject || context.threadSubject || '未命名主题';
  return { text: label + '：' + name, tooltip: context.originalUrl || name };
}

export function postDisplayName(context) {
  const post = loadedPost(context);
  if (!post) return '';
  const subject = String(post.subject || '').trim();
  if (Number(post.pid) > 0) return subject || '无标题';
  return subject || post.threadSubject || '未命名主题';
}

export function isTopicPost(context) {
  return Boolean(loadedPost(context) && context.pid != null && Number(context.pid) === 0);
}
