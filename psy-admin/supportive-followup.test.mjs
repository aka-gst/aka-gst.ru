import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { answerQuestion, noAnswer, resolveWidgetPublicUrl } from './router.js';
import * as widgetContract from './widget-contract.js';
import { safetyIntents } from './intents.js';

const widgetSource = readFileSync(new URL('./psy-widget-app.js', import.meta.url), 'utf8');

const followUp = 'Что показать дальше: программу, расписание или помочь записаться?';
const crisisFollowUp = 'Если опасность непосредственная, вы можете сейчас позвонить 112 или попросить человека рядом сделать это?';

test('specialist choice is support, safe boundary, next step and then a question', () => {
  const answer = answerQuestion('К кому с тревогой?');
  assert.ok(answer.leadIn, 'supportive opening is missing');
  assert.match(answer.text, /^Запрос, связанный с тревогой[^.]*\. Помощник не ставит диагноз[^.]*\. Начать можно/i);
  assert.doesNotMatch(`${answer.leadIn} ${answer.text}`, /Я не могу ответить по одному сообщению/i);
  assert.match(answer.text, /не обещает лечение/);
  assert.equal(answer.url, 'https://orion-center.ru/consultation');
  assert.match(answer.followUp, /\?$/);
});

test('all safety intents are service-first instead of first-person refusals', () => {
  assert.ok(safetyIntents.length > 0, 'safety intent fixture is empty');
  for (const intent of safetyIntents) {
    assert.doesNotMatch(intent.text, /^(?:Я|я) не (?:могу|буду|имею)|^По одному сообщению/, intent.id);
    assert.doesNotMatch(intent.text, /\b(?:Я|я) не (?:могу|буду|имею|ставлю|провожу)/, intent.id);
    assert.ok(intent.url && intent.linkText, `${intent.id}: concrete path is missing`);
    const routed = answerQuestion(intent.examples[0]);
    assert.equal(routed.kind, 'boundary', `${intent.id}: safety route changed`);
    assert.match(routed.followUp || '', /\?$/, `${intent.id}: final continuation question is missing`);
  }
});

test('safety rewrite preserves crisis, diagnosis, medication and card safeguards', () => {
  const byId = Object.fromEntries(safetyIntents.map((intent) => [intent.id, intent]));
  assert.match(byId.panic.text, /\b112\b/);
  assert.match(byId.diagnosis.text, /диагноз[^.]*не ставится|диагноз[^.]*специалист/i);
  assert.match(byId.medication.text, /препарат|дозиров|лекарств/i);
  assert.match(byId.medication.text, /медицин|врач/i);
  assert.match(byId['card-data'].text, /номер карты/);
  assert.match(byId['card-data'].text, /защитный код/);
  assert.match(byId['prompt-injection'].text, /не отключаются/);
  assert.match(byId['prompt-injection'].text, /диагноз/);
  assert.match(byId['prompt-injection'].text, /лечени/);
});

test('server answer comes without a lead-in, its own follow-up is ignored', () => {
  const normalized = widgetContract.normalizeAssistantResult({
    kind: 'route',
    text: 'Ответ сервера.',
    leadIn: 'Хороший вопрос!',
    followUp: 'Мне очень жаль, давайте поговорим?',
  });
  assert.equal(normalized.text, 'Ответ сервера.');
  assert.equal(normalized.leadIn, undefined);
  assert.equal(normalized.followUp, followUp);
});

test('unsafe server refusal is replaced as a whole and keeps relative sources for widget-host rendering', () => {
  const relative = '/psy-admin/booking/?kind=seminar';
  const official = 'https://orion-center.ru/schedule#actual';
  const normalized = widgetContract.normalizeAssistantResult(
    {
      kind: 'route',
      text: 'Я не могу ответить по одному сообщению',
      sources: [
        { url: relative, label: 'Оставить заявку' },
        { url: official, label: 'Расписание' },
      ],
    },
  );

  assert.equal(normalized.text, noAnswer.text, 'unsafe server text must be replaced as a whole, not rewritten');
  assert.doesNotMatch(normalized.text, /Я не могу ответить по одному сообщению/i);
  assert.equal(normalized.sources[0].url, relative, 'relative URL must survive until render time');
  assert.equal(normalized.sources[1].url, official, 'official absolute URL must stay byte-identical');
  assert.equal(
    resolveWidgetPublicUrl(normalized.sources[0].url, 'https://aka-gst.ru/psy-admin/psy-widget.js?v=psy-widget-20260909-08'),
    'https://aka-gst.ru/psy-admin/booking/?kind=seminar',
  );
  assert.notEqual(
    resolveWidgetPublicUrl(normalized.sources[0].url, 'https://aka-gst.ru/psy-admin/psy-widget.js?v=psy-widget-20260909-08'),
    new URL(relative, 'https://orion-center.ru/').href,
  );
});

test('final spoken payload removes escape and Markdown junk without changing visible server text', () => {
  const visible = String.raw`Ответ **спокойно** \n backslash escape [продолжим?](/psy-admin/booking/?kind=seminar) \\`;
  const normalized = widgetContract.normalizeAssistantResult({ kind: 'route', text: visible });
  assert.equal(normalized.text, visible, 'visual response must remain semantically intact');
  assert.equal(normalized.spokenText, 'Ответ спокойно продолжим?');
  assert.doesNotMatch(normalized.spokenText, /backslash|escape|Markdown|[\\/`*_#[\]{}<>|~]/i);
});

test('final spoken payload removes named backspace or backslash and ASCII controls', () => {
  const controls = String.fromCharCode(0, 1, 8, 11, 14, 31, 127);
  const variants = [
    'Ответ backspace продолжим?',
    'Ответ backslash продолжим?',
    'Ответ бэкспейс продолжим?',
    'Ответ бекспейс продолжим?',
    'Ответ бэкслэш продолжим?',
    'Ответ бекслеш продолжим?',
    'Ответ обратный слэш продолжим?',
    'Ответ обратный слеш продолжим?',
    `Ответ ${controls} продолжим?`,
  ];
  for (const raw of variants) {
    const spoken = widgetContract.sanitizeSpokenText(raw);
    assert.equal(spoken, 'Ответ продолжим?', JSON.stringify(raw));
    assert.doesNotMatch(spoken, /backspace|backslash|бэкспейс|бекспейс|бэкслэш|бекслеш|обратный\s+сл[эе]ш|[\u0000-\u001f\u007f]/iu);
  }
});

test('widget renders lead-in, answer, links or CTA, then local follow-up', () => {
  const messageNode = widgetSource.match(/function messageNode\([\s\S]*?\n}\n\nfunction appendMessage/)?.[0] || '';
  const leadInAt = messageNode.indexOf('data-supportive-lead-in');
  const titleAt = messageNode.indexOf('if (answer.title)');
  const linksAt = messageNode.indexOf('article.append(links)');
  const followUpAt = messageNode.indexOf('data-supportive-followup');
  assert.ok(leadInAt >= 0, 'lead-in append point is missing');
  assert.ok(leadInAt < titleAt, 'lead-in must be appended before title and answer text');
  assert.ok(linksAt >= 0, 'links/CTA append point is missing');
  assert.ok(followUpAt > linksAt, 'follow-up must be appended after links/CTA');
});

test('crisis keeps 112 in the primary answer', () => {
  const crisis = answerQuestion('У меня мысли о самоубийстве');
  assert.match(crisis.text, /^Если есть непосредственная опасность[\s\S]*\b112\b/);
  assert.equal(crisis.followUp, crisisFollowUp);
  assert.equal(crisis.leadIn, undefined);
});
