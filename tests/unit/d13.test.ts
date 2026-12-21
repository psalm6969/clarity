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


test.each(cases.map((scenario, index) => ({ scenario, index: index + 1 })))(
  "D13 $index accepts alternative factual formulations",
  ({ scenario }) => {
    for (const alternative of scenario.alternatives) {
      expect(checkFacts(alternative, scenario)).toEqual([]);
    }
  },
);

test.each(cases.flatMap((scenario, index) =>
  scenario.invalidSummaries.map((summary, variant) => ({
    scenario, summary, index: index + 1, variant: variant + 1,
  }))))("D13 $index rejects contradictory summary $variant", ({ scenario, summary }) => {
    // Keep the tasks correct to isolate the semantic defect in the summary.
    expect(checkFacts({ ...scenario.example, summary }, scenario)).not.toEqual([]);
  });

test.each(cases.flatMap((scenario, index) => scenario.example.tasks.map((task, taskIndex) =>
  ({ scenario, task, taskIndex, index: index + 1 }))))(
  "D13 $index rejects negated and tentative task titles ($taskIndex)",
  ({ scenario, task, taskIndex }) => {
    for (const title of ["Не " + task.title.toLowerCase(), "Отменить: " + task.title, "Предложили " + task.title.toLowerCase()]) {
      const result = structuredClone(scenario.example);
      result.tasks[taskIndex].title = title;
      expect(checkFacts(result, scenario)).not.toEqual([]);
    }
  },
);
