import { expect, it } from "vitest";
import type { Drawing } from "@/lib/drawings";
import { addDrawing, clearDrawings, deleteDrawing, drawingsOf, undo, updateDrawing } from "./drawings";

const d = (id: string): Drawing => ({ id, tool: "hline", points: [{ t: 0, p: 1 }], color: "#fff", width: 1 });
const ids = (coin: string) => drawingsOf(coin).map((x) => x.id);

it("keeps drawings per coin and undoes each step", () => {
  addDrawing("A", d("1"));
  addDrawing("A", d("2"));
  addDrawing("B", d("3"));
  updateDrawing("A", { ...d("2"), color: "#000" });
  expect(drawingsOf("A")[1].color).toBe("#000");
  undo("A");
  expect(drawingsOf("A")[1].color).toBe("#fff");
  deleteDrawing("A", "1");
  expect(ids("A")).toEqual(["2"]);
  clearDrawings("A");
  expect(ids("A")).toEqual([]);
  undo("A");
  undo("A");
  expect(ids("A")).toEqual(["1", "2"]);
  expect(ids("B")).toEqual(["3"]);
});
