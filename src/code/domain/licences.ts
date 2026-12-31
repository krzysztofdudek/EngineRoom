/** The letters of a text, for whoever compares it with another one that is broken into other lines or stands in a comment. */
export const lettersOf = (text: string): string => text.toLowerCase().replace(/[^a-z]+/g, '');
