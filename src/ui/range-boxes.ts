import { readRange } from '../core/index.ts';
import type { Range } from '../core/index.ts';
import { need } from './dom.ts';
import type { Session } from './session.ts';

/** The two number boxes. They always show the same range as the handles on the strip. */
export class RangeBoxes {
  private readonly boxes = {
    from: need('from', HTMLInputElement),
    to: need('to', HTMLInputElement),
  };
  private readonly note = need('rangeNote');
  private readonly blockNote = need('blockNote');

  constructor(
    private readonly session: Session,
    private readonly change: (range: Range) => void,
  ) {
    for (const box of Object.values(this.boxes)) {
      box.addEventListener('change', () => { this.read(); });
      box.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') this.read();
      });
    }
    need('whole').addEventListener('click', () => {
      change({ from: 1, to: this.count });
    });
  }

  private get count(): number {
    return this.session.tape?.videos.length ?? 1;
  }

  show(blockSize: number): void {
    const { from, to } = this.session.settings;
    this.boxes.from.value = from === 1 ? '' : String(from);
    this.boxes.to.value = to === this.count ? '' : String(to);
    this.boxes.to.placeholder = String(this.count);
    this.complain('', []);
    this.blockNote.hidden = blockSize === 1;
    this.blockNote.textContent = `One block is ${blockSize} videos, and the ends move ${blockSize} at a time. Type a number for an exact place.`;
  }

  private read(): void {
    const answer = readRange(this.boxes.from.value, this.boxes.to.value, this.count);
    if (answer.ok) this.change(answer.range);
    else this.complain(`${answer.error} The last good range is still used.`, answer.fields);
  }

  private complain(text: string, fields: readonly string[]): void {
    this.note.textContent = text;
    this.note.classList.toggle('bad', text !== '');
    for (const [name, box] of Object.entries(this.boxes)) {
      box.setAttribute('aria-invalid', String(fields.includes(name)));
    }
  }
}
