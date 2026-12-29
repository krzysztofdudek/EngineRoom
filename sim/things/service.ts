// A renting service that answers over HTTP as the public pages of the real one say, all in memory and without money.
type How = { readonly method: string; readonly headers: Readonly<Record<string, string>>; readonly body?: string; readonly signal: AbortSignal };
type Box = { readonly id: string; readonly labels: Readonly<Record<string, string>>; readonly type: string; readonly from: number; until: number | null; ended: number | null; readonly asked: Readonly<Record<string, unknown>>; /** The keys that may come in by SSH. */ readonly lets: string[] };
export const PRICES: Readonly<Record<string, number>> = { default: 0.036, large: 0.072 };

export function serviceOverHttp({ now, key }: { now(): number; key(): string }) {
  const boxes: Box[] = [];
  const names = new Map<string, { readonly body: string; readonly box: Box }>();
  const said: string[] = [];
  const next = { starts: 0 as number | null, bills_at: null as number | null, page: 200, room: true, no_large: false, answer: null as null | { status: number; code: string }, breaks: null as null | 'before' | 'after', /** How it says where a computer lets somebody in. */ way_in: { machineIp: '203.0.113.10', sshEndpoint: null, sshUser: 'user', hostKey: 'ssh-ed25519 AAAAEXAMPLE' } as Record<string, unknown> };
  /** It bills on the same day of each month. */
  const periodEnd = () => {
    if (next.bills_at === null) return null;
    const end = new Date(next.bills_at);
    while (end.getTime() <= now()) end.setUTCMonth(end.getUTCMonth() + 1);
    return end.toISOString();
  };
  const goneAt = (box: Box) => Math.min(box.until ?? Infinity, box.ended ?? Infinity);
  const shown = (box: Box) => ({ id: box.id, state: now() < goneAt(box) ? 'ready' : 'archived', labels: box.labels, archiveAfter: box.until === null ? null : new Date(box.until).toISOString() });
  const refuses = (status: number, code: string) => ({ status, body: { ok: false, type: 'error', message: code, error: { code, message: code, status } } });
  const right = (status: number, body: Readonly<Record<string, unknown>>) => ({ status, body: { ok: true, ...body } });

  function answers(where: URL, { method, headers, body = '' }: How): { readonly status: number; readonly body: unknown } {
    const [, , , what = '', id = '', of = ''] = where.pathname.split('/');
    const some = where.searchParams;
    if (headers.authorization !== `Bearer ${key()}`) return refuses(401, 'unauthorized');
    if (next.answer) return refuses(next.answer.status, next.answer.code);
    const box = boxes.find((one) => one.id === id);
    switch (`${method} ${what}${id && '/'}${of}`) {
      case 'GET limits': return right(200, { canStart: next.starts !== null, nextStartDollars: next.starts, planIncluded: next.bills_at === null ? null : { vmHours: 555.56, periodEnd: periodEnd() } });
      case 'POST sandboxes': {
        const known = names.get(headers['idempotency-key'] ?? '');
        if (known) return known.body === body ? right(202, { sandbox: shown(known.box) }) : refuses(409, 'idempotency_key_reused');
        if (!next.room) return refuses(503, 'no_ready_machine');
        const asked = JSON.parse(body) as { type: string; ttlSeconds: number; labels: Record<string, string> };
        if (next.no_large && asked.type === 'large') return refuses(403, 'machine_class_plan_required');
        const made: Box = { id: `bx_${String(boxes.length + 2).padStart(8, '2')}`, labels: asked.labels, type: asked.type, from: now(), until: now() + asked.ttlSeconds * 1000, ended: null, asked, lets: [] };
        boxes.push(made);
        names.set(headers['idempotency-key'] ?? '', { body, box: made });
        return right(202, { sandbox: shown(made) });
      }
      case 'GET sandboxes': {
        const [label, value] = some.get('label')?.split('=') ?? [];
        const all = boxes.map(shown).filter((one) => (some.get('state') !== '!archived' || one.state !== 'archived') && (label === undefined || one.labels[label] === value));
        const from = Number(some.get('cursor') ?? 0);
        const hasMore = all.length > from + next.page;
        return right(200, { sandboxes: all.slice(from, from + next.page), pageInfo: { limit: next.page, hasMore, nextCursor: hasMore ? String(from + next.page) : null } });
      }
      case 'PATCH sandboxes/': {
        if (!box) return refuses(404, 'not_found');
        const { ttlSeconds } = JSON.parse(body) as { ttlSeconds: number };
        if (now() < goneAt(box)) box.until = Math.max(box.until ?? 0, now() + ttlSeconds * 1000);
        return right(200, { sandbox: shown(box) });
      }
      case 'POST sandboxes/sshkey': {
        if (!box) return refuses(404, 'not_found');
        if (now() >= goneAt(box)) return refuses(400, 'machine_not_running');
        box.lets.push((JSON.parse(body) as { key: string }).key);
        return right(200, { type: 'ssh_key.configured', success: true, ...next.way_in });
      }
      case 'DELETE sandboxes/': {
        if (!box || box.ended !== null) return refuses(404, 'not_found');
        if (headers['x-ascii-confirm-delete'] !== id) return refuses(409, 'confirmation_required');
        box.ended = now();
        return right(202, { operation: { status: 'pending' } });
      }
      case 'GET usage': {
        const label = some.get('groupBy')?.replace(/^label:/, '') ?? '';
        const [today, since] = [new Date(now()), some.get('since')];
        const from = since === null ? Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1) : Number(since) * 1000;
        if (now() - from > 31 * 86_400_000) return refuses(400, 'invalid_query');
        const groups = boxes.map((one) => ({ value: one.labels[label] ?? null, dollars: Math.max(0, Math.min(now(), goneAt(one)) - Math.max(from, one.from)) / 3_600_000 * (PRICES[one.type] ?? 0) }));
        return right(200, { groupBy: `label:${label}`, groups });
      }
      default: return refuses(404, 'unknown_path');
    }
  }
  return {
    boxes, said, next,
    /** Somebody else's computer in the same account. */
    has(labels: Readonly<Record<string, string>>) { boxes.push({ id: `bx_${String(boxes.length + 2).padStart(8, '2')}`, labels, type: 'default', from: now(), until: null, ended: null, asked: {}, lets: [] }); },
    async asks(where: string, how: How) {
      const place = new URL(where);
      said.push(`${how.method} ${place.pathname.split('/').slice(3).join('/')}`);
      if (how.signal.aborted) throw new TypeError('aborted');
      if (next.breaks === 'before' && !where.endsWith('/limits')) throw new TypeError('fetch failed');
      const { status, body } = answers(place, how);
      if (next.breaks === 'after' && !where.endsWith('/limits')) throw new TypeError('terminated');
      return { status, json: async () => body };
    },
  };
}
