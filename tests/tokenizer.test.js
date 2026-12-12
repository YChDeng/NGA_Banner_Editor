const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let src=fs.readFileSync('src/tokenizer.js','utf8').replace(/export function /g,'function ').replace(/export const /g,'const ');src+='\nmodule.exports={tokenizeBbcode,resolveHighlightRanges,isBbcodeTagName};';const sandbox={module:{exports:{}}};vm.runInNewContext(src,sandbox);const {tokenizeBbcode,resolveHighlightRanges,isBbcodeTagName}=sandbox.module.exports;
test('tags style urls colors numbers entities unicode CRLF',()=>{const text='中文\r\n[style color #ffaa00 width 10px][url=https://x.test/a]&#123;[/url][/style]';const types=new Set(tokenizeBbcode(text).map(x=>x.type));for(const type of ['tag','attribute','color','number','url','entity'])assert.ok(types.has(type),type)});
test('code body blocks general highlighting',()=>{const text='[code]https://hidden #ffffff 12px[/code] https://shown';const ranges=tokenizeBbcode(text);const innerStart=text.indexOf('https://hidden');assert.equal(ranges.some(r=>r.start===innerStart&&r.type==='url'),false);assert.equal(ranges.some(r=>r.type==='url'&&text.slice(r.start,r.end).includes('shown')),true)});
test('resolved ranges never overlap',()=>{const text='[url=https://x.test]';const rs=resolveHighlightRanges(text.length,tokenizeBbcode(text));for(let i=1;i<rs.length;i++)assert.ok(rs[i-1].end<=rs[i].start)});

test('comment extensions are classified and code remains blocked',()=>{const text='[comment // $++目录][comment // $名称!文本][comment // $属性名!属性][comment // $#海报!图片 = https://x.test/a.png][code][comment // $++隐藏][/code]';const ranges=tokenizeBbcode(text);const parts=t=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));assert.ok(parts('commentMarker').includes('++'));assert.ok(parts('commentName').includes('目录'));assert.ok(parts('commentFeature').includes('!文本'));assert.ok(parts('commentFeature').includes('!属性'));assert.ok(parts('commentName').includes('海报'));assert.ok(parts('url').includes('https://x.test/a.png'));assert.equal(parts('commentName').includes('隐藏'),false)});
test('image library directives highlight their name and post URL',()=>{const text='[comment // $#图片素材库 = https://bbs.nga.cn/read.php?tid=47128398]';const ranges=tokenizeBbcode(text),parts=t=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));assert.ok(parts('commentName').includes('图片素材库'));assert.ok(parts('url').includes('https://bbs.nga.cn/read.php?tid=47128398'))});
test('ordinary comments never receive extension highlighting',()=>{const text='[comment // ++dir name!text #image!image = https://x.test/a.png]';const ranges=tokenizeBbcode(text),parts=t=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));assert.equal(parts('commentName').length,0);assert.equal(parts('commentFeature').length,0);assert.equal(parts('comment').join('|'),'++dir name!text #image!image = https://x.test/a.png');assert.equal(parts('url').length,1)});
test('suffix comment markers are classified',()=>{const text='[comment // $same++][comment // $same--]';const ranges=tokenizeBbcode(text);const markers=Array.from(ranges.filter(r=>r.type==='commentMarker').map(r=>text.slice(r.start,r.end)).filter(x=>x==='++'||x==='--'));assert.equal(markers.join(','),'++,--')});
test('NGA banner tags and style attributes highlight',()=>{
  const text='[randomblock][fixsize width 90 180 height 18 background #202020][style dybg 105%;50%;50%;-20%;0%;./mon_202607/10/a.webp filter-drop-shadow #11223344 1 2 3][/randomblock]';
  const ranges=tokenizeBbcode(text),slice=(t)=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));
  assert.ok(slice('tag').includes('randomblock'));
  assert.ok(slice('tag').includes('fixsize'));
  assert.ok(slice('attribute').includes('dybg'));
  assert.ok(slice('attribute').includes('filter-drop-shadow'));
  assert.ok(slice('attribute').includes('width'));
  assert.ok(slice('url').some(u=>u.includes('./mon_202607/10/a.webp')));
  assert.ok(slice('color').includes('#202020'));
  assert.ok(slice('color').includes('#11223344'));
});
test('img size suffix stays an img tag',()=>{
  const text='[img-50]https://x.test/a.png[/img]';
  const ranges=tokenizeBbcode(text),slice=(t)=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));
  assert.ok(slice('tag').includes('img'));
  assert.ok(slice('number').includes('-50'));
  assert.ok(slice('url').includes('https://x.test/a.png'));
});

