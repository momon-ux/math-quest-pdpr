import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {assignmentRoute, classroomLink, prepareImage} from '../assignment-records.mjs';

const window = {};
runInNewContext(readFileSync(new URL('../math-topics.js', import.meta.url), 'utf8'), {window});
const topics = window.MathBinaTopics;
assert.equal(topics.forYear(1).length, 7);
assert.equal(topics.forYear(1).includes('fractions'), false);
assert.equal(topics.forYear(3).includes('coords'), true);
assert.equal(topics.forYear(6).includes('probability'), true);
assert.equal(topics.forYear(7).length, 0);
assert.equal(topics.generate(1, 'probability', 'ms'), null);
for (let year = 1; year <= 6; year++) {
  for (const topic of topics.forYear(year)) {
    for (const language of ['ms', 'en']) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const question = topics.generate(year, topic, language);
        assert.equal(question.year, year);
        assert.equal(question.topic, topic);
        assert.equal(new Set(question.opts).size, 3);
        assert.ok(question.opts[question.ans]);
      }
    }
  }
}

const validUrl = new URL('https://example.com/tugasan.html?guru=teacher&' +
  'tugasan=-0123456789abcdefghi');
assert.deepEqual(assignmentRoute(validUrl), {owner:'teacher', id:'-0123456789abcdefghi'});
validUrl.searchParams.set('guru', 'teacher/other');
assert.equal(assignmentRoute(validUrl), null);
assert.equal(classroomLink('https://classroom.google.com/c/example'), 'https://classroom.google.com/c/example');
assert.equal(classroomLink('https://classroom.google.com.example.net/c/example'), '');
assert.equal(classroomLink('javascript:alert(1)'), '');
await assert.rejects(prepareImage({type:'image/svg+xml',size:100}), /JPEG/);
await assert.rejects(prepareImage({type:'image/png',size:13*1024*1024}), /12 MB/);
console.log('Topik Tahun 1–6, pautan tugasan dan had gambar lulus.');
