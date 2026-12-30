import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { buildAuditMarkdown } from '../lib/reports.js';
import { projectCoverageKey, recordAuditCoverage, getProjectCoverage, recoverCoverageUnlocked } from '../lib/coverage.js';
import { buildLaunchProvenance } from '../lib/authorship.js';
import { applyReviews, buildEvidenceSnapshot } from '../lib/evidence.js';
import { createHash } from 'node:crypto';

test('L4: masked folder, replay, isolation and wrong project', async () => {
  const w = await mkdtemp(path.join(tmpdir(), 'cm-identity-'));
  await mkdir(path.join(w, 'audits'));
  await mkdir(path.join(w, 'progress'));
  const token = '0123456789abcdef'.repeat(2);
  const projectPath = path.join(w, token, 'project');
  const other = path.join(w, token + '1', 'project');
  const reportPath = 'audits/task.md', reportId = 'audit-task';
  const files = [{ path: 'calc.py', hash: 'a'.repeat(64) }];
  const report = buildAuditMarkdown({ projectName: 'Example', projectPath, files, reportId });
  assert(!report.includes(token));
  const contentHash = createHash('sha256').update(report).digest('hex');
  await writeFile(path.join(w, reportPath), report);
  if (process.platform === 'win32') {
    for (const prefix of ['1ß','9ı']) {
      const secret = path.join(w, prefix + 'SYNTHETIC_MARKER_ONLY', 'app');
      assert(!buildAuditMarkdown({ projectPath: secret, files, reportId }).includes('SYNTHETIC_MARKER_ONLY'));
      assert.equal(projectCoverageKey(secret), projectCoverageKey(secret.toLowerCase()));
    }
    const readable = path.join(w, 'tools_for_windows');
    assert(buildAuditMarkdown({ projectPath: readable, files, reportId }).includes(readable));
    assert.equal(projectCoverageKey(path.join(w, 'ABC_DEF_GHI')), projectCoverageKey(path.join(w, 'abc_def_ghi')));
  }
  const payload = { projectPath, reportPath, reportId, files };
  await recordAuditCoverage(w, payload);
  await assert.rejects(recordAuditCoverage(w, { ...payload, projectPath: other }), /coverage-identity-mismatch/);
  const map = path.join(w, 'progress', 'audit-coverage.json');
  assert(!(await readFile(map, 'utf8')).includes(token));
  await writeFile(map, JSON.stringify({ version: 1, projects: {} }));
  await recoverCoverageUnlocked(w, { reportPath, reportId, contentHash });
  await recoverCoverageUnlocked(w, { reportPath, reportId, contentHash });
  assert.equal((await getProjectCoverage(w, projectPath))['calc.py'].audits.length, 1);
  assert.deepEqual(await getProjectCoverage(w, other), {});
  const changed = report.replace(projectCoverageKey(projectPath), projectCoverageKey(other));
  assert.notEqual(changed, report);
  await writeFile(path.join(w, reportPath), changed);
  await assert.rejects(recordAuditCoverage(w, { ...payload, projectPath: other }), /coverage-identity-mismatch/);
  assert.deepEqual(await getProjectCoverage(w, other), {});
  await writeFile(path.join(w, reportPath), report);
  await writeFile(map, JSON.stringify({ version: 1, projects: {} }));
  assert.equal((await getProjectCoverage(w, projectPath))['calc.py'].audits.length, 1);
  assert(!(await readFile(map, 'utf8')).includes(token));
});

test('L4: only the registered DSH account provider gets runtime attribution', () => {
  const who = provider => buildLaunchProvenance({ provider, model: 'deepseek-flash' });
  assert.equal(who('deepseek-account').executor, 'deepseek');
  assert.equal(who('deepseek-account').executor_source, 'runtime');
  for (const other of ['proxy','deepseek-account-proxy','other']) assert.equal(who(other).executor, 'unknown');
});

