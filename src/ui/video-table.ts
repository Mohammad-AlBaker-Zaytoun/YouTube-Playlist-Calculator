import { clock, videoUrl } from '../core/index.ts';
import type { MissingReason } from '../core/index.ts';
import { link } from './display.ts';
import { make, need } from './dom.ts';
import type { Session } from './session.ts';

const WHY: Record<MissingReason, string> = {
  deleted: 'deleted',
  private: 'private',
  live: 'live',
  unavailable: 'not available',
};

/** Every video with its length. Built only when someone opens it, as it can hold thousands of rows. */
export class VideoTable {
  private readonly details = need('all', HTMLDetailsElement);
  private readonly body = need('rows');
  private built = false;

  constructor(private readonly session: Session) {
    this.details.addEventListener('toggle', () => { this.build(); });
  }

  reset(): void {
    this.built = false;
    this.body.replaceChildren();
    this.build();
  }

  private build(): void {
    const { tape } = this.session;
    if (this.built || !this.details.open || !tape) return;
    this.built = true;
    const playlist = tape.source.kind === 'playlist' ? tape.source.id : undefined;
    const rows = tape.videos.map((video, i) => {
      const row = make('tr');
      const title = make('td');
      title.dir = 'auto';
      title.append(
        video.id && video.sec !== null ? link(video.title, videoUrl(video.id, playlist)) : video.title,
      );
      const missing = video.sec === null;
      if (missing) row.className = 'off';
      row.append(
        make('td', { text: String(i + 1) }),
        title,
        make('td', { text: missing ? WHY[video.reason ?? 'unavailable'] : clock(video.sec ?? 0) }),
        make('td', { text: clock(tape.starts[i + 1] ?? 0) }),
      );
      return row;
    });
    this.body.replaceChildren(...rows);
  }
}