test('list directives highlight both # names, the destination URL and title slot name',()=>{
  const text='[comment //$#list = bbs.nga.cn/read.php?pid=883861322]\n[comment //$#title_in_list = 具体介绍]\n[comment //$#new_in_list = head]';
  const ranges=tokenizeBbcode(text),slice=t=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));
  assert.ok(slice('commentMarker').includes('#'));
  assert.ok(slice('commentName').includes('list'));
  assert.ok(slice('commentName').includes('title_in_list'));
  assert.ok(slice('commentName').includes('new_in_list'));
  assert.ok(slice('commentName').includes('head'));
  assert.ok(slice('commentName').includes('具体介绍'));
  assert.ok(slice('url').includes('bbs.nga.cn/read.php?pid=883861322'));
});
test('unknown brackets are not BBCode tags',()=>{
  assert.equal(isBbcodeTagName('okok'),false);
  assert.equal(isBbcodeTagName('url'),true);
  assert.equal(isBbcodeTagName('img-50'),true);
  assert.equal(isBbcodeTagName('td20'),true);
  const text='[okok][b]x[/b]';
  const ranges=tokenizeBbcode(text);
  assert.equal(ranges.some(r=>r.type==='tag'&&text.slice(r.start,r.end)==='okok'),false);
  assert.deepEqual(ranges.filter(r=>r.type==='tag').map(r=>text.slice(r.start,r.end)).join(','),'b,b');
});
test('simple-mode hidden prefix is a marker, not part of the name',()=>{
  const text='[comment // $^悬停效果++]';
  const ranges=tokenizeBbcode(text),slice=(t)=>ranges.filter(r=>r.type===t).map(r=>text.slice(r.start,r.end));
  assert.ok(slice('commentMarker').includes('$'));
  assert.ok(slice('commentMarker').includes('^'));
  assert.ok(slice('commentMarker').includes('++'));
  assert.equal(slice('commentName').join('|'),'悬停效果');
});
test('Monaco themes color the tokenizer types and split light from dark',()=>{
  const adapter=fs.readFileSync('src/editor-adapter.js','utf8');
  for (const type of ['bracket','close','tag','attribute','value','comment','url','color','number','entity','commentMarker','commentName','commentFeature']) {
    assert.match(adapter,new RegExp("'bb-"+type+"'"));
  }
  assert.doesNotMatch(adapter,/bb-comment-marker/);
  const lightTag=adapter.match(/const light = \{[\s\S]*?'bb-tag': \{ foreground: '([0-9a-f]+)'/);
  const darkTag=adapter.match(/const dark = \{[\s\S]*?'bb-tag': \{ foreground: '([0-9a-f]+)'/);
  assert.ok(lightTag && darkTag);
  assert.notEqual(lightTag[1],darkTag[1],'dark theme must not reuse the light tag color');
});
function oldResolve(length,ranges){const priority={bracket:1,close:2,tag:2,attribute:3,value:1,url:5,color:5,number:4,entity:5,commentMarker:6,commentName:5,commentFeature:6};const accepted=[];for(const r of [...ranges].sort((a,b)=>(priority[b.type]||0)-(priority[a.type]||0)||a.start-b.start)){let fs=[{...r,start:Math.max(0,r.start),end:Math.min(length,r.end)}];for(const o of accepted)fs=fs.flatMap(f=>f.end<=o.start||f.start>=o.end?[f]:[...(f.start<o.start?[{...f,end:o.start}]:[]),...(f.end>o.end?[{...f,start:o.end}]:[])]);accepted.push(...fs)}return accepted.filter(r=>r.start<r.end).sort((a,b)=>a.start-b.start)}
test('sweep resolver preserves old randomized semantics',()=>{let seed=123456;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);const types=['value','tag','number','url','commentMarker'];for(let round=0;round<300;round++){const ranges=Array.from({length:Math.floor(rand()*20)},()=>{const start=Math.floor(rand()*40),end=start+1+Math.floor(rand()*15);return{start,end,type:types[Math.floor(rand()*types.length)]}});assert.deepEqual(JSON.parse(JSON.stringify(resolveHighlightRanges(50,ranges))),JSON.parse(JSON.stringify(oldResolve(50,ranges))))}});
test('dense 300 line highlighting stays practical',()=>{const text=Array(300).fill('[style color #ffffff width 10px][url=https://x.test]x[/url][/style]').join('\n');const start=performance.now(),tokens=tokenizeBbcode(text),resolved=resolveHighlightRanges(text.length,tokens),elapsed=performance.now()-start;assert.ok(tokens.length>1000&&resolved.length>1000);assert.ok(elapsed<100,`elapsed ${elapsed}ms`)});
