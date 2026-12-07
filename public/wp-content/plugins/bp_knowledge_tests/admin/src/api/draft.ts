import {
  createAnswer,
  createQuestion,
  deleteAnswer,
  deleteQuestion,
  listAnswers,
  listQuestions,
  updateAnswer,
  updateQuestion,
} from './catalog';
import type { Question } from './types';

export type DraftAnswer = {
  clientKey: string;
  id: number | null;
  answer: string;
  isCorrect: boolean;
};

export type DraftQuestion = {
  clientKey: string;
  id: number | null;
  question: string;
  explanation: string;
  reference: string;
  answers: DraftAnswer[];
};

let keySeq = 0;

export function nextKey(prefix: string): string {
  keySeq += 1;
  return `${prefix}-${keySeq}`;
}

export function emptyDraftQuestion(): DraftQuestion {
  return {
    clientKey: nextKey('question'),
    id: null,
    question: '',
    explanation: '',
    reference: '',
    answers: [],
  };
}

export function reuseClientKeys(previous: DraftQuestion[], loaded: DraftQuestion[]): DraftQuestion[] {
  const keyById = new Map<number, string>();
  const freshKeys: string[] = [];
  for (const row of previous) {
    if (row.id === null) {
      freshKeys.push(row.clientKey);
    } else {
      keyById.set(row.id, row.clientKey);
    }
  }

  return loaded.map((question) => {
    const known = question.id !== null ? keyById.get(question.id) : undefined;
    const clientKey = known ?? freshKeys.shift() ?? question.clientKey;

    return { ...question, clientKey };
  });
}

export async function loadDraftQuestions(testId: number): Promise<DraftQuestion[]> {
  const questions = await listQuestions(testId);
  const drafts: DraftQuestion[] = [];
  for (const question of questions) {
    const payload = await listAnswers(question.id);
    drafts.push(draftFromServer(question, payload.answers));
  }
  return drafts;
}

export async function syncDraftQuestions(
  testId: number,
  drafts: DraftQuestion[],
  baseline: DraftQuestion[],
): Promise<void> {
  const baselineById = new Map(
    baseline.filter((row) => row.id !== null).map((row) => [row.id as number, row]),
  );
  const keptIds = new Set(drafts.filter((row) => row.id !== null).map((row) => row.id as number));
  for (const row of baseline) {
    if (row.id !== null && !keptIds.has(row.id)) {
      await deleteQuestion(row.id);
    }
  }
  for (const [index, draft] of drafts.entries()) {
    await syncOneQuestion(testId, draft, baselineById.get(draft.id ?? -1), index);
  }
}

function draftFromServer(
  question: Question,
  answers: { id: number; answer: string; isCorrect: boolean }[],
): DraftQuestion {
  return {
    clientKey: `question-${question.id}`,
    id: question.id,
    question: question.question,
    explanation: question.explanation,
    reference: question.reference,
    answers: answers.map((answer) => ({
      clientKey: `answer-${answer.id}`,
      id: answer.id,
      answer: answer.answer,
      isCorrect: answer.isCorrect,
    })),
  };
}

async function syncOneQuestion(
  testId: number,
  draft: DraftQuestion,
  baseline: DraftQuestion | undefined,
  index: number,
): Promise<void> {
  const text = draft.question.trim();
  if (isUnusedDraft(draft, text)) {
    return;
  }
  if (text === '') {
    throw new Error(`Укажите текст вопроса ${index + 1}.`);
  }
  const questionId = await writeQuestion(testId, draft, baseline, text);
  await syncAnswers(questionId, draft.answers, baseline?.answers ?? []);
}

function isUnusedDraft(draft: DraftQuestion, text: string): boolean {
  return (
    draft.id === null
    && text === ''
    && draft.explanation.trim() === ''
    && draft.reference.trim() === ''
    && draft.answers.length === 0
  );
}

async function writeQuestion(
  testId: number,
  draft: DraftQuestion,
  baseline: DraftQuestion | undefined,
  text: string,
): Promise<number> {
  const fields = { question: text, explanation: draft.explanation, reference: draft.reference };
  if (draft.id === null) {
    const created = await createQuestion(testId, fields);
    return created.id;
  }
  const changed = baseline === undefined
    || baseline.question !== text
    || baseline.explanation !== draft.explanation
    || baseline.reference !== draft.reference;
  if (changed) {
    await updateQuestion(draft.id, fields);
  }
  return draft.id;
}

async function syncAnswers(
  questionId: number,
  answers: DraftAnswer[],
  baseline: DraftAnswer[],
): Promise<void> {
  const baselineById = new Map(
    baseline.filter((row) => row.id !== null).map((row) => [row.id as number, row]),
  );
  const keptIds = new Set(answers.filter((row) => row.id !== null).map((row) => row.id as number));
  for (const row of baseline) {
    if (row.id !== null && !keptIds.has(row.id)) {
      await deleteAnswer(row.id);
    }
  }
  for (const answer of answers) {
    const label = answer.answer.trim();
    if (label === '') {
      throw new Error('Укажите текст ответа.');
    }
    await writeAnswer(questionId, answer, baselineById.get(answer.id ?? -1), label);
  }
}

async function writeAnswer(
  questionId: number,
  answer: DraftAnswer,
  baseline: DraftAnswer | undefined,
  label: string,
): Promise<void> {
  if (answer.id === null) {
    await createAnswer(questionId, label, answer.isCorrect);
    return;
  }
  const changed = baseline === undefined
    || baseline.answer !== label
    || baseline.isCorrect !== answer.isCorrect;
  if (changed) {
    await updateAnswer(answer.id, label, answer.isCorrect);
  }
}
