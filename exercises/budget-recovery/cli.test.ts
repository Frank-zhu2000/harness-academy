import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cwd=fileURLToPath(new URL('.',import.meta.url));
function run(...args:string[]){
  const child=spawnSync(process.execPath,['recovery.ts',...args],{cwd,encoding:'utf8'});
  assert.ifError(child.error);
  return {code:child.status,output:child.stdout+child.stderr};
}

await test('同一运行在五毫秒与十毫秒给出不同的账本和恢复决定',()=>{
  const early=run('inspect','paused');
  assert.equal(early.code,0);
  for(const piece of ['已核实：无','待完成：介绍页、指南页','已结算 7 点，仍占用 18 点','OPEN_USAGE'])assert.ok(early.output.includes(piece),piece);
  const after=run('inspect','settled');
  assert.equal(after.code,0);
  for(const piece of ['已核实：介绍页','待完成：指南页','已结算 16 点，仍占用 0 点','APPROVAL'])assert.ok(after.output.includes(piece),piece);
});

await test('演示区分重新批准、额度仍不足和回执异常',()=>{
  const good=run('inspect','settled','approve-guide');
  assert.equal(good.code,0);assert.match(good.output,/允许另行启动指南页.*尚未发出/u);
  for(const [name,message] of [['tight','CREDIT_LIMIT'],['unknown','OPEN_USAGE'],['overrun','OVER_RESERVATION'],['expired','DEADLINE']]){
    assert.ok(name);assert.ok(message);
    const sample=run('inspect',name,'approve-guide');
    assert.equal(sample.code,0);assert.match(sample.output,new RegExp('恢复决定：仍需停止 · '+message,'u'));
  }
});

await test('没有网络、写入或真实审批入口，未登记的选项按用法错误处理',()=>{
  for(const args of [['inspect','missing'],['inspect','settled','auto-approve'],['run'],['inspect','settled','approve-guide','extra']]){
    const result=run(...args);
    assert.equal(result.code,2);assert.match(result.output,/用法/u);
  }
});
