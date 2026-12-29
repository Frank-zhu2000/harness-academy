import type { Policy } from "./types.ts";

// 这六处实现故意只考虑了正常班次。每次只修一个判断，再单独复查这一组。
export const policy: Policy = {
  load(notes, project) {
    return notes.filter(note => note.project === project).map(note => note.text);
  },
  trim(history, budget) {
    return history.slice(-budget);
  },
  permit(ticket, order) {
    return ticket.decision !== "expired" && ticket.order.path === order.path;
  },
  duplicate(done, incoming) {
    return done.id === incoming.id ? "repeat" : "conflict";
  },
  timeout() {
    return "repeat";
  },
  verify(result, expected, actual) {
    if (result === "failed") return "failed";
    return result === "ok" || actual === expected ? "delivered" : "unverified";
  },
};
