'use strict';

const LEVELS = Object.freeze({
  remove: 0,
  direct: 9,
  first: 8,
  app: 7,
  normal: 1,
});
const FEATURED = Object.freeze({ add: 1, remove: 2, keep: 16 });
const RECOMMENDED = Object.freeze({ add: 4, remove: 8, keep: 32 });

function topicPinParams(settings) {
  const levelKey = String(settings && settings.level || '');
  const featuredKey = String(settings && settings.featured || '');
  const recommendedKey = String(settings && settings.recommended || '');
  if (!(levelKey in LEVELS)) throw new Error('请选择置顶方式');
  if (!(featuredKey in FEATURED)) throw new Error('请选择精华设置');
  if (!(recommendedKey in RECOMMENDED)) throw new Error('请选择推荐值设置');
  return {
    level: LEVELS[levelKey],
    opt: FEATURED[featuredKey] | RECOMMENDED[recommendedKey],
  };
}

module.exports = { topicPinParams };
