const COMMENT_TAG = /\[\/?comment\s+[^\]]*\]/gi;
const CONTAINER_TAG = /\[(\/?)((?:style|b|i|u|s|del|align|font|color|size|url|left|right|center|justify))(?:[\s=][^\]]*)?\]/gi;

export function stripTextComments(text) {
  return String(text).replace(COMMENT_TAG, '');
}

// Keep semantic comments in source while editing their visible text. Comments at
// either edge remain anchored there; interior comments retain their text offset.
export function replaceTextContent(source, value) {
  const tags = [];
  let removed = 0;
  String(source).replace(COMMENT_TAG, (tag, index) => {
    tags.push({ tag, offset: index - removed }); removed += tag.length;
    return '';
  });
  const oldLength = stripTextComments(source).length;
  const next = String(value);
  let cursor = 0, result = '';
  for (const { tag, offset } of tags) {
    const position = Math.max(cursor, offset === oldLength && (oldLength > 0 || /^\[\//.test(tag)) ? next.length : Math.min(offset, next.length));
    result += next.slice(cursor, position) + tag;
    cursor = position;
  }
  return result + next.slice(cursor);
}

export function findTextContainerEnd(text, markerStart, start) {
  const stack = [];
  const scan = (match) => {
    const name = match[2].toLowerCase();
    if (!match[1]) stack.push({ name, original: match.index < markerStart });
    else {
      const index = stack.map(tag => tag.name).lastIndexOf(name);
      if (index >= 0) return stack.splice(index)[0];
    }
  };
  const regex = new RegExp(CONTAINER_TAG.source, 'gi');
  let match;
  while ((match = regex.exec(text)) && match.index < markerStart) scan(match);
  if (!stack.length) return -1;
  regex.lastIndex = start;
  while ((match = regex.exec(text))) {
    const closed = scan(match);
    if (closed?.original) return match.index;
  }
  return -1;
}
