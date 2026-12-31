import assert from 'node:assert/strict';
import { test } from 'node:test';
import { policy as budgetPolicy } from '../resource-budget/reference.ts';
import { scenarios } from '../resource-budget/scenarios.ts';
import { simulate } from '../resource-budget/simulator.ts';
import { handoff, resume } from './policy.ts';

const budget=scenarios.parallel;
const run=simulate(budget,budgetPolicy);
const unknown=simulate(scenarios.unknown,budgetPolicy);
const overrun=simulate(scenarios.overrun,budgetPolicy);
const continuation={id:'guide',approvedFor:'guide',nowMs:10};
const ready={guide:'verified',intro:'verified'} satisfies Parameters<typeof handoff>[1];
const buffer={intro:'verified'} satisfies Parameters<typeof handoff>[1];

await test('主任务的回执只是账单，只有通过核对的交付物才列入已完成',()=>{
  assert.deepEqual(handoff(run,{}),{done:[],remaining:['intro','guide'],reason:'CREDIT_LIMIT'});
  assert.deepEqual(handoff(run,ready),{done:['intro'],remaining:['guide'],reason:'CREDIT_LIMIT'});
});

await test('展示可用的部分成果和完成的排程分别归类，产物需有正向核对证据',()=>{
  const serial=simulate(scenarios.serial,budgetPolicy);
  assert.deepEqual(handoff(serial,buffer),{done:['intro'],remaining:['guide'],reason:null});
  assert.deepEqual(handoff(serial,ready),{done:['intro','guide'],remaining:[],reason:null});
});

await test('用量并未入账的介绍页仍可交付已核对的正文，缺失回执保持可见',()=>{
  // 教学正文已有核对证据，用量仍未清账。
  assert.deepEqual(handoff(unknown,buffer),{done:['intro'],remaining:['guide'],reason:'USAGE_UNKNOWN'});
});

await test('收齐回执之后，仍要给同一项任务授权；批准不代表运行',()=>{
  assert.deepEqual(resume(budget.limits,run,{...continuation,approvedFor:null}),{kind:'blocked',reason:'APPROVAL'});
  assert.deepEqual(resume(budget.limits,run,{...continuation,approvedFor:'intro'}),{kind:'blocked',reason:'APPROVAL'});
  assert.deepEqual(resume(budget.limits,run,continuation),{kind:'eligible',id:'guide'});
  assert.equal(run.rows.some(r=>r.id==='guide'&&r.kind==='reserved'),false);
});

await test('已发过、未排程或非当前拒绝项都不能复用此恢复入口',()=>{
  for(const id of ['intro','links','unlisted']){
    assert.deepEqual(resume(budget.limits,run,{...continuation,id,approvedFor:id}),{kind:'blocked',reason:'NOT_BLOCKED_REQUEST'});
  }
});

await test('未清账时拒绝恢复；超额回执保留，不能靠恢复抹掉',()=>{
  assert.deepEqual(resume(scenarios.unknown.limits,unknown,continuation),{kind:'blocked',reason:'OPEN_USAGE'});
  assert.deepEqual(resume(scenarios.overrun.limits,overrun,continuation),{kind:'blocked',reason:'OVER_RESERVATION'});
});

await test('按现有额度和截止时间重新报价，预算恰好够也不自动续跑',()=>{
  const checks: readonly [typeof budget.limits, Partial<typeof continuation>, string][] = [
    [{...budget.limits,credits:33},{},'CREDIT_LIMIT'],
    [{...budget.limits,tokens:21},{},'TOKEN_LIMIT'],
    [{...budget.limits,requests:2},{},'REQUEST_LIMIT'],
    [budget.limits,{nowMs:20},'DEADLINE'],
  ];
  for(const [limits,change,reason] of checks){
    assert.deepEqual(resume(limits,run,{...continuation,...change}),{kind:'blocked',reason});
  }
  assert.deepEqual(resume({...budget.limits,credits:34},run,continuation),{kind:'eligible',id:'guide'});
});

