import test from 'node:test';
import assert from 'node:assert/strict';
import {
  looksLikePath,
  safeDisplayName,
  safeEffortId,
  safeModelId,
  safeProviderId,
} from '../lib/model-identity.js';
import {
  buildLaunchProvenance,
  deriveAudit,
  normalizeDisplayName,
  normalizeModel,
  normalizeProvider,
} from '../lib/authorship.js';
import { buildAuditMarkdown, provenanceRecordFields } from '../lib/reports.js';

const LOCAL_VALUES = [
  'C:\\Users\\example\\local-model',
  'C:/Users/example/local-model',
  'c:relative-model',
  '/home/example/local-model',
  '/Users/example/local-model',
  '\\\\server\\share\\local-model',
  '\\\\?\\C:\\models\\local-model',
  'file:///C:/models/local-model',
  'file://server/share/model',
  '~/models/local-model',
  'Users/example/local-model',
  'home/example/local-model',
  'models/../local-model',
  'models//local-model',
  'models%2Flocal-model',
  'models%5Clocal-model',
  'org/model\\extra',
  'C:',
  'org/',
  '/',
];

test('path-shaped model, provider and effort values are rejected in every form', () => {
  for (const value of LOCAL_VALUES) {
    assert.equal(looksLikePath(value), true, `expected a path: ${value}`);
    assert.equal(safeModelId(value), null, `model id must reject: ${value}`);
    assert.equal(safeProviderId(value), null, `provider id must reject: ${value}`);
    assert.equal(safeEffortId(value), null, `effort id must reject: ${value}`);
    assert.equal(safeDisplayName(value), null, `display name must reject: ${value}`);
  }
});

test('composite model ids and friendly display names stay intact', () => {
  assert.equal(safeModelId('org/model'), 'org/model');
  assert.equal(safeModelId('meta-llama/llama-3.1-8b-instruct'), 'meta-llama/llama-3.1-8b-instruct');
  assert.equal(safeModelId('@scope/model:free'), '@scope/model:free');
  assert.equal(safeModelId('deepseek-flash'), 'deepseek-flash');
  assert.equal(safeModelId('a/b/c/d/e/f/g/h'), 'a/b/c/d/e/f/g/h');
  assert.equal(safeModelId('a/b/c/d/e/f/g/h/i'), null, 'too many segments are rejected');
  assert.equal(safeModelId('model with space'), null);
  assert.equal(safeModelId('model<script>'), null);
  assert.equal(safeProviderId('deepseek-official'), 'deepseek-official');
  assert.equal(safeProviderId('org/provider'), null);
  assert.equal(safeEffortId('high'), 'high');
  assert.equal(safeEffortId('medium'), 'medium');
  assert.equal(safeEffortId('xhigh'), 'xhigh');
  assert.equal(safeDisplayName('DeepSeek Flash'), 'DeepSeek Flash');
  assert.equal(safeDisplayName('Friendly Model'), 'Friendly Model');
  assert.equal(safeDisplayName('DeepSeek: Flash (2027)'), 'DeepSeek: Flash (2027)');
  assert.equal(safeDisplayName('org/model'), 'org/model');
  assert.equal(safeDisplayName('My org/model'), null);
  assert.equal(safeDisplayName('First\nSecond'), 'First Second');
});

test('launch provenance keeps model metadata but drops local paths and URLs', () => {
  const valid = buildLaunchProvenance(
    { provider: 'openrouter', model: 'org/model' },
    '0.4.0',
    {
      providerName: 'OpenRouter',
      modelName: 'Friendly Model',
      reasoningEffort: 'high',
      reasoningEffortName: 'High',
      reasoningEffortSource: 'explicit',
      source: 'once',
    },
  );
  assert.equal(valid.provider, 'openrouter');
  assert.equal(valid.model, 'org/model');
  assert.equal(valid.provider_name, 'OpenRouter');
  assert.equal(valid.model_name, 'Friendly Model');
  assert.equal(valid.reasoning_effort, 'high');
  assert.equal(valid.reasoning_effort_name, 'High');
  assert.equal(valid.reasoning_effort_source, 'explicit');
  assert.equal(valid.model_selection_source, 'once');

  for (const local of LOCAL_VALUES) {
    const provenance = buildLaunchProvenance(
      { provider: local, model: local },
      '0.4.0',
      {
        providerName: local,
        modelName: local,
        reasoningEffort: local,
        reasoningEffortName: local,
      },
    );
    assert.equal(provenance.provider, null);
    assert.equal(provenance.model, null);
    assert.equal('provider_name' in provenance, false);
    assert.equal('model_name' in provenance, false);
    assert.equal('reasoning_effort' in provenance, false);
    assert.equal('reasoning_effort_name' in provenance, false);
    assert.equal(JSON.stringify(provenanceRecordFields(provenance)).includes(local), false);
  }
});

