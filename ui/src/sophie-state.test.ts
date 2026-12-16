import assert from "node:assert/strict";
import { conversationHistory, loadConversation, localToday, readSophieReply, saveConversation, type ConversationTurn } from "./sophie-state.ts";

const reply = { reply: "완료된 업무입니다.", todo_ids: ["real-id"], suggestions: [], mode: "local" as const };
const turns: ConversationTurn[] = [
  { id: 1, message: "브릿지 상태", status: "ok", response: reply },
  { id: 2, message: "실패한 질문", status: "error", error: "오류" },
  { id: 3, message: "전송 중인 질문", status: "pending" },
];
assert.deepEqual(conversationHistory(turns), [
  { role: "user", content: "브릿지 상태" }, { role: "assistant", content: "완료된 업무입니다." },
]);
const history = conversationHistory(Array.from({ length: 30 }, (_, id) => ({ id, message: String(id), status: "ok" as const, response: reply })));
assert.equal(history.length, 20, "only the latest ten completed exchanges are transmitted");
assert.equal(history[0].content, "20");
assert.equal(history[18].content, "29");
assert.equal(conversationHistory([{ id: 1, message: "x".repeat(5000), status: "ok", response: reply }])[0].content.length, 4000);
assert.equal(localToday(new Date(2026, 11, 2, 0, 5)), "2026-12-02", "use local date fields even just after midnight");
assert.deepEqual(readSophieReply({ ...reply, todo_ids: ["a", "a", "b", 5, ""], suggestions: [{ title: "심사지", detail: "최종 확인", due: null }, { title: "", detail: "invalid", due: null }] }), {
  ...reply, todo_ids: ["a", "b"], suggestions: [{ title: "심사지", detail: "최종 확인", due: null }], notice: undefined,
});
assert.throws(() => readSophieReply({ reply: "not enough" }));
assert.throws(() => readSophieReply({ ...reply, mode: "unknown" }));
const reopened = loadConversation(saveConversation({ turns, context: ["real-id"] }));
assert.deepEqual(reopened.turns.map((turn) => [turn.id, turn.status]), [[1, "ok"], [2, "error"]], "finished turns survive a restart, the unanswered one does not");
assert.deepEqual(reopened.context, ["real-id"]);
assert.deepEqual(conversationHistory(reopened.turns), conversationHistory(turns), "a reopened conversation continues with the same history");
assert.equal(loadConversation(saveConversation({ turns: Array.from({ length: 60 }, (_, id) => ({ id, message: String(id), status: "ok" as const, response: reply })), context: [] })).turns.length, 50);
assert.deepEqual(loadConversation(null), { turns: [], context: [] });
assert.deepEqual(loadConversation("{broken"), { turns: [], context: [] });
assert.deepEqual(loadConversation(JSON.stringify({ turns: [{ id: 1, message: "x", status: "ok", response: { reply: 1 } }, { id: "2", message: "y", status: "error", error: "e" }], context: [3, "a"] })), { turns: [], context: ["a"] });
console.log("Sophie conversation history and reply validation passed");
