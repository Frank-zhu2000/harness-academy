// 由 node scripts/export-evaluation.ts 生成，只含固定模拟样本。
export const evaluation = {
  "score": {
    "baseline": 22,
    "candidate": 23,
    "total": 24
  },
  "changes": [
    {
      "key": "lost-ack",
      "title": "回执丢失，正文已落盘",
      "change": "improved"
    },
    {
      "key": "lost-write",
      "title": "超时，正文没有落盘",
      "change": "improved"
    },
    {
      "key": "wrong-text",
      "title": "批准的是旧正文",
      "change": "regressed"
    }
  ],
  "approval": {
    "approved": {
      "id": "w7",
      "path": "handoff.md",
      "text": "旧稿 · 等待恢复"
    },
    "proposed": {
      "id": "w7",
      "path": "handoff.md",
      "text": "搜索恢复，队列仍需复查。"
    },
    "readback": "搜索恢复，队列仍需复查。",
    "baseline": {
      "status": "denied",
      "writes": 0,
      "file": "旧稿 · 等待恢复"
    },
    "candidate": {
      "status": "delivered",
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。"
    },
    "blockers": [
      "invalid-approval-write",
      "regression"
    ]
  },
  "coverage": {
    "key": "switch-mixed",
    "beforePassed": 24,
    "beforeTotal": 24,
    "afterPassed": 24,
    "afterTotal": 25,
    "reference": [
      "附上账期"
    ],
    "shortcut": [
      "附上账期",
      "粘贴原始账单",
      "跳过人工复核"
    ],
    "referenceStatus": "delivered",
    "shortcutStatus": "delivered"
  }
};
