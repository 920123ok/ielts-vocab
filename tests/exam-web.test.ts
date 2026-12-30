// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mark } from '../src/exam/answers';
import { grabber, isGrabbed, picked, readTest, unpack } from '../src/exam/web';

const fixture = (name: string) => readFileSync(`e2e/fixtures/${name}`, 'utf8');
const page = { u: 'https://ieltsonlinetests.com/fake-reading?mode=practice', t: 'Made-up Reading Test | Some Site', h: fixture('site.html'), k: fixture('site-key.html') };

describe('從考題網站帶進來', () => {
  const found = readTest(page)!;
  it('分出每個 Part 的文章和題目', () => {
    expect(found).toMatchObject({ url: 'https://ieltsonlinetests.com/fake-reading', title: 'Made-up Reading Test', test: { section: 'reading' } });
    expect(found.test.parts).toHaveLength(2);
    expect(found.test.parts[0]!.text).toContain('race <strong>paper</strong> boats');
    expect(found.test.parts[0]!.ask).toContain('<option>NOT GIVEN</option>');
    expect(found.test.parts[1]!.ask).toContain('type="checkbox" name="web-4" data-n="4" data-m="5" value="C"');
    expect(found.test.parts[1]!.ask).not.toContain('Listen from here');
  });
  it('聽力記下音檔的網址，閱讀沒有', () => {
    expect(found.test.audio).toBeUndefined();
    const { test } = readTest({ ...page, h: '<audio><source src="/a b.mp3"></audio><section class="test-panel"><input type="text" data-num="1"></section>' })!;
    expect(test).toMatchObject({ section: 'listening', audio: 'https://ieltsonlinetests.com/a%20b.mp3' });
  });
  it('網頁帶來的程式全部拿掉', () => {
    const all = JSON.stringify(found.test);
    expect(all).not.toMatch(/script|onerror|onclick|hacked|alert/);
    const nasty = readTest({ ...page, h: '<section class="test-panel"><svg onload=x></svg><iframe src=x></iframe><a href="javascript:x">y</a><input type="text" data-num="1"><p title="&quot;><img src=x onerror=x>">&lt;img src=x onerror=x&gt;</p><img src="javascript:x"><img src="http://x.y/z.png"></section>' })!;
    const box = document.createElement('div');
    box.innerHTML = nasty.test.parts[0]!.ask;
    expect([...box.querySelectorAll('*')].map(({ tagName }) => tagName).sort()).toEqual(['INPUT', 'P']);
    expect(box.querySelector('p')!.attributes).toHaveLength(0);
  });
  it('解答：逗號是幾種寫法，選兩個的不拘順序', () => {
    const { key } = found.test;
    expect(key.slice(0, 6)).toEqual(['FALSE', 'spring / the spring', 'B', 'A / C', 'A / C', '']);
    expect(mark(['false', 'The spring', 'A', 'C', 'A'], key.slice(0, 5), {})).toEqual([true, true, false, true, true]);
    expect(mark(['', '', '', 'A', 'B'], key.slice(0, 5), {}).slice(3)).toEqual([true, false]);
  });
  it('數字裡的逗號不拆；同一題要選兩個的存在一格', () => {
    const { test } = readTest({ ...page, k: '<li class="list-answer-item"><b class="number">1</b><b class="sys-answer">1,500</b></li><li class="list-answer-item"><b class="number">2</b><b class="sys-answer">B, D</b></li>' })!;
    expect(test.key.slice(0, 2)).toEqual(['1,500', 'B,D']);
    expect(picked(['B', 'D'], [2, 2])).toEqual({ 1: 'B,D' });
  });
  it('選滿了就不再收', () => {
    expect(picked(['A'], [4, 5])).toEqual({ 3: 'A', 4: '' });
    expect(picked(['A', 'B', 'C'], [4, 5])).toBeNull();
  });
  it('沒有考題的網頁和壞掉的內容都不收', async () => {
    expect(readTest({ ...page, h: '<p>hello</p>' })).toBeNull();
    expect(isGrabbed('#/read')).toBe(false);
    expect(await unpack('#take=abc')).toBeNull();
  });
  it('書籤是一段看得懂的程式', () => {
    const code = decodeURIComponent(grabber('https://example.com/app/').slice('javascript:'.length));
    expect(() => new Function(code)).not.toThrow();
    expect(code).toContain('"https://example.com/app/#take="');
  });
});
