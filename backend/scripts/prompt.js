// Questions on the command line. Typing is not echoed for hidden answers (passwords).
import readline from 'node:readline';
import { Writable } from 'node:stream';

export function createPrompt({ input = process.stdin, output = process.stdout } = {}) {
  let muted = false;
  // readline writes through this stream, so muting it hides what is typed
  const echo = new Writable({
    write(chunk, encoding, done) {
      if (!muted) output.write(chunk, encoding);
      done();
    },
  });
  const rl = readline.createInterface({ input, output: echo, terminal: true });

  return {
    ask(question, { hidden = false } = {}) {
      muted = false;
      return new Promise((resolve) => {
        // readline owns the question text, so it is redrawn with the line and never overwritten
        rl.question(question, (answer) => {
          muted = false;
          if (hidden) output.write('\n');
          resolve(answer.trim());
        });
        muted = hidden; // hide what is typed, not the question
      });
    },
    close: () => rl.close(),
  };
}
