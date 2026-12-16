import { openDatabase } from '../../mvp0/src/db.mjs';
import { seedIfEmpty } from '../../mvp0/src/seed.mjs';
import { seedEvidenceIfEmpty } from '../src/evidence.mjs';

export function freshDb() {
  const db = openDatabase(':memory:');
  const s = seedIfEmpty(db); if (!s.seeded) throw new Error('seed failed');
  const e = seedEvidenceIfEmpty(db); if (!e.seeded) throw new Error('evidence seed failed');
  return db;
}
export function fakeProvider(payload) {
  const content = JSON.stringify(payload);
  return { mode: 'test', provider: 'fake', model: 'fake-model-v1', async complete() { return { content, model: 'fake-model-v1', usage: null, finishReason: 'stop' }; } };
}
export function validOutput(over = {}) {
  return {
    requirement: { task: '整理个人笔记', desired_outcome: '有条理地管理笔记', scenario: '个人知识管理', hard_constraints: [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' },
    candidates: [{ tool_id: 'obsidian', fit_level: 'strong', evidence_ids: ['ev-obsidian-01'], uncertainty: '未验证跨设备同步。' }],
    insufficient_reason: null,
    ...over,
  };
}