await test('恢复判断不得早于账本中已入账的回执时间',()=>{
  assert.deepEqual(resume(budget.limits,run,{...continuation,nowMs:8}),{kind:'blocked',reason:'STALE_CLOCK'});
  assert.deepEqual(resume(budget.limits,run,{...continuation,nowMs:9}),{kind:'eligible',id:'guide'});
});

await test('预算先拦住指南页，另一笔回执缺用量时仍须保留占用',()=>{
  const altered=simulate({ ...budget, jobs:budget.jobs.map(j=> 'receipt' in j && j.id==='intro'
    ? { ...j, receipt:{ ...j.receipt, usage:{source:'reported',input:6,output:null} } }
    : j) },budgetPolicy);
  assert.equal(altered.stop?.reason,'CREDIT_LIMIT');
  assert.equal(altered.ledger.held.credits,18);
  assert.deepEqual(resume(budget.limits,altered,continuation),{kind:'blocked',reason:'OPEN_USAGE'});
});


await test('有回执但用量未知时，零预留也不能当作已清账',()=>{
  const altered=simulate({ ...budget, limits:{...budget.limits,credits:15}, jobs:budget.jobs.map(j=> 'receipt' in j && j.id==='intro'
    ? { ...j, action:{...j.action,input:0,maxOutput:0}, receipt:{ ...j.receipt, usage:{source:'unknown',input:null,output:null} } }
    : j) },budgetPolicy);
  assert.equal(altered.ledger.held.credits,0);
  assert.equal(altered.stop?.reason,'CREDIT_LIMIT');
  assert.deepEqual(resume(budget.limits,altered,continuation),{kind:'blocked',reason:'OPEN_USAGE'});
});

await test('最早的停止原因仍是点数不足，随后到达的超额回执也会拦住恢复',()=>{
  const altered=simulate({ ...budget, jobs:budget.jobs.map(j=> 'receipt' in j && j.id==='intro'
    ? { ...j, receipt:{ ...j.receipt, usage:{source:'reported',input:8,output:1} } }
    : j) },budgetPolicy);
  assert.equal(altered.stop?.reason,'CREDIT_LIMIT');
  assert.deepEqual(resume(budget.limits,altered,continuation),{kind:'blocked',reason:'OVER_RESERVATION'});
});

await test('将拒绝之后尚无回执的视图当成最终结果会被拦下',()=>{
  const stop=run.rows.find(row=>row.kind==='refused');assert.ok(stop);
  const snapshot={...run,rows:run.rows.filter(row=>row.atMs<=stop.atMs),ledger:stop.ledger};
  assert.deepEqual(resume(budget.limits,snapshot,continuation),{kind:'blocked',reason:'OPEN_USAGE'});
});


await test('禁止重用其他运行分支、凭空构造目标或篡改当前预算判断时间',()=>{
  const serial=simulate(scenarios.serial,budgetPolicy);
  assert.deepEqual(resume(budget.limits,serial,continuation),{kind:'blocked',reason:'NOT_BUDGET_PAUSE'});
  const missingStopRow={...run,rows:run.rows.filter(r=>r.kind!=='refused')};
  assert.deepEqual(resume(budget.limits,missingStopRow,continuation),{kind:'blocked',reason:'NOT_BLOCKED_REQUEST'});
  for(const nowMs of [NaN,Infinity,-1,9.5]){
    assert.deepEqual(resume(budget.limits,run,{...continuation,nowMs}),{kind:'blocked',reason:'STALE_CLOCK'});
  }
});

await test('恢复只重新评估被拦住的原动作，保留完整账本',()=>{
  const saved=structuredClone(run);
  const limits={...budget.limits,tools:0,credits:34};
  assert.deepEqual(resume(limits,run,continuation),{kind:'eligible',id:'guide'});
  assert.deepEqual(run,saved);
});
