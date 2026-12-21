import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseWidget, lookup, example, apiExample, prompt, htmlExample, frameDocument, readJSON } from '../src/home/widgetKit.ts';
import { create, cleanLayout, factory } from '../src/home/model.ts';

test('widget examples and instructions stay in sync', () => {
  assert.equal(parseWidget(example).version,1);
  assert.equal(parseWidget(apiExample).api.minutes,30);
  for (const s of [example,apiExample,htmlExample]) assert.ok(prompt.includes(s));
  assert.equal(lookup('data.list.0.name',{list:[{name:'test'}]},new Date()),'test');
  assert.equal(lookup('data.constructor',{},new Date()),undefined);
});
test('JSON rejects invalid fields and privileged fetch destinations', () => {
  const s=JSON.parse(apiExample);
  for (const url of ['http://localhost/','file:///secret','https://api.github.com@evil.test/','https://api.github.com/user']) {
    assert.throws(()=>parseWidget(JSON.stringify({...s,api:{url,minutes:10}})));
  }
  assert.throws(()=>parseWidget(JSON.stringify({...s,script:'x'})));
  assert.throws(()=>parseWidget(JSON.stringify({...s,blocks:Array(17).fill({type:'text'})})));
});
test('saved code keeps approval locally, imports always lose permission', () => {
  const item=create('custom');
  item.data={text:htmlExample,apiAllowed:true,counts:[2]};
  const l={...factory(),items:[item]};
  assert.equal(cleanLayout(l).items[0].data.apiAllowed,true);
  assert.equal(cleanLayout(l,true).items[0].data.apiAllowed,false);
  assert.equal(cleanLayout(l,true).items[0].data.text,htmlExample);
  item.data.text='a'.repeat(12001);
  assert.equal(cleanLayout(l).items[0].data.apiAllowed,false);
});
test('HTML has isolated script permissions and supports external HTTPS APIs', () => {
  const src=readFileSync(new URL('../src/home/WidgetStudio.tsx',import.meta.url),'utf8');
  assert.match(src,/sandbox="allow-scripts"/);
  assert.doesNotMatch(src,/allow-same-origin|dangerouslySetInnerHTML|allow-top-navigation/);
  assert.match(frameDocument(htmlExample),/connect-src https:/);
});
test('JSON responses have a strict byte limit and use anonymous GET',async t=>{
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    return new Response('x'.repeat(262145),{headers:{'content-type':'application/json'}});
  });
  await assert.rejects(readJSON('https://api.github.com/repos/example/example',new AbortController().signal),/too large/);
});
