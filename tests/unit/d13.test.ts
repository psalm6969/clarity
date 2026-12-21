import { expect, test } from "vitest";
import { cases, checkFacts } from "./d13-cases";

test.each(cases.map((scenario, index) => ({ scenario, index: index + 1 })))(
  "D13 $index accepts expected facts and rejects false positives",
  ({ scenario }) => {
    expect(checkFacts(scenario.example, scenario)).toEqual([]);
    const missingFacts = { ...scenario.example, summary: "Обсудили рабочие вопросы." };
    expect(checkFacts(missingFacts, scenario)).not.toEqual([]);
    const invented = structuredClone(scenario.example);
    invented.tasks.push({ title: "Купить компьютер", assignee: "Иван", deadline: null });
    expect(checkFacts(invented, scenario)).not.toEqual([]);
    for (const i of scenario.example.tasks.keys()) {
      for (const change of [
        { title: "Выполнить другую задачу" },
        { assignee: "Несуществующий ответственный" },
        { deadline: "несуществующий срок" },
      ]) {
        const altered = structuredClone(scenario.example);
        Object.assign(altered.tasks[i], change);
        expect(checkFacts(altered, scenario)).not.toEqual([]);
      }
      const omitted = structuredClone(scenario.example);
      omitted.tasks.splice(i, 1);
      expect(checkFacts(omitted, scenario)).not.toEqual([]);
    }
  },
);

test("a duplicate task and release deadline do not satisfy scenario 1", () => {
  const scenario = cases[0];
  const duplicate = structuredClone(scenario.example);
  duplicate.tasks[1] = duplicate.tasks[0];
  expect(checkFacts(duplicate, scenario)).not.toEqual([]);
  const wrongDeadline = structuredClone(scenario.example);
  wrongDeadline.tasks[0].deadline = "в пятницу";
  expect(checkFacts(wrongDeadline, scenario)).not.toEqual([]);
});

test("number, period and direction of change are checked separately", () => {
  const scenario = cases[1];
  for (const summary of ["В декабре продажи выросли на 12%.", "В ноябре продажи выросли на 10%.",
    "В ноябре продажи снизились на 12%."]) {
    expect(checkFacts({ summary, tasks: [] }, scenario)).not.toEqual([]);
  }
});
