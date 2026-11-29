// Shared by the server schemas and the /apply form. No imports: it ships to the browser.
export const ANSWER_MIN = 150;
export const ANSWER_MAX = 400;

export const normalizeAnswer = (value: string) => value.replace(/\r\n/g, '\n').trim();

/** Code points, as Postgres counts characters. Surrounding space is not counted. */
export const answerLength = (value: string) => [...normalizeAnswer(value)].length;