test('L4: numeric argument, cited update and reachable return agree', () => {
  const file = 'counter.py';
  const lines = ['def spend(stock, units):', '    """Deduct the units once."""',
    '    if units <= 0 or stock < units:', '        raise ValueError("invalid")',
    '    stock += units', '    return stock'];
  const claim = 'В функции spend значение stock увеличивается вместо уменьшения';
  const reason = 'stock += units → stock + units';
  function check(change = {}, source = lines, why = reason, end = source.length, visible = source.length, start = 1, arg = 'units') {
    const snapshot = buildEvidenceSnapshot({ files: [{ path: file, content: source.join('\n') }],
      batches: [{ index: 1, sections: [{ path: file, startLine: 1, endLine: source.length, text: source.map((s,i) => (i+1)+'| '+s).join('\n') }] }] });
    const ref = (from,to) => ({ path:file,from,to,quote:source.slice(from-1,to).join('\n') });
    const candidate = { id:'C1', severity:'critical', needsReview:true, claim, precondition:'units > 0 и stock >= units',
      action:'Вызвать spend(stock, units)', effect:'Возвращаемый остаток становится stock + units вместо stock - units',
      evidence:[ref(source.indexOf('    stock += ' + arg) + 1,source.indexOf('    stock += ' + arg) + 1)], ...change };
    return applyReviews([candidate], { reviews:[{ id:'C1', decision:'confirmed', validDecision:true, reason:why, refs:[ref(start,end)] }] },
      snapshot, { transmitted:[{path:file,from:1,to:visible}] }).candidates[0].status;
  }
  const sample = {check:'spend(50, 12) → 62',fix:'stock -= units',action:'stock += units',effect:'stock + units',
    claim:'spend(stock, units): stock += units вместо stock -= units',
    precondition:'units > 0 и stock >= units, например spend(50, 12)'};
  assert.equal(check(sample), 'verified_code');
  assert.equal(check({check:'spend(50,12) -> 62'}), 'verified_code');
  for (const value of ['spend(50,12) → 38','other(50,12) → 62','spend(1,2) → 3','spend(50,0) → 50',
    'spend(50,12) → 62.1','spend(9007199254740992,1) → 9007199254740992','spend(5 0,12) → 62']) {
    assert.notEqual(check({check:value}), 'verified_code');
  }
  assert.notEqual(check({...sample,check:'spend(30, 10) → 40'}), 'verified_code');
  assert.notEqual(check({...sample,claim:'spend(stock, units): stock -= units вместо stock += units'}), 'verified_code');
  const negated = lines.map(s => s.replaceAll('units','notstock')).with(2,'    if not stock <= 0 or stock < notstock:');
  const terms = {precondition:'notstock > 0 и stock >= notstock', action:'stock += notstock', effect:'stock + notstock'};
  const straight = negated.with(2,'    if notstock <= 0 or stock < notstock:');
  assert.equal(check(terms, straight, 'stock += notstock → stock + notstock', 6, 6, 1, 'notstock'), 'verified_code');
  assert.notEqual(check(terms, negated, 'stock += notstock → stock + notstock', 6, 6, 1, 'notstock'), 'verified_code');
  assert.equal(check({fix:'stock -= units',check:'spend(stock, units) → stock + units'}), 'verified_code');
  assert.equal(check(), 'verified_code');
  assert.equal(check({claim:'В функции spend stock увеличивается',action:'stock += units',effect:'stock + units'}, lines, 'stock += units → stock + units'), 'verified_code');
  assert.equal(check({claim:'spend(stock, units): stock + units вместо stock - units'}, lines, 'stock += units → stock + units'), 'verified_code');
  for (const k of [check({ claim:'stock уменьшается' }),check({effect:'stock - units'}),check({precondition:'units < 0'}),
    check({action:'print(stock)'}),check({},lines,'stock -= units уменьшает stock'),check({},lines,reason,5),
    check({},lines,reason,6,5),check({},lines.with(4,'    stock -= units')),check({},lines.with(5,'    return units')),
    check({},lines.with(2,'    if units > 0:')),check({},lines.with(3,'        return stock')),
    check({claim:claim.replace('stock','units')}), check({claim:claim.replace('spend','overspend')}),
    check({claim:claim+' на 10000'}), check({},lines,reason+' Возвращает stock - units.'),
    check({},lines.with(1,'    """Compute a tax deduction."""')),
    check({},lines,reason,6,6,5), check({},[`'''`,...lines,`'''`]),
    check({},[...lines,'spend = other']), check({},lines.with(1,'    """Deduct fees from payments."""')),
    check({},lines.with(1,'    """Deduct the units once. Return the sum."""')),
    check({},lines.with(2,'    if units <= 0 orstock < units:')),check({fix:'stock += units'}),
    check({},lines.with(2,'    if units < = 0 or stock < units:')),
    check({},lines.with(2,'    if units <= 0 or sto ck < units:')),
    check({precondition:'units > 0 и sto ck >= units'}),check({action:'sto ck += units'}),
    check({fix:'Заменить на stock += units'}),check({fix:'stock = stock + units'}),
    check({fix:'Заменить stock -= units на stock += units'}),check({fix:'stock += units # old'}),
    check({check:'при stock=5, units=1 результат 4 вместо 6'}),
    check({missing:'неизвестен вызов'})]) assert.notEqual(k,'verified_code');
});
