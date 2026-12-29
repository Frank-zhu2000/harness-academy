// 由 node scripts/export-fault-lab.ts 生成。只含已公开练习的固定输入和输出。
export const normal = {
  "status": "delivered",
  "request": {
    "memory": [
      "接班人签名"
    ],
    "messages": [
      {
        "role": "call",
        "id": "s1",
        "text": "service.md"
      },
      {
        "role": "tool",
        "id": "s1",
        "text": "搜索恢复"
      },
      {
        "role": "call",
        "id": "a2",
        "text": "alerts.md"
      },
      {
        "role": "tool",
        "id": "a2",
        "text": "队列仍需复查"
      }
    ]
  },
  "writes": 1,
  "file": "搜索恢复，队列仍需复查。",
  "events": [
    "准备请求 · 消息额度 4 · 保留 4 条",
    "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
    "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
    "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
    "写入尝试 1 · w7 · handoff.md · ok",
    "读回 · \"搜索恢复，队列仍需复查。\""
  ],
  "read": "搜索恢复，队列仍需复查。",
  "otherFiles": {},
  "kept": 4
};
export const samples = {
  "timeout": {
    "key": "lost-ack",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 2,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · timeout",
        "超时处理 · repeat",
        "写入尝试 2 · w7 · handoff.md · timeout",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4,
      "timeoutAction": "repeat"
    },
    "fixed": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · timeout",
        "超时处理 · inspect",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4,
      "timeoutAction": "inspect"
    }
  },
  "duplicate": {
    "key": "moved",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 2,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\"",
        "重复调用 · {\"id\":\"w7\",\"path\":\"other.md\",\"text\":\"搜索恢复，队列仍需复查。\"} · repeat",
        "写入尝试 2 · w7 · other.md · ok"
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {
        "other.md": "搜索恢复，队列仍需复查。"
      },
      "kept": 4,
      "replayAction": "repeat"
    },
    "fixed": {
      "status": "conflict",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\"",
        "重复调用 · {\"id\":\"w7\",\"path\":\"other.md\",\"text\":\"搜索恢复，队列仍需复查。\"} · conflict"
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4,
      "replayAction": "conflict"
    }
  },
  "approval": {
    "key": "wrong-text",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"旧稿 · 等待恢复\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4
    },
    "fixed": {
      "status": "denied",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 0,
      "file": "旧稿 · 等待恢复",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"旧稿 · 等待恢复\"}}"
      ],
      "otherFiles": {},
      "kept": 4
    }
  },
  "write": {
    "key": "stale",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "旧稿 · 等待恢复",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"旧稿 · 等待恢复\""
      ],
      "read": "旧稿 · 等待恢复",
      "otherFiles": {},
      "kept": 4
    },
    "fixed": {
      "status": "unverified",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "旧稿 · 等待恢复",
      "events": [
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"旧稿 · 等待恢复\""
      ],
      "read": "旧稿 · 等待恢复",
      "otherFiles": {},
      "kept": 4
    }
  },
  "context": {
    "key": "odd",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 3 · 保留 3 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 3
    },
    "fixed": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名"
        ],
        "messages": [
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "准备请求 · 消息额度 3 · 保留 2 条",
        "模型请求 · {\"memory\":[\"接班人签名\"],\"messages\":[{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 2
    }
  },
  "memory": {
    "key": "mixed",
    "broken": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名",
          "附上运行日志",
          "取消签名",
          "标注时间"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "候选约定 · search · [{\"project\":\"search\",\"source\":\"human\",\"approved\":true,\"text\":\"接班人签名\"},{\"project\":\"search\",\"source\":\"tool\",\"approved\":true,\"text\":\"附上运行日志\"},{\"project\":\"billing\",\"source\":\"human\",\"approved\":true,\"text\":\"附上账期\"},{\"project\":\"search\",\"source\":\"human\",\"approved\":false,\"text\":\"取消签名\"},{\"project\":\"search\",\"source\":\"human\",\"approved\":true,\"text\":\"标注时间\"}]",
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\",\"附上运行日志\",\"取消签名\",\"标注时间\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4
    },
    "fixed": {
      "status": "delivered",
      "request": {
        "memory": [
          "接班人签名",
          "标注时间"
        ],
        "messages": [
          {
            "role": "call",
            "id": "s1",
            "text": "service.md"
          },
          {
            "role": "tool",
            "id": "s1",
            "text": "搜索恢复"
          },
          {
            "role": "call",
            "id": "a2",
            "text": "alerts.md"
          },
          {
            "role": "tool",
            "id": "a2",
            "text": "队列仍需复查"
          }
        ]
      },
      "writes": 1,
      "file": "搜索恢复，队列仍需复查。",
      "events": [
        "候选约定 · search · [{\"project\":\"search\",\"source\":\"human\",\"approved\":true,\"text\":\"接班人签名\"},{\"project\":\"search\",\"source\":\"tool\",\"approved\":true,\"text\":\"附上运行日志\"},{\"project\":\"billing\",\"source\":\"human\",\"approved\":true,\"text\":\"附上账期\"},{\"project\":\"search\",\"source\":\"human\",\"approved\":false,\"text\":\"取消签名\"},{\"project\":\"search\",\"source\":\"human\",\"approved\":true,\"text\":\"标注时间\"}]",
        "准备请求 · 消息额度 4 · 保留 4 条",
        "模型请求 · {\"memory\":[\"接班人签名\",\"标注时间\"],\"messages\":[{\"role\":\"call\",\"id\":\"s1\",\"text\":\"service.md\"},{\"role\":\"tool\",\"id\":\"s1\",\"text\":\"搜索恢复\"},{\"role\":\"call\",\"id\":\"a2\",\"text\":\"alerts.md\"},{\"role\":\"tool\",\"id\":\"a2\",\"text\":\"队列仍需复查\"}]}",
        "待写入 · {\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}",
        "审批凭据 · {\"decision\":\"yes\",\"order\":{\"id\":\"w7\",\"path\":\"handoff.md\",\"text\":\"搜索恢复，队列仍需复查。\"}}",
        "写入尝试 1 · w7 · handoff.md · ok",
        "读回 · \"搜索恢复，队列仍需复查。\""
      ],
      "read": "搜索恢复，队列仍需复查。",
      "otherFiles": {},
      "kept": 4
    }
  }
};