test('derived audit rows reject path-shaped model metadata', () => {
  for (const local of LOCAL_VALUES) {
    const derived = deriveAudit({
      project: 'Demo',
      provider: 'openrouter',
      model: 'org/model',
      provider_name: local,
      model_name: local,
      reasoning_effort: local,
      reasoning_effort_name: local,
    });
    assert.equal(derived.providerName, null);
    assert.equal(derived.modelName, null);
    assert.equal(derived.reasoningEffort, null);
    assert.equal(derived.reasoningEffortName, null);
  }
  const friendly = deriveAudit({
    project: 'Demo',
    provider: 'openrouter',
    model: 'org/model',
    provider_name: 'OpenRouter',
    model_name: 'Friendly Model',
    reasoning_effort: 'medium',
    reasoning_effort_name: 'Medium',
    reasoning_effort_source: 'explicit',
  });
  assert.equal(friendly.providerName, 'OpenRouter');
  assert.equal(friendly.modelName, 'Friendly Model');
  assert.equal(friendly.reasoningEffort, 'medium');
  assert.equal(friendly.reasoningEffortName, 'Medium');
});

test('visible and hidden report metadata never contain path-shaped model values', () => {
  for (const locale of ['ru', 'en', 'zh']) {
    for (const local of LOCAL_VALUES.filter(value => value.length >= 4)) {
      const provenance = buildLaunchProvenance(
        { provider: local, model: local },
        '0.4.0',
        {
          providerName: local,
          modelName: local,
          reasoningEffort: local,
          reasoningEffortName: local,
        },
      );
      const markdown = buildAuditMarkdown({
        locale,
        projectName: 'Demo',
        projectPath: 'demo-folder',
        files: [{ path: 'src/hello.py', hash: 'a'.repeat(64) }],
        coverage: [['src/hello.py', [1]]],
        report: 'Body',
        generatedAt: '2027-01-01T00:00:00.000Z',
        reportId: 'report-1',
        provenance,
      });
      assert.equal(markdown.includes(local), false, `report leaked ${local}`);
      assert.equal(markdown.includes(encodeURIComponent(local)), false);
    }
  }
  const composite = buildAuditMarkdown({
    locale: 'en',
    projectName: 'Demo',
    projectPath: 'demo-folder',
    files: [{ path: 'src/hello.py', hash: 'a'.repeat(64) }],
    coverage: [['src/hello.py', [1]]],
    report: 'Body',
    generatedAt: '2027-01-01T00:00:00.000Z',
    reportId: 'report-2',
    provenance: buildLaunchProvenance(
      { provider: 'openrouter', model: 'org/model' },
      '0.4.0',
      { providerName: 'OpenRouter', modelName: 'Friendly Model', reasoningEffort: 'high', reasoningEffortName: 'High', reasoningEffortSource: 'explicit' },
    ),
  });
  assert.match(composite, /OpenRouter/);
  assert.match(composite, /Friendly Model/);
  assert.match(composite, /org\/model/);
  assert.match(composite, /High/);
});

test('authorship normalizers share the same path-safe rules', () => {
  assert.equal(normalizeProvider('openrouter'), 'openrouter');
  assert.equal(normalizeProvider('C:/Users/example/provider'), null);
  assert.equal(normalizeModel('org/model'), 'org/model');
  assert.equal(normalizeModel('C:\\Users\\example\\model'), null);
  assert.equal(normalizeDisplayName('Friendly Model'), 'Friendly Model');
  assert.equal(normalizeDisplayName('C:/Users/example/model'), null);
});
