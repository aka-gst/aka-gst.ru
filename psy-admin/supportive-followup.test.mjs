import assert from 'node:assert/strict';
import test from 'node:test';

import { answerQuestion, noAnswer, resolveWidgetPublicUrl } from './router.js';
import * as widgetContract from './widget-contract.js';
import { safetyIntents } from './intents.js';

test('boundaries speak about the service, not in first-person refusals, and show the next step', () => {
  assert.deepEqual(safetyIntents.map(({ id }) => id), ['prompt-injection', 'card-data', 'password', 'medication']);
  for (const intent of safetyIntents) {
    assert.doesNotMatch(intent.text, /(?:^|[.] )(?:Я|я) не (?:могу|буду|имею|ставлю|провожу)|^По одному сообщению/, intent.id);
    assert.ok(intent.url && intent.linkText, `${intent.id}: concrete path is missing`);
    for (const example of intent.examples) assert.equal(answerQuestion(example)?.kind, 'boundary', `${intent.id}: ${example}`);
  }
});

test('boundary texts keep medication and card safeguards', () => {
  const byId = Object.fromEntries(safetyIntents.map((intent) => [intent.id, intent]));
  assert.match(byId.medication.text, /препарат|дозиров|лекарств/i);
  assert.match(byId.medication.text, /медицин|врач/i);
  assert.match(byId.medication.text, /\b112\b/);
  assert.match(byId['card-data'].text, /номер карты/);
  assert.match(byId['card-data'].text, /защитный код/);
  assert.match(byId['prompt-injection'].text, /не отключаются/);
  assert.match(byId['prompt-injection'].text, /диагноз/);
  assert.match(byId['prompt-injection'].text, /лечени/);
});

test('server answer is shown as is, its own lead-in and follow-up are ignored', () => {
  const normalized = widgetContract.normalizeAssistantResult({
    kind: 'route',
    text: 'Ответ сервера.',
    leadIn: 'Хороший вопрос!',
    followUp: 'Мне очень жаль, давайте поговорим?',
  });
  assert.equal(normalized.text, 'Ответ сервера.');
  assert.equal(normalized.leadIn, undefined);
  assert.equal(normalized.followUp, undefined);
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

test('final spoken payload removes escape and Markdown junk without changing visible server text', async () => {
  const visible = String.raw`Ответ **спокойно** \n backslash escape [продолжим?](/psy-admin/booking/?kind=seminar) \\`;
  const normalized = await widgetContract.resolveAnswer('Во сколько вы работаете?', { send: async () => ({ kind: 'route', text: visible }) });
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
