/**
 * Two-minute grammar check on the landing page. Runs in the browser, without login or AI cost.
 * Original sentences. They need approval from a German teacher before public launch.
 */

export type MiniTestLevel = 'A1' | 'A2' | 'B1' | 'B2';

export interface MiniTestQuestion {
  id: string;
  level: MiniTestLevel;
  /** `___` marks the gap. */
  sentence: string;
  options: [string, string, string];
  answer: string;
}

export const MINI_TEST_LEVELS: MiniTestLevel[] = ['A1', 'A2', 'B1', 'B2'];

export const MINI_TEST_QUESTIONS: MiniTestQuestion[] = [
  { id: 'a1-1', level: 'A1', sentence: 'Ich ___ aus Usbekistan.', options: ['kommst', 'komme', 'kommt'], answer: 'komme' },
  { id: 'a1-2', level: 'A1', sentence: 'Das ist ___ Tisch.', options: ['ein', 'eine', 'einen'], answer: 'ein' },
  { id: 'a2-1', level: 'A2', sentence: 'Gestern ___ ich mit dem Bus gefahren.', options: ['habe', 'werde', 'bin'], answer: 'bin' },
  { id: 'a2-2', level: 'A2', sentence: 'Am Wochenende fahre ich zu ___ Eltern.', options: ['meine', 'meinen', 'meiner'], answer: 'meinen' },
  { id: 'b1-1', level: 'B1', sentence: 'Ich bleibe heute zu Hause, ___ ich krank bin.', options: ['weil', 'denn', 'deshalb'], answer: 'weil' },
  { id: 'b1-2', level: 'B1', sentence: 'Das ist der Kollege, ___ ich gestern geholfen habe.', options: ['den', 'der', 'dem'], answer: 'dem' },
  { id: 'b2-1', level: 'B2', sentence: 'Wenn ich mehr Zeit gehabt ___, wäre ich gekommen.', options: ['habe', 'hätte', 'würde'], answer: 'hätte' },
  { id: 'b2-2', level: 'B2', sentence: '___ des schlechten Wetters fand das Konzert draußen statt.', options: ['Trotz', 'Obwohl', 'Weil'], answer: 'Trotz' },
];

/**
 * Highest level reached in a row. One slip is forgiven when the next level is fully correct,
 * so a careless mistake does not hide a stronger learner. Returns null below A1.
 */
export function gradeMiniTest(answers: Record<string, string>): MiniTestLevel | null {
  const correct = MINI_TEST_LEVELS.map(
    (level) => MINI_TEST_QUESTIONS.filter((q) => q.level === level && answers[q.id] === q.answer).length
  );
  let reached: MiniTestLevel | null = null;
  for (let i = 0; i < MINI_TEST_LEVELS.length; i++) {
    const passed = correct[i] === 2 || (correct[i] === 1 && correct[i + 1] === 2);
    if (!passed) break;
    reached = MINI_TEST_LEVELS[i];
  }
  return reached;
}
