import readline from 'node:readline';

export function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    process.stdout.write(question);

    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();

    let input = '';
    const onData = (char) => {
      const str = char.toString();
      if (str === '\n' || str === '\r' || str === '\u0004') {
        stdin.setRawMode?.(false);
        stdin.removeListener('data', onData);
        rl.close();
        process.stdout.write('\n');
        resolve(input);
      } else if (str === '\u0003') {
        // Ctrl+C
        process.exit();
      } else if (str === '\u007f' || str === '\b') {
        // Backspace
        if (input.length > 0) {
          input = input.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        input += str;
        process.stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}
